// Run: node --test backend/tests/reset.routes.test.js
// Password reset + refresh-token invalidation. Real config/db.js, real routes/auth.js, real bcrypt/jsonwebtoken;
// only express and mysql2 are faked.
const test = require("node:test");
const assert = require("node:assert");
const bcrypt = require("bcryptjs");
Object.assign(process.env, { JWT_SECRET: "access-secret-for-tests-0000000", JWT_REFRESH_SECRET: "refresh-secret-for-tests-111111" });
const auth = require("./_harness")("../routes/auth");
const tokens = require("../services/tokens");

test("forgot-password: identical 200 for known and unknown e-mails; only a SHA-256 of the token reaches MySQL", async () => {
  const log = console.log; console.log = () => {};
  try {
    auth.state.mysqlImpl = async () => auth.rows({ name: "Ann", email: "ann@x.com" });
    const known = await auth.call("POST /forgot-password", { body: { email: "ann@x.com" } });
    const q = auth.queries.pop();
    assert.match(q.sql, /CALL RequestPasswordReset\(\?, \?, \?\)/);
    assert.match(q.p[1], /^[0-9a-f]{64}$/);
    auth.state.mysqlImpl = async () => [[[], {}]];
    const unknown = await auth.call("POST /forgot-password", { body: { email: "nobody@x.com" } });
    assert.strictEqual(known.code, 200);
    assert.deepStrictEqual(unknown, known);
    auth.state.mysqlImpl = async () => { throw new Error("db down"); };
    const failed = await auth.silent(() => auth.call("POST /forgot-password", { body: { email: "c@x.com" } }));
    assert.deepStrictEqual(failed, known, "an internal failure must not become an enumeration signal");
    assert.strictEqual((await auth.call("POST /forgot-password", { body: { email: "not-an-email" } })).code, 400);
  } finally { console.log = log; }
});

test("reset-password: token is hashed, new password bcrypt-hashed, denial is a 400", async () => {
  auth.queries.length = 0;
  auth.state.mysqlImpl = async () => auth.rows({ user_id: 9 });
  const token = "t".repeat(43);
  const r = await auth.call("POST /reset-password", { body: { token, password: "a-new-password" } });
  const q = auth.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(q.p[0], require("crypto").createHash("sha256").update(token).digest("hex"));
  assert.ok(await bcrypt.compare("a-new-password", q.p[1]));
  auth.state.mysqlImpl = async () => { throw auth.denial("Invalid or expired reset link"); };
  assert.strictEqual((await auth.call("POST /reset-password", { body: { token, password: "a-new-password" } })).code, 400);
  assert.strictEqual((await auth.call("POST /reset-password", { body: { token: "short", password: "a-new-password" } })).code, 400);
  assert.strictEqual((await auth.call("POST /reset-password", { body: { token, password: "short" } })).code, 400);
});

test("refresh: a token issued before token_valid_after (password change / deletion) is rejected", async () => {
  const refresh = tokens.signRefresh({ id: 9 });
  const user = (extra) => auth.rows({ id: 9, name: "N", email: "n@x.com", role: "student", status: "active", ...extra });
  auth.state.mysqlImpl = async () => user({ token_valid_after: null });
  assert.strictEqual((await auth.call("POST /refresh", { body: { refreshToken: refresh } })).code, 200);
  auth.state.mysqlImpl = async () => user({ token_valid_after: Math.floor(Date.now() / 1000) + 60 });
  assert.strictEqual((await auth.call("POST /refresh", { body: { refreshToken: refresh } })).code, 401);
});
