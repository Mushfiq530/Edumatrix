// Run: node --test backend/tests/account.routes.test.js
// Account self-service: change password and delete account. Real config/db.js,
// real routes, real bcrypt/jsonwebtoken; only express and mysql2 are faked.
const test = require("node:test");
const assert = require("node:assert");
const bcrypt = require("bcryptjs");
Object.assign(process.env, { JWT_SECRET: "access-secret-for-tests-0000000", JWT_REFRESH_SECRET: "refresh-secret-for-tests-111111" });
const users = require("./_harness")("../routes/users");

const me = { id: 9, role: "student" };
const hash = bcrypt.hashSync("old-password", 4);
const byProc = (map) => async (sql) => { const k = Object.keys(map).find((n) => sql.includes(`CALL ${n}(`)); if (!k) throw new Error("unexpected " + sql); return map[k](); };

test("delete account: wrong password is 403 and DeleteMyAccount is never called", async () => {
  users.state.mysqlImpl = byProc({ GetPasswordHashForUser: async () => users.rows({ password: hash }) });
  const r = await users.call("DELETE /me", { user: me, body: { password: "nope-nope" } });
  assert.strictEqual(r.code, 403);
  assert.ok(!users.queries.some((q) => /DeleteMyAccount/.test(q.sql)));
  assert.strictEqual((await users.call("DELETE /me", { user: me, body: {} })).code, 400);
});

test("delete account: right password deletes the TOKEN user (no id in the request); POST alias behaves the same", async () => {
  users.queries.length = 0;
  users.state.mysqlImpl = byProc({
    GetPasswordHashForUser: async () => users.rows({ password: hash }),
    DeleteMyAccount: async () => users.rows({ courses_archived: 2, live_classes_cancelled: 1 }),
  });
  const r = await users.call("POST /me/delete", { user: me, body: { password: "old-password", id: 1 } });
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, { courses_archived: 2, live_classes_cancelled: 1 });
  const del = users.queries.find((q) => /DeleteMyAccount/.test(q.sql));
  assert.deepStrictEqual(del.p, [9]);
  users.state.mysqlImpl = byProc({ GetPasswordHashForUser: async () => users.rows({ password: hash }), DeleteMyAccount: async () => { throw users.denial("Settle your wallet balance before deleting your account"); } });
  assert.strictEqual((await users.call("DELETE /me", { user: { id: 9, role: "teacher" }, body: { password: "old-password" } })).code, 400);
});

test("change password: checks the current one, refuses reuse, returns a fresh token pair", async () => {
  users.queries.length = 0;
  users.state.mysqlImpl = byProc({
    GetPasswordHashForUser: async () => users.rows({ password: hash }),
    ChangeMyPassword: async () => [[[], {}]],
    GetUserForRefresh: async () => users.rows({ id: 9, name: "N", email: "n@x.com", role: "student", status: "active" }),
  });
  const body = { current_password: "old-password", new_password: "brand-new-pass" };
  const r = await users.call("POST /me/password", { user: me, body });
  assert.strictEqual(r.code, 200);
  assert.ok(r.body.token && r.body.refreshToken);
  const change = users.queries.find((q) => /ChangeMyPassword/.test(q.sql));
  assert.ok(await bcrypt.compare("brand-new-pass", change.p[1]), "a bcrypt hash of the NEW password is stored");
  assert.strictEqual((await users.call("POST /me/password", { user: me, body: { ...body, current_password: "wrong-pass" } })).code, 403);
  assert.strictEqual((await users.call("POST /me/password", { user: me, body: { current_password: "old-password", new_password: "old-password" } })).code, 400);
  assert.strictEqual((await users.call("POST /me/password", { user: me, body: { current_password: "old-password", new_password: "short" } })).code, 400);
});

