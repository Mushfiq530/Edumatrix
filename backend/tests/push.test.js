// Run: node --test backend/tests/push.test.js
// Real services/push.js + config/db.js. Only mysql2, fetch and the clock are faked.
// The RS256 signature is verified for real with a freshly generated RSA key (no network needed).
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Standalone mysql2 fake (no route file, so no express-validator needed): records every query.
// Must be installed BEFORE config/db.js is first required (db.js is cached per process).
const Module = require("module");
const h = { queries: [], state: { mysqlImpl: async () => [[]] } };
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === "mysql2/promise") {
    return { createPool: (o) => ({ query: async (sql, p) => { h.queries.push({ user: o.user, sql, p }); return h.state.mysqlImpl(sql, p); } }) };
  }
  return origLoad.call(this, req, ...rest);
};
Object.assign(process.env, {
  DB_HOST: "h", DB_NAME: "e",
  DB_STUDENT_USER: "s_user", DB_STUDENT_PASSWORD: "x",
  DB_TEACHER_USER: "t_user", DB_TEACHER_PASSWORD: "x",
  DB_ADMIN_USER: "a_user", DB_ADMIN_PASSWORD: "x",
});
const db = require("../config/db");
const push = require("../services/push");

const DB_DIR = path.join(__dirname, "..", "..", "database");
const sql = (f) => fs.readFileSync(path.join(DB_DIR, f), "utf8");

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const account = { client_email: "push@demo.iam.gserviceaccount.com", private_key: privateKey, project_id: "demo-proj" };
const note = { id: 7, user_id: 3, type: "new_lesson", title: "New lesson added", body: "DSA: Trees" };

const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

// Fake fetch: OAuth endpoint + FCM endpoint, recording every call.
function fakeFetch({ fcm = () => jsonRes(200, { name: "projects/demo-proj/messages/1" }), expiresIn = 3600 } = {}) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url, opts });
    if (url === "https://oauth2.googleapis.com/token") {
      return jsonRes(200, { access_token: "ya29.token-" + calls.filter((c) => c.url.includes("oauth2")).length, expires_in: expiresIn });
    }
    return fcm(url, opts, calls);
  };
  fn.calls = calls;
  return fn;
}

// ---------------------------------------------------------------- FCM client

