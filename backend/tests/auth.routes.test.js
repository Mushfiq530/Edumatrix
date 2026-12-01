// Run: node --test backend/tests/auth.routes.test.js
// express, bcryptjs, jsonwebtoken and ../config/db are replaced with fakes so the
// route handlers can be exercised without a server or a database.
const test = require("node:test");
const assert = require("node:assert");
const Module = require("module");
const { runChain } = require("./_chain");

Object.assign(process.env, { JWT_SECRET: "access-secret", JWT_REFRESH_SECRET: "refresh-secret" });

const handlers = {};
const dbCalls = [];
const signed = [];
const bcryptCompares = []; // every hash a password was compared against (timing-equalisation test)
let dbImpl;
const fakeDb = {
  callPublicProcedure: async (name, args) => { dbCalls.push({ name, args }); return dbImpl(name, args); },
  isProcedureDenial: (e) => e && e.sqlState === "45000",
};
const orig = Module._load;
Module._load = function (req, ...rest) {
  if (req === "express") return { Router: () => ({ post: (p, ...h) => { handlers[p] = h.flat(); } }) };
  if (req === "bcryptjs") return { hash: async (p) => "hash:" + p, compare: async (p, h) => { bcryptCompares.push(h); return h === "hash:" + p; } };
  if (req === "jsonwebtoken") {
    return {
      sign: (payload, secret, opts) => { signed.push({ payload, secret, opts }); return "tok:" + JSON.stringify(payload); },
      verify: (t, secret) => {
        if (t === "expired") throw Object.assign(new Error("x"), { name: "TokenExpiredError" });
        if (!t.startsWith("refresh:") || secret !== "refresh-secret") throw new Error("bad");
        return JSON.parse(t.slice(8));
      },
    };
  }
  if (req === "../config/db") return fakeDb;
  return orig.call(this, req, ...rest);
};
require("../routes/auth");

