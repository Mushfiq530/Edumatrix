'use strict';
// Push delivery over Firebase Cloud Messaging HTTP v1 (Phase 5). No new dependency: the OAuth
// JWT is signed with Node's crypto and requests use the built-in fetch (Node 18+).
//
// How it fits the DB-first model (ADR-002 / ADR-008): notification ROWS are still written inside
// the procedures that cause the event (AddVideo, ReviewTeacherApplication, AdminSetReportStatus).
// This file only DELIVERS them: a background dispatcher polls PushListPending, claims each row
// atomically with PushClaim (at-most-once), sends it to the recipient's device tokens, and
// deletes tokens FCM reports as dead. It runs on its own least-privilege DB account.
//
// Push is OFF unless FCM_SERVICE_ACCOUNT_FILE is set. The in-app inbox works either way.

const crypto = require('crypto');
const fs = require('fs');

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const EARLY_REFRESH_MS = 5 * 60 * 1000; // renew the access token 5 minutes before it expires

const b64url = (input) => Buffer.from(input).toString('base64url');

// RS256 JWT for Google's OAuth2 "service account" flow.
function signJwt(claims, privateKey) {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey).toString('base64url');
  return `${head}.${body}.${sig}`;
}

// Reads FCM's error body. Only two shapes mean "this device token is dead" - anything else
// (wrong project id, quota, outage) must NOT delete tokens, or one bad config would wipe them all:
//   - a FcmError detail with errorCode UNREGISTERED (HTTP 404)
//   - INVALID_ARGUMENT whose BadRequest detail points at message.token
function isDeadTokenError(body) {
  const details = (body && body.error && body.error.details) || [];
  if (details.some((d) => d && d.errorCode === 'UNREGISTERED')) return true;
  return (
    !!body && !!body.error && body.error.status === 'INVALID_ARGUMENT' &&
    details.some((d) => d && Array.isArray(d.fieldViolations) && d.fieldViolations.some((v) => /message\.token/.test(String(v.field))))
  );
}