test("OAuth: the assertion is a real RS256 JWT with the right claims, sent as a jwt-bearer grant", async () => {
  const f = fakeFetch();
  const client = push.createFcmClient({ serviceAccount: account, fetchImpl: f, now: () => 1_700_000_000_000 });
  await client.send("device-token-1", note);

  const oauth = f.calls[0];
  assert.strictEqual(oauth.opts.headers["Content-Type"], "application/x-www-form-urlencoded");
  const form = new URLSearchParams(oauth.opts.body);
  assert.strictEqual(form.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");

  const [head, body, sig] = form.get("assertion").split(".");
  assert.deepStrictEqual(JSON.parse(Buffer.from(head, "base64url")), { alg: "RS256", typ: "JWT" });
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  assert.deepStrictEqual(claims, {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: 1_700_000_000,
    exp: 1_700_003_600,
  });
  const ok = crypto.createVerify("RSA-SHA256").update(`${head}.${body}`).verify(publicKey, Buffer.from(sig, "base64url"));
  assert.ok(ok, "signature must verify against the public key");
});

test("send: FCM v1 request shape - project URL, bearer, string-only data, high priority", async () => {
  const f = fakeFetch();
  const client = push.createFcmClient({ serviceAccount: account, fetchImpl: f });
  const r = await client.send("device-token-1", note);
  assert.deepStrictEqual(r, { ok: true });

  const call = f.calls[1];
  assert.strictEqual(call.url, "https://fcm.googleapis.com/v1/projects/demo-proj/messages:send");
  assert.strictEqual(call.opts.headers.Authorization, "Bearer ya29.token-1");
  const { message } = JSON.parse(call.opts.body);
  assert.strictEqual(message.token, "device-token-1");
  assert.deepStrictEqual(message.notification, { title: "New lesson added", body: "DSA: Trees" });
  assert.deepStrictEqual(message.data, { type: "new_lesson", notification_id: "7" });
  assert.ok(Object.values(message.data).every((v) => typeof v === "string"));
  assert.strictEqual(message.android.priority, "HIGH");
});

test("access token is cached, then renewed 5 minutes before it expires", async () => {
  let t = 0;
  const f = fakeFetch({ expiresIn: 3600 });
  const client = push.createFcmClient({ serviceAccount: account, fetchImpl: f, now: () => t });
  const oauthCalls = () => f.calls.filter((c) => c.url.includes("oauth2")).length;

  await client.send("a", note);
  await client.send("b", note);
  assert.strictEqual(oauthCalls(), 1, "second send reuses the cached token");

  t = (3600 - 6 * 60) * 1000; // 6 minutes left: still fresh
  await client.send("c", note);
  assert.strictEqual(oauthCalls(), 1);

  t = (3600 - 4 * 60) * 1000; // 4 minutes left: inside the early-refresh window
  await client.send("d", note);
  assert.strictEqual(oauthCalls(), 2);
});

test("a 401 from FCM triggers exactly one retry with a freshly minted token", async () => {
  let n = 0;
  const f = fakeFetch({ fcm: () => (++n === 1 ? jsonRes(401, { error: { status: "UNAUTHENTICATED" } }) : jsonRes(200, {})) });
  const client = push.createFcmClient({ serviceAccount: account, fetchImpl: f });
  assert.deepStrictEqual(await client.send("a", note), { ok: true });
  const sends = f.calls.filter((c) => c.url.includes("fcm.googleapis"));
  assert.strictEqual(sends.length, 2);
  assert.notStrictEqual(sends[0].opts.headers.Authorization, sends[1].opts.headers.Authorization);

  // A persistent 401 is reported, not retried forever.
  const always = fakeFetch({ fcm: () => jsonRes(401, { error: { status: "UNAUTHENTICATED" } }) });
  const c2 = push.createFcmClient({ serviceAccount: account, fetchImpl: always });
  const r = await c2.send("a", note);
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /401/);
  assert.strictEqual(always.calls.filter((c) => c.url.includes("fcm.googleapis")).length, 2);
});

test("dead-token detection: only UNREGISTERED or a message.token violation - never a bare 404 or outage", async () => {
  const dead = (body, status = 404) => push.createFcmClient({ serviceAccount: account, fetchImpl: fakeFetch({ fcm: () => jsonRes(status, body) }) }).send("t", note);

  const unregistered = { error: { code: 404, status: "NOT_FOUND", details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: "UNREGISTERED" }] } };
  assert.deepStrictEqual(await dead(unregistered), { ok: false, deadToken: true });

  const badToken = { error: { code: 400, status: "INVALID_ARGUMENT", details: [{ fieldViolations: [{ field: "message.token", description: "invalid" }] }] } };
  assert.deepStrictEqual(await dead(badToken, 400), { ok: false, deadToken: true });

  // A wrong project id also answers 404 - it must NOT delete tokens.
  const wrongProject = await dead({ error: { code: 404, status: "NOT_FOUND", message: "Requested entity was not found." } });
  assert.strictEqual(wrongProject.ok, false);
  assert.ok(!wrongProject.deadToken);
  // INVALID_ARGUMENT about the payload (not the token) must not delete tokens either.
  const badPayload = await dead({ error: { status: "INVALID_ARGUMENT", details: [{ fieldViolations: [{ field: "message.notification.body" }] }] } }, 400);
  assert.ok(!badPayload.deadToken);
  // Quota / outage / non-JSON body: reported as a failure, token kept.
  assert.ok(!(await dead({ error: { status: "UNAVAILABLE" } }, 503)).deadToken);
  const nonJson = push.createFcmClient({ serviceAccount: account, fetchImpl: fakeFetch({ fcm: () => ({ ok: false, status: 502, json: async () => { throw new Error("html"); } }) }) });
  const r = await nonJson.send("t", note);
  assert.deepStrictEqual([r.ok, !!r.deadToken], [false, false]);
});

