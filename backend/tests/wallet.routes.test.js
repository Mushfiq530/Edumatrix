// Run: node --test backend/tests/wallet.routes.test.js
// Real config/db.js + routes/wallet.js; only express and mysql2 are faked.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const h = require("./_harness")("../routes/wallet");

const teacher = { id: 4, role: "teacher" };
const admin = { id: 1, role: "admin" };
// A two-result-set CALL as mysql2 returns it: [[totals], [transactions], okPacket]
const wallet = (totals, txs) => async () => [[[totals], txs, {}], []];

test("GET /: caller's id is the only argument; decimals come back as numbers; runs on the caller's pool", async () => {
  h.state.mysqlImpl = wallet(
    { balance: "160.00", total_earned: "200.00", total_withdrawn: "40.00" },
    [{ id: 2, amount: "80.00", type: "credit", description: "Sale: X", created_at: "2026-09-01" }]
  );
  const r = await h.call("GET /", { user: teacher, query: { user_id: 99 }, params: { id: 99 } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data.balance, 160);
  assert.deepStrictEqual(r.body.data.total_earned, 200);
  assert.deepStrictEqual(r.body.data.total_withdrawn, 40);
  assert.strictEqual(r.body.data.transactions[0].amount, 80);
  assert.strictEqual(q.user, "t_user");
  assert.match(q.sql, /CALL GetMyWallet\(\?\)/);
  assert.deepStrictEqual(q.p, [4]);
});

test("GET /: a teacher with no sales gets zeros and an empty list, not an error", async () => {
  h.state.mysqlImpl = wallet({ balance: "0.00", total_earned: "0.00", total_withdrawn: "0.00" }, []);
  const r = await h.call("GET /", { user: teacher });
  h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.data.balance, 0);
  assert.deepStrictEqual(r.body.data.transactions, []);
});

test("GET /: admin uses the admin pool; a procedure denial maps to 403; a student account without the grant gets 403", async () => {
  h.state.mysqlImpl = wallet({ balance: "0", total_earned: "0", total_withdrawn: "0" }, []);
  await h.call("GET /", { user: admin });
  assert.strictEqual(h.queries.pop().user, "a_user");

  h.state.mysqlImpl = async () => { throw h.denial("Only teachers can view a wallet"); };
  assert.strictEqual((await h.call("GET /", { user: teacher })).code, 403);

  h.state.mysqlImpl = async () => { throw Object.assign(new Error("denied"), { errno: 1370 }); };
  assert.strictEqual((await h.call("GET /", { user: { id: 9, role: "student" } })).code, 403);
});

test("GET /: unexpected database failure is a generic 500", async () => {
  h.state.mysqlImpl = async () => { throw new Error("boom"); };
  const r = await h.silent(() => h.call("GET /", { user: teacher }));
  assert.strictEqual(r.code, 500);
  assert.strictEqual(r.body.message, "Failed to fetch wallet");
});

test("SQL: CreditTeacherForSale is granted to no account; GetMyWallet only to teacher + admin", () => {
  const grants = fs.readFileSync(path.join(__dirname, "..", "..", "database", "roles_and_grants.sql"), "utf8");
  const active = grants.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.ok(!/CreditTeacherForSale/.test(active), "CreditTeacherForSale must not be granted to any role");
  const line = active.split("\n").find((l) => /GetMyWallet/.test(l));
  assert.ok(line && /edumatrix_teacher/.test(line) && /edumatrix_admin/.test(line) && !/edumatrix_student/.test(line));
  const routes = fs.readFileSync(path.join(__dirname, "..", "routes", "wallet.js"), "utf8");
  assert.ok(!/callProcedure\([^)]*CreditTeacherForSale/.test(routes), "no route may credit a wallet");
});