// serviceAccount: the parsed Firebase service-account JSON (client_email, private_key, project_id).
function createFcmClient({ serviceAccount, fetchImpl = globalThis.fetch, now = Date.now }) {
  const { client_email: email, private_key: privateKey, project_id: projectId } = serviceAccount || {};
  const tokenUri = (serviceAccount && serviceAccount.token_uri) || DEFAULT_TOKEN_URI;
  if (!email || !privateKey || !projectId) {
    throw new Error('FCM service account JSON must contain client_email, private_key and project_id');
  }
  if (typeof fetchImpl !== 'function') throw new Error('fetch is not available (Node 18+ required)');

  let cached = null; // { token, expiresAt }

  async function accessToken(force = false) {
    if (!force && cached && cached.expiresAt - EARLY_REFRESH_MS > now()) return cached.token;
    const iat = Math.floor(now() / 1000);
    const assertion = signJwt({ iss: email, scope: SCOPE, aud: tokenUri, iat, exp: iat + 3600 }, privateKey);
    const res = await fetchImpl(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    if (!res.ok) throw new Error(`FCM auth failed (HTTP ${res.status})`);
    const json = await res.json();
    if (!json || !json.access_token) throw new Error('FCM auth response had no access_token');
    cached = { token: json.access_token, expiresAt: now() + (Number(json.expires_in) || 3600) * 1000 };
    return cached.token;
  }

  async function post(message, bearer) {
    return fetchImpl(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
  }

  // Sends one notification row ({id,type,title,body}) to one device token.
  // Resolves { ok: true } | { ok: false, deadToken: true } | { ok: false, error }.
  // Throws only if the OAuth exchange itself fails (the dispatcher counts that as a failure).
  async function send(token, n) {
    const message = {
      token,
      notification: { title: n.title, body: n.body },
      // FCM data values must all be strings. The app uses these to open the right screen.
      data: { type: String(n.type), notification_id: String(n.id) },
      android: { priority: 'HIGH' },
    };

    let res = await post(message, await accessToken());
    if (res.status === 401) res = await post(message, await accessToken(true)); // expired/revoked: one retry with a fresh token
    if (res.ok) return { ok: true };

    let body = null;
    try { body = await res.json(); } catch (e) { /* non-JSON error body */ }
    if (isDeadTokenError(body)) return { ok: false, deadToken: true };
    const reason = (body && body.error && (body.error.status || body.error.message)) || 'unknown error';
    return { ok: false, error: `FCM HTTP ${res.status}: ${reason}` };
  }

  return { send, accessToken };
}

// db: { callServiceProcedure } (config/db.js). fcm: { send }.
function createDispatcher({ db, fcm, batchSize = 20, maxBatchesPerTick = 10, concurrency = 10, log = console }) {
  let running = false;

  async function deliver(n, tokens, stats) {
    for (let i = 0; i < tokens.length; i += concurrency) {
      await Promise.all(tokens.slice(i, i + concurrency).map(async ({ token }) => {
        try {
          const r = await fcm.send(token, n);
          if (r.ok) { stats.sent++; return; }
          if (r.deadToken) {
            await db.callServiceProcedure('PushRemoveToken', [token]);
            stats.removed++;
            return;
          }
          stats.failed++;
          stats.firstError = stats.firstError || r.error;
        } catch (err) {
          stats.failed++;
          stats.firstError = stats.firstError || err.message;
        }
      }));
    }
  }

  // One polling pass. Never throws (it runs on a timer); overlapping passes are skipped.
  async function tick() {
    if (running) return { skipped: true };
    running = true;
    const stats = { notifications: 0, sent: 0, removed: 0, failed: 0, firstError: null };
    try {
      for (let batch = 0; batch < maxBatchesPerTick; batch++) {
        const [pending] = await db.callServiceProcedure('PushListPending', [batchSize]);
        for (const { id } of pending) {
          const [rows, tokens] = await db.callServiceProcedure('PushClaim', [id]);
          if (!rows.length) continue; // another instance claimed it first
          stats.notifications++;
          await deliver(rows[0], tokens, stats);
        }
        if (pending.length < batchSize) break; // drained
      }
    } catch (err) {
      stats.failed++;
      stats.firstError = stats.firstError || err.message;
    } finally {
      running = false;
    }
    if (stats.failed > 0) log.error(`Push: ${stats.failed} failure(s), ${stats.sent} sent (first error: ${stats.firstError})`);
    return stats;
  }

  return { tick };
}

// Starts the dispatcher when configured. Returns { stop, tick } or null when push is off.
// A half-configured setup throws at startup (like JWT_SECRET) instead of failing silently later.
function startPushFromEnv({ env = process.env, db = require('../config/db'), log = console, fetchImpl } = {}) {
  const file = env.FCM_SERVICE_ACCOUNT_FILE;
  if (!file) {
    log.log('Push delivery is off (FCM_SERVICE_ACCOUNT_FILE not set); the in-app inbox still works.');
    return null;
  }
  for (const name of ['DB_PUSH_USER', 'DB_PUSH_PASSWORD']) {
    if (!env[name]) throw new Error(`${name} is required when FCM_SERVICE_ACCOUNT_FILE is set (see .env.example)`);
  }
  let serviceAccount;
  try {
    serviceAccount = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`Cannot read FCM_SERVICE_ACCOUNT_FILE (${file}): ${err.message}`);
  }
  const fcm = createFcmClient({ serviceAccount, fetchImpl });
  const dispatcher = createDispatcher({ db, fcm, log });

  const intervalMs = Math.max(1000, Number(env.PUSH_POLL_MS) || 5000);
  const timer = setInterval(() => { dispatcher.tick(); }, intervalMs);
  timer.unref(); // never keep the process alive just for push
  log.log(`Push delivery is on (polling every ${intervalMs} ms).`);
  return { stop: () => clearInterval(timer), tick: dispatcher.tick };
}

module.exports = { createFcmClient, createDispatcher, startPushFromEnv, signJwt, isDeadTokenError };