test("OAuth failure throws (the dispatcher counts it); bad service accounts are rejected up front", async () => {
  const badAuth = async () => jsonRes(400, { error: "invalid_grant" });
  const client = push.createFcmClient({ serviceAccount: account, fetchImpl: badAuth });
  await assert.rejects(() => client.send("t", note), /FCM auth failed \(HTTP 400\)/);

  assert.throws(() => push.createFcmClient({ serviceAccount: { client_email: "x" }, fetchImpl: async () => {} }), /client_email, private_key and project_id/);
  assert.throws(() => push.createFcmClient({ serviceAccount: null, fetchImpl: async () => {} }), /client_email/);
});

// ---------------------------------------------------------------- dispatcher

// Fake db: `pending` batches, `claims` id -> {row, tokens} (absent = already claimed elsewhere).
function fakeDb({ pending = [[]], claims = {} } = {}) {
  const calls = [];
  const queue = [...pending];
  return {
    calls,
    callServiceProcedure: async (name, args) => {
      calls.push([name, ...args]);
      if (name === "PushListPending") return [(queue.shift() || []).map((id) => ({ id }))];
      if (name === "PushClaim") {
        const c = claims[args[0]];
        return c ? [[c.row], c.tokens.map((token) => ({ token }))] : [[], []];
      }
      if (name === "PushRemoveToken") return [{}];
      throw new Error("unexpected " + name);
    },
  };
}
const quiet = { log() {}, error() {} };

test("dispatcher: claims each row, sends to every token of the recipient, removes only dead tokens", async () => {
  const d = fakeDb({ pending: [[7, 8]], claims: {
    7: { row: note, tokens: ["t-live-1", "t-dead", "t-live-2"] },
    8: { row: { ...note, id: 8 }, tokens: ["t-other"] },
  } });
  const sent = [];
  const fcm = { send: async (token, n) => { sent.push([token, n.id]); return token === "t-dead" ? { ok: false, deadToken: true } : { ok: true }; } };
  const stats = await push.createDispatcher({ db: d, fcm, log: quiet }).tick();

  assert.deepStrictEqual(sent.map((s) => s[0]).sort(), ["t-dead", "t-live-1", "t-live-2", "t-other"]);
  assert.deepStrictEqual(d.calls.filter((c) => c[0] === "PushRemoveToken"), [["PushRemoveToken", "t-dead"]]);
  assert.deepStrictEqual([stats.notifications, stats.sent, stats.removed, stats.failed], [2, 3, 1, 0]);
  // Claim happens BEFORE any send: the first PushClaim call precedes the first fcm.send.
  assert.deepStrictEqual(d.calls.map((c) => c[0]).slice(0, 2), ["PushListPending", "PushClaim"]);
});

test("dispatcher: a row claimed by another instance is skipped; a user with no devices is a no-op", async () => {
  const d = fakeDb({ pending: [[7, 8]], claims: { 8: { row: { ...note, id: 8 }, tokens: [] } } }); // 7 -> already claimed
  let sends = 0;
  const stats = await push.createDispatcher({ db: d, fcm: { send: async () => { sends++; return { ok: true }; } }, log: quiet }).tick();
  assert.strictEqual(sends, 0);
  assert.strictEqual(stats.notifications, 1);
});