let n = 0; // every call gets its own IP so the rate limiters never interfere between tests
const call = (key, body, extra = {}) => new Promise((resolve) => {
  const res = { on() {}, status(c) { this.code = c; this.statusCode = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  runChain(handlers[key], { body, ip: extra.ip || "10.0.0." + ++n, headers: extra.headers || {} }, res)
    .then(() => { /* a chain that never answered would hang the test; validate/limits always respond */ });
});
const active = (over = {}) => [[{ id: 1, name: "N", email: "n@x.com", password: "hash:good", role: "teacher", status: "active", ...over }]];

test("register ignores role=admin from the body and creates a student", async () => {
  dbImpl = async () => [[{ id: 5, name: "Eve", email: "e@x.com", role: "student" }]];
  const r = await call("/register", { name: "Eve", email: "e@x.com", password: "pw123456", role: "admin" });
  assert.strictEqual(r.code, 201);
  assert.strictEqual(r.body.user.role, "student");
  assert.ok(r.body.token.includes("\"role\":\"student\""));
  assert.deepStrictEqual(dbCalls.pop(), { name: "RegisterUser", args: ["Eve", "e@x.com", "hash:pw123456"] });
});
test("register passes only name/email/hash - no role argument exists", async () => {
  dbImpl = async () => [[{ id: 6, name: "A", email: "a@x.com", role: "student" }]];
  await call("/register", { name: "Al", email: "a@x.com", password: "pw123456", role: "teacher" });
  assert.strictEqual(dbCalls.pop().args.length, 3);
});
test("register: weak/invalid input -> 400 and no DB call", async () => {
  dbCalls.length = 0;
  const bad = [
    {}, { name: "Al", email: "a@x.com", password: "short" }, { name: "Al", email: "a@x.com", password: "x".repeat(73) },
    { name: "Al", email: "not-an-email", password: "pw123456" }, { name: ["a"], email: "a@x.com", password: "pw123456" },
    { name: "Al", email: "a@x.com", password: ["pw123456"] }, { name: "Al", email: { $ne: 1 }, password: "pw123456" },
  ];
  for (const b of bad) assert.strictEqual((await call("/register", b)).code, 400, JSON.stringify(b));
  assert.strictEqual(dbCalls.length, 0);
});
test("duplicate email -> 400 with the procedure message", async () => {
  dbImpl = async () => { const e = new Error("x"); e.sqlState = "45000"; e.sqlMessage = "Email already registered"; throw e; };
  const r = await call("/register", { name: "Eve", email: "e@x.com", password: "pw123456" });
  assert.strictEqual(r.code, 400); assert.strictEqual(r.body.message, "Email already registered");
});
test("unexpected DB error -> generic 500", async () => {
  dbImpl = async () => { throw new Error("boom"); };
  const origErr = console.error; console.error = () => {};
  const r = await call("/register", { name: "Eve", email: "e@x.com", password: "pw123456" });
  console.error = origErr;
  assert.strictEqual(r.code, 500); assert.strictEqual(r.body.message, "Registration failed");
});
test("login works for active user, rejects bad password and blocked user", async () => {
  dbImpl = async (name) => (name === "GetUserForLogin" ? active() : [[]]);
  assert.strictEqual((await call("/login", { email: "n@x.com", password: "good" })).code, 200);
  assert.strictEqual((await call("/login", { email: "n@x.com", password: "bad" })).code, 401);
  dbImpl = async () => active({ status: "blocked" });
  assert.strictEqual((await call("/login", { email: "n@x.com", password: "good" })).code, 403);
  assert.strictEqual((await call("/login", { email: "n@x.com", password: "bad" })).code, 401, "blocked + wrong password must look like any wrong password");
  dbImpl = async () => [[]];
  assert.strictEqual((await call("/login", { email: "no@x.com", password: "good" })).code, 401);
});
test("login: tokens use the env secrets - no hardcoded fallback - and a refresh token is issued", async () => {
  signed.length = 0;
  dbImpl = async (name) => (name === "GetUserForLogin" ? active() : [[]]);
  const r = await call("/login", { email: "n@x.com", password: "good" });
  assert.strictEqual(r.code, 200);
  const [access, refresh] = signed;
  assert.strictEqual(access.secret, "access-secret");
  assert.strictEqual(access.opts.expiresIn, "1h");
  assert.deepStrictEqual(access.payload, { id: 1, email: "n@x.com", role: "teacher" });
  assert.strictEqual(refresh.secret, "refresh-secret");
  assert.deepStrictEqual(refresh.payload, { id: 1, type: "refresh" });   // no role in the refresh token
  assert.ok(r.body.refreshToken && r.body.token);
  assert.ok(!("password" in r.body.user));
});
test("login records an audit row (ip + user agent); a logging failure does not block login", async () => {
  dbCalls.length = 0;
  dbImpl = async (name) => (name === "GetUserForLogin" ? active() : [[]]);
  await call("/login", { email: "n@x.com", password: "good" }, { ip: "9.9.9.9", headers: { "user-agent": "EduMatrix/1.0 Android" } });
  assert.deepStrictEqual(dbCalls.pop(), { name: "RecordLogin", args: [1, "9.9.9.9", "EduMatrix/1.0 Android"] });

  dbImpl = async (name) => { if (name === "RecordLogin") throw new Error("db down"); return active(); };
  const e = console.error; console.error = () => {};
  const r = await call("/login", { email: "n@x.com", password: "good" });
  console.error = e;
  assert.strictEqual(r.code, 200);
});
test("failed logins are not audited", async () => {
  dbCalls.length = 0;
  dbImpl = async () => active();
  await call("/login", { email: "n@x.com", password: "bad" });
  assert.ok(!dbCalls.some((c) => c.name === "RecordLogin"));
});
test("login: bad input -> 400 without touching the DB", async () => {
  dbCalls.length = 0;
  for (const b of [{}, { email: "n@x.com" }, { email: "n@x.com", password: ["a"] }, { email: ["n@x.com"], password: "good" }]) {
    assert.strictEqual((await call("/login", b)).code, 400, JSON.stringify(b));
  }
  assert.strictEqual(dbCalls.length, 0);
});
test("login rate limit: repeated failures from one IP, or against one account, -> 429", async () => {
  dbImpl = async () => active();
  const results = [];
  for (let i = 0; i < 12; i++) results.push((await call("/login", { email: "victim@x.com", password: "bad" + i }, { ip: "8.8.8." + i })).code);
  assert.deepStrictEqual(results.slice(0, 10), Array(10).fill(401));
  assert.deepStrictEqual(results.slice(10), [429, 429], "different IPs, same account: locked after 10 failures");

  const ip = "7.7.7.7";
  const byIp = [];
  for (let i = 0; i < 22; i++) byIp.push((await call("/login", { email: "u" + i + "@x.com", password: "bad" }, { ip })).code);
  assert.strictEqual(byIp.filter((c) => c === 401).length, 20);
  assert.strictEqual(byIp.filter((c) => c === 429).length, 2, "same IP, many accounts: locked after 20 failures");
});
test("refresh: valid token -> new access token with the CURRENT role from the DB", async () => {
  signed.length = 0;
  dbImpl = async () => [[{ id: 1, name: "N", email: "n@x.com", role: "teacher", status: "active" }]];   // promoted since login
  const r = await call("/refresh", { refreshToken: "refresh:" + JSON.stringify({ id: 1, type: "refresh" }) });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(signed[0].payload.role, "teacher");
  assert.strictEqual(signed[0].secret, "access-secret");
  assert.deepStrictEqual(dbCalls.pop(), { name: "GetUserForRefresh", args: [1] });
});
test("refresh: blocked, deleted, expired, forged, or access-type tokens are refused", async () => {
  const good = "refresh:" + JSON.stringify({ id: 1, type: "refresh" });
  dbImpl = async () => [[{ id: 1, name: "N", email: "n@x.com", role: "student", status: "blocked" }]];
  assert.strictEqual((await call("/refresh", { refreshToken: good })).code, 403);
  dbImpl = async () => [[]];
  assert.strictEqual((await call("/refresh", { refreshToken: good })).code, 401);
  dbCalls.length = 0;
  assert.strictEqual((await call("/refresh", { refreshToken: "expired" })).code, 401);
  assert.strictEqual((await call("/refresh", { refreshToken: "garbage" })).code, 401);
  assert.strictEqual((await call("/refresh", { refreshToken: "refresh:" + JSON.stringify({ id: 1, role: "admin" }) })).code, 401, "no type:refresh");
  assert.strictEqual((await call("/refresh", { refreshToken: "refresh:" + JSON.stringify({ id: -3, type: "refresh" }) })).code, 401);
  assert.strictEqual((await call("/refresh", {})).code, 400);
  assert.strictEqual(dbCalls.length, 0);
});

test("register: the 72 limit is BYTES (bcrypt truncates there), not characters", async () => {
  dbCalls.length = 0;
  const bangla = "\u0985".repeat(40); // 40 letters x 3 bytes = 120 bytes: would be silently cut to 24 letters
  assert.strictEqual((await call("/register", { name: "Al", email: "a@x.com", password: bangla })).code, 400);
  assert.strictEqual(dbCalls.length, 0);
  // exactly 72 bytes is fine, for ASCII (72 chars) and for Bangla (24 letters), but 73 bytes is not
  dbImpl = async () => [[{ id: 7, name: "Al", email: "a@x.com", role: "student" }]];
  assert.strictEqual((await call("/register", { name: "Al", email: "a@x.com", password: "x".repeat(72) })).code, 201);
  assert.strictEqual((await call("/register", { name: "Al", email: "a@x.com", password: "\u0985".repeat(24) })).code, 201);
  assert.strictEqual((await call("/register", { name: "Al", email: "a@x.com", password: "\u0985".repeat(24) + "x" })).code, 400);
  // still needs 8 CHARACTERS: 3 Bangla letters are 9 bytes but not a real password
  assert.strictEqual((await call("/register", { name: "Al", email: "a@x.com", password: "\u0985".repeat(3) })).code, 400);
});
test("login: an unknown email still pays for a bcrypt compare, so timing does not reveal it", async () => {
  bcryptCompares.length = 0;
  dbImpl = async () => [[]]; // GetUserForLogin: no such user
  const r = await call("/login", { email: "ghost@x.com", password: "whatever1" });
  assert.strictEqual(r.code, 401); assert.strictEqual(r.body.message, "Invalid email or password");
  assert.strictEqual(bcryptCompares.length, 1, "exactly one compare, like the wrong-password path");
  assert.notStrictEqual(bcryptCompares[0], "hash:whatever1");
  // the two 401 paths are indistinguishable in status and message
  bcryptCompares.length = 0;
  dbImpl = async () => active();
  const wrong = await call("/login", { email: "n@x.com", password: "wrongpass1" });
  assert.deepStrictEqual([wrong.code, wrong.body.message], [r.code, r.body.message]);
  assert.strictEqual(bcryptCompares.length, 1);
});
