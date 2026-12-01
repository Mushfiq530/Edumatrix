// Run: node --test backend/tests/reports.routes.test.js
// Real config/db.js + real routes/reports.js; only express and mysql2 are faked.
const test = require("node:test");
const assert = require("node:assert");
const Module = require("module");
const { runChain } = require("./_chain");

const routes = {};
const queries = [];
let mysqlImpl = async () => [[]];
const orig = Module._load;
Module._load = function (req, ...rest) {
  if (req === "express") {
    const mk = (m) => (p, ...h) => { routes[m + " " + p] = h.flat(); };
    return { Router: () => ({ get: mk("GET"), post: mk("POST"), put: mk("PUT"), delete: mk("DELETE") }) };
  }
  if (req === "mysql2/promise") {
    return { createPool: (o) => ({ query: async (sql, p) => { queries.push({ user: o.user, sql, p }); return mysqlImpl(sql, p); } }) };
  }
  return orig.call(this, req, ...rest);
};
Object.assign(process.env, {
  DB_HOST: "h", DB_NAME: "e",
  DB_STUDENT_USER: "s_user", DB_STUDENT_PASSWORD: "x",
  DB_TEACHER_USER: "t_user", DB_TEACHER_PASSWORD: "x",
  DB_ADMIN_USER: "a_user", DB_ADMIN_PASSWORD: "x",
});
require("../routes/reports");

const call = (key, { user, body, params, query } = {}) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  runChain(routes[key], { user, body: body || {}, params: params || {}, query: query || {} }, res);
});
const denial = (msg) => Object.assign(new Error(msg), { sqlState: "45000", sqlMessage: msg });
const silent = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

const student = { id: 9, role: "student" };
const admin = { id: 1, role: "admin" };
const good = { subject: "  Video won't play ", category: "technical", description: "Lesson 2 stalls at 0:10" };

test("submit: reporter is the token user; body user_id is ignored; runs on the caller's pool", async () => {
  mysqlImpl = async () => [[[{ report_id: 12 }], {}]];
  const r = await call("POST /", { user: student, body: { ...good, user_id: 1, status: "resolved" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(r.body.id, 12);
  assert.strictEqual(q.user, "s_user");
  assert.match(q.sql, /CALL SubmitReport\(\?, \?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [9, "  Video won't play ", "technical", "Lesson 2 stalls at 0:10"]);
  assert.ok(!q.p.includes(1));
});
test("submit: category is optional (NULL); teacher and admin use their own pools", async () => {
  mysqlImpl = async () => [[[{ report_id: 13 }], {}]];
  await call("POST /", { user: { id: 4, role: "teacher" }, body: { subject: "Payout question", description: "Where is it?" } });
  let q = queries.pop();
  assert.strictEqual(q.user, "t_user"); assert.deepStrictEqual(q.p, [4, "Payout question", null, "Where is it?"]);
  await call("POST /", { user: admin, body: { ...good, category: "" } });
  q = queries.pop();
  assert.strictEqual(q.user, "a_user"); assert.strictEqual(q.p[2], null);
});
test("submit: bad input -> 400 and no DB call", async () => {
  const bad = [
    {},
    { ...good, subject: undefined },
    { ...good, subject: "   " },
    { ...good, subject: { a: 1 } },               // objects/arrays must not reach mysql2's query() expansion
    { ...good, description: ["x"] },
    { ...good, subject: "x".repeat(201) },
    { ...good, description: "x".repeat(5001) },
    { ...good, description: "" },
    { ...good, category: { a: 1 } },
    { ...good, category: "x".repeat(101) },
  ];
  for (const body of bad) {
    queries.length = 0;
    const r = await call("POST /", { user: student, body });
    assert.strictEqual(r.code, 400, JSON.stringify(body));
    assert.strictEqual(queries.length, 0, JSON.stringify(body));
  }
});
test("submit: procedure denials -> 400 (invalid) / 403 (blocked); unexpected -> generic 500", async () => {
  mysqlImpl = async () => { throw denial("Invalid subject (at least 3 characters)"); };
  assert.strictEqual((await call("POST /", { user: student, body: { ...good, subject: "ab" } })).code, 400);
  mysqlImpl = async () => { throw denial("Account is blocked"); };
  assert.strictEqual((await call("POST /", { user: student, body: good })).code, 403);
  mysqlImpl = async () => { throw new Error("connection lost: secret-host"); };
  const r = await silent(() => call("POST /", { user: student, body: good }));
  assert.strictEqual(r.code, 500); assert.ok(!JSON.stringify(r.body).includes("secret-host"));
});
test("list: 'me' resolves to the token user via ListUserReports", async () => {
  mysqlImpl = async () => [[[{ id: 1, subject: "S" }], {}]];
  const r = await call("GET /user/:id", { user: student, params: { id: "me" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200); assert.deepStrictEqual(r.body.data, [{ id: 1, subject: "S" }]);
  assert.strictEqual(q.user, "s_user"); assert.match(q.sql, /CALL ListUserReports/); assert.deepStrictEqual(q.p, [9, 9]);
  assert.ok(!/SELECT/i.test(q.sql));
});
test("list: another user's id is passed through - the procedure decides (403 for non-admin, admin allowed)", async () => {
  mysqlImpl = async () => { throw denial("You can only view your own reports"); };
  assert.strictEqual((await call("GET /user/:id", { user: student, params: { id: "2" } })).code, 403);
  assert.deepStrictEqual(queries.pop().p, [9, 2]);
  mysqlImpl = async () => [[[], {}]];
  const r = await call("GET /user/:id", { user: admin, params: { id: "2" } });
  assert.strictEqual(r.code, 200); assert.strictEqual(queries.pop().user, "a_user");
});
test("list: bad id -> 400 no DB call; unknown user -> 404", async () => {
  queries.length = 0;
  assert.strictEqual((await call("GET /user/:id", { user: student, params: { id: "2 OR 1=1" } })).code, 400);
  assert.strictEqual(queries.length, 0);
  mysqlImpl = async () => { throw denial("User not found"); };
  assert.strictEqual((await call("GET /user/:id", { user: admin, params: { id: "999" } })).code, 404);
});