test("dispatcher: transient failure keeps the token; one failing token does not stop the others; failures are logged once", async () => {
  const d = fakeDb({ pending: [[7]], claims: { 7: { row: note, tokens: ["a", "b", "c"] } } });
  const fcm = { send: async (t) => { if (t === "a") return { ok: false, error: "FCM HTTP 503: UNAVAILABLE" }; if (t === "b") throw new Error("socket hang up"); return { ok: true }; } };
  const logged = [];
  const stats = await push.createDispatcher({ db: d, fcm, log: { log() {}, error: (m) => logged.push(m) } }).tick();
  assert.deepStrictEqual([stats.sent, stats.failed, stats.removed], [1, 2, 0]);
  assert.ok(!d.calls.some((c) => c[0] === "PushRemoveToken"), "no token may be deleted on a transient failure");
  assert.strictEqual(logged.length, 1);
  assert.match(logged[0], /2 failure\(s\), 1 sent \(first error: /);
  assert.match(logged[0], /503|socket hang up/, "the log line carries the first error text");
});

test("dispatcher: a database failure is caught (the timer must never crash the API)", async () => {
  const boom = { callServiceProcedure: async () => { throw new Error("db down"); } };
  const logged = [];
  const stats = await push.createDispatcher({ db: boom, fcm: { send: async () => ({ ok: true }) }, log: { log() {}, error: (m) => logged.push(m) } }).tick();
  assert.strictEqual(stats.failed, 1);
  assert.match(logged[0], /db down/);
});

test("dispatcher: overlapping ticks are skipped; a full batch keeps draining, an empty one stops", async () => {
  // Overlap: the first tick is parked inside PushListPending.
  let release;
  const gate = new Promise((r) => { release = r; });
  const slowDb = { callServiceProcedure: async (name) => { if (name === "PushListPending") { await gate; return [[]]; } return [{}]; } };
  const disp = push.createDispatcher({ db: slowDb, fcm: { send: async () => ({ ok: true }) }, log: quiet });
  const first = disp.tick();
  assert.deepStrictEqual(await disp.tick(), { skipped: true });
  release();
  await first;
  assert.notDeepStrictEqual(await disp.tick(), { skipped: true }, "lock is released after a tick");

  // Draining: batchSize 2 -> [1,2] (full) then [3] (partial) => exactly two list calls.
  const d = fakeDb({ pending: [[1, 2], [3], [99]], claims: { 1: { row: { ...note, id: 1 }, tokens: ["x"] }, 2: { row: { ...note, id: 2 }, tokens: ["x"] }, 3: { row: { ...note, id: 3 }, tokens: ["x"] } } });
  const stats = await push.createDispatcher({ db: d, fcm: { send: async () => ({ ok: true }) }, batchSize: 2, log: quiet }).tick();
  assert.strictEqual(d.calls.filter((c) => c[0] === "PushListPending").length, 2);
  assert.strictEqual(stats.notifications, 3);

  // Cap: an endless full backlog stops after maxBatchesPerTick (the next tick continues).
  const endless = { callServiceProcedure: async (name) => (name === "PushListPending" ? [[{ id: 1 }, { id: 2 }]] : [[], []]) };
  let lists = 0;
  const counting = { callServiceProcedure: async (n, a) => { if (n === "PushListPending") lists++; return endless.callServiceProcedure(n, a); } };
  await push.createDispatcher({ db: counting, fcm: { send: async () => ({ ok: true }) }, batchSize: 2, maxBatchesPerTick: 3, log: quiet }).tick();
  assert.strictEqual(lists, 3);
});

// ---------------------------------------------------------------- service DB account

test("db.callServiceProcedure: runs on the push account, passes NO caller id, and only accepts Push* names", async () => {
  Object.assign(process.env, { DB_PUSH_USER: "p_user", DB_PUSH_PASSWORD: "x" });
  h.state.mysqlImpl = async () => [[[{ id: 5 }], {}], []];
  const res = await db.callServiceProcedure("PushListPending", [20]);
  const q = h.queries.pop();
  assert.strictEqual(q.user, "p_user");
  assert.match(q.sql, /^CALL PushListPending\(\?\)$/);
  assert.deepStrictEqual(q.p, [20]);
  assert.deepStrictEqual(res, [[{ id: 5 }]]);

  h.state.mysqlImpl = async () => [{ affectedRows: 1 }, []];
  assert.deepStrictEqual(await db.callServiceProcedure("PushRemoveToken", ["tok"]), [{ affectedRows: 1 }]);
  h.queries.pop();

  for (const bad of ["GetMyWallet", "CreditTeacherForSale", "AdminDeleteUser", "Push; DROP TABLE users", "push_lower", "PushClaim2"]) {
    await assert.rejects(() => db.callServiceProcedure(bad, []), /Invalid service procedure name/, bad);
  }
  assert.strictEqual(h.queries.length, 0, "rejected names must never reach MySQL");
});

// ---------------------------------------------------------------- startup wiring

test("startPushFromEnv: off without FCM_SERVICE_ACCOUNT_FILE; half-configured setups throw; valid setup starts and stops", () => {
  const logs = [];
  const log = { log: (m) => logs.push(m), error() {} };
  assert.strictEqual(push.startPushFromEnv({ env: {}, db, log }), null);
  assert.strictEqual(push.startPushFromEnv({ env: { FCM_SERVICE_ACCOUNT_FILE: "" }, db, log }), null);
  assert.match(logs[0], /Push delivery is off/);

  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fcm-")), "sa.json");
  fs.writeFileSync(file, JSON.stringify(account));

  assert.throws(() => push.startPushFromEnv({ env: { FCM_SERVICE_ACCOUNT_FILE: file }, db, log }), /DB_PUSH_USER is required/);
  assert.throws(() => push.startPushFromEnv({ env: { FCM_SERVICE_ACCOUNT_FILE: file, DB_PUSH_USER: "u" }, db, log }), /DB_PUSH_PASSWORD is required/);
  const dbEnv = { DB_PUSH_USER: "u", DB_PUSH_PASSWORD: "p" };
  assert.throws(() => push.startPushFromEnv({ env: { ...dbEnv, FCM_SERVICE_ACCOUNT_FILE: path.join(os.tmpdir(), "nope.json") }, db, log }), /Cannot read FCM_SERVICE_ACCOUNT_FILE/);
  fs.writeFileSync(file + ".bad", "{not json");
  assert.throws(() => push.startPushFromEnv({ env: { ...dbEnv, FCM_SERVICE_ACCOUNT_FILE: file + ".bad" }, db, log }), /Cannot read FCM_SERVICE_ACCOUNT_FILE/);
  fs.writeFileSync(file + ".half", JSON.stringify({ client_email: "x" }));
  assert.throws(() => push.startPushFromEnv({ env: { ...dbEnv, FCM_SERVICE_ACCOUNT_FILE: file + ".half" }, db, log }), /client_email, private_key and project_id/);

  const running = push.startPushFromEnv({ env: { ...dbEnv, FCM_SERVICE_ACCOUNT_FILE: file, PUSH_POLL_MS: "50" }, db, log, fetchImpl: async () => {} });
  assert.ok(running && typeof running.stop === "function" && typeof running.tick === "function");
  assert.match(logs[logs.length - 1], /polling every 1000 ms/, "poll interval is clamped to >= 1000 ms");
  running.stop();
});

test("server.js starts push before listening", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const start = src.indexOf("startPushFromEnv()");
  assert.ok(start > 0 && start < src.indexOf("app.listen("));
});

// ---------------------------------------------------------------- SQL

const procBody = (name) => {
  const s = sql("procedures.sql");
  const i = s.indexOf(`CREATE PROCEDURE ${name}(`);
  assert.ok(i > 0, name + " missing");
  return s.slice(i, s.indexOf("DELIMITER ;", i));
};

test("SQL: Push* procedures are granted ONLY to edumatrix_push, on no role account", () => {
  const active = sql("roles_and_grants.sql").split("\n").filter((l) => !l.trim().startsWith("--"));
  for (const n of ["PushListPending", "PushClaim", "PushRemoveToken", "PushLiveTick"]) {
    const lines = active.filter((l) => l.includes(n));
    assert.strictEqual(lines.length, 1, n);
    assert.match(lines[0], /TO 'edumatrix_push'@'localhost';$/);
    assert.ok(!/edumatrix_(student|teacher|admin)/.test(lines[0]), n);
  }
  // The push account has no other grants at all (PushLiveTick is the live-class reminder job).
  const pushGrants = active.filter((l) => /^GRANT/.test(l.trim()) && l.includes("edumatrix_push"));
  assert.strictEqual(pushGrants.length, 4);
  assert.ok(pushGrants.every((l) => /GRANT EXECUTE ON PROCEDURE/.test(l)));
});

test("SQL: the push account is optional - locked with a throwaway password when @edumatrix_push_pw is unset", () => {
  const g = sql("roles_and_grants.sql");
  assert.match(g, /DROP USER IF EXISTS 'edumatrix_push'@'localhost'/);
  assert.match(g, /COALESCE\(@edumatrix_push_pw, CONCAT\(UUID\(\), UUID\(\)\)\)/);
  assert.match(g, /IF\(@edumatrix_push_pw IS NULL, ' ACCOUNT LOCK', ''\)/);
  // The role passwords stay mandatory; the push one is only length-checked when present.
  assert.match(g, /IF @edumatrix_push_pw IS NOT NULL AND CHAR_LENGTH\(@edumatrix_push_pw\) < 12/);
  assert.ok(!/@edumatrix_push_pw IS NULL OR/.test(g), "push password must not be mandatory");
});

test("SQL: PushClaim claims atomically BEFORE it returns tokens, and never returns a blocked user's tokens", () => {
  const b = procBody("PushClaim");
  const claim = b.indexOf("UPDATE notifications SET pushed_at = NOW()");
  assert.ok(claim > 0);
  assert.match(b, /WHERE id = p_notification_id AND pushed_at IS NULL;\s*SET v_claimed = ROW_COUNT\(\);/);
  assert.ok(claim < b.indexOf("FROM device_tokens d"), "claim must precede the token read");
  assert.match(b, /IF v_claimed = 1 THEN/);
  assert.match(b, /JOIN users u ON u\.id = n\.user_id AND u\.status = 'active'/);
  // Same result-set shape when nothing was claimed, so the dispatcher can destructure blindly.
  assert.match(b, /ELSE[\s\S]*WHERE 1 = 0;[\s\S]*WHERE 1 = 0;/);
});

test("SQL: PushListPending expires stale rows, bounds its limit, and hands out oldest first", () => {
  const b = procBody("PushListPending");
  assert.match(b, /LEAST\(GREATEST\(COALESCE\(p_limit, 20\), 1\), 100\)/);
  assert.match(b, /created_at < NOW\(\) - INTERVAL 1 HOUR/);
  assert.match(b, /WHERE pushed_at IS NULL\s+ORDER BY id\s+LIMIT v_limit/);
});

test("SQL: schema has pushed_at + its index; procedures stay ASCII, re-runnable and balanced", () => {
  const schema = sql("schema_extended.sql");
  assert.match(schema, /pushed_at TIMESTAMP NULL DEFAULT NULL/);
  assert.match(schema, /INDEX idx_notification_push \(pushed_at, id\)/);

  const procs = sql("procedures.sql");
  for (const n of ["PushListPending", "PushClaim", "PushRemoveToken"]) {
    assert.match(procs, new RegExp(`DROP PROCEDURE IF EXISTS ${n};`), n);
  }
  assert.match(sql("procedures_live.sql"), /DROP PROCEDURE IF EXISTS PushLiveTick;/);
  const files = ["procedures.sql", "procedures_live.sql", "procedures_account.sql"];
  for (const f of [...files, "roles_and_grants.sql", "schema_extended.sql", "schema_live.sql", "run_all.sql"]) {
    assert.ok(!/[^\x00-\x7F]/.test(sql(f)), f + " must stay ASCII-only");
  }
  for (const f of files) {
    const src = sql(f);
    assert.strictEqual((src.match(/^DELIMITER \/\/$/gm) || []).length, (src.match(/^DELIMITER ;$/gm) || []).length, f);
    assert.strictEqual((src.match(/^END \/\/$/gm) || []).length, (src.match(/^CREATE PROCEDURE|^CREATE FUNCTION/gm) || []).length, f);
    // every CREATE is preceded by a DROP ... IF EXISTS, so the file can be re-run
    const creates = (src.match(/^CREATE (PROCEDURE|FUNCTION) \w+/gm) || []).map((l) => l.split(" ")[2]);
    for (const name of creates) assert.match(src, new RegExp(`DROP (PROCEDURE|FUNCTION) IF EXISTS ${name};`), `${f}: ${name}`);
  }
});

test("no user-facing route can reach the push procedures or the service pool", () => {
  const dir = path.join(__dirname, "..", "routes");
  for (const f of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    assert.ok(!/callServiceProcedure|Push(ListPending|Claim|RemoveToken)/.test(src), f);
  }
});
