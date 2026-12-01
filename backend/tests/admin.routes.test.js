// Run: node --test backend/tests/admin.routes.test.js
// Real config/db.js + real routes/admin.js; only express and mysql2 are faked.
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
require("../routes/admin");

const call = (key, { user, body, params, query } = {}) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  runChain(routes[key], { user, body: body || {}, params: params || {}, query: query || {} }, res);
});
const denial = (msg) => Object.assign(new Error(msg), { sqlState: "45000", sqlMessage: msg });
const silent = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

const admin = { id: 1, role: "admin" };
const notAdmin = { id: 9, role: "student" };
const P = (q) => q.sql.match(/CALL (\w+)/)[1];

test("every handler runs a stored procedure on the admin pool with the token user first - never raw SQL", async () => {
  mysqlImpl = async () => [[[{ total_users: 1, total_courses: 2, total_books: 3, total_revenue: "4.50", active_today: 0, video_id: 1, book_id: 1, status: "blocked" }], {}]];
  const cases = [
    ["GET /dashboard", {}, "AdminDashboardStats"],
    ["GET /users", {}, "AdminListUsers"],
    ["PUT /users/:id/status", { params: { id: "5" }, body: { status: "blocked" } }, "AdminSetUserStatus"],
    ["DELETE /users/:id", { params: { id: "5" } }, "AdminDeleteUser"],
    ["GET /logs", {}, "AdminListLoginLogs"],
    ["GET /reports", {}, "AdminListReports"],
    ["PUT /reports/:id", { params: { id: "2" }, body: { status: "resolved" } }, "AdminSetReportStatus"],
    ["POST /books", { body: { title: "T", author: "A", price: 10 } }, "AdminAddBook"],
  ];
  for (const [key, opts, proc] of cases) {
    queries.length = 0;
    const r = await call(key, { user: admin, ...opts });
    assert.ok(r.code < 300, key + " -> " + r.code);
    assert.strictEqual(queries.length, 1, key);
    const q = queries[0];
    assert.strictEqual(q.user, "a_user", key);
    assert.strictEqual(P(q), proc, key);
    assert.strictEqual(q.p[0], 1, key);
    assert.match(q.sql, /^CALL \w+\([?, ]*\)$/, key);   // a bare CALL, nothing else
  }
});
test("a non-admin that gets past the route guard is still denied by the procedure -> 403", async () => {
  mysqlImpl = async () => { throw denial("Only admins can list users"); };
  assert.strictEqual((await call("GET /users", { user: notAdmin })).code, 403);
  mysqlImpl = async () => { throw denial("Only admins can delete users"); };
  assert.strictEqual((await call("DELETE /users/:id", { user: notAdmin, params: { id: "1" } })).code, 403);
});
test("dashboard maps named fields (the old spread reused the key 'total')", async () => {
  mysqlImpl = async () => [[[{ total_users: 10, total_courses: 4, total_books: 7, total_revenue: "1200.50", active_today: 3 }], {}]];
  const r = await call("GET /dashboard", { user: admin });
  assert.deepStrictEqual(r.body.data, { totalUsers: 10, totalCourses: 4, totalBooks: 7, totalRevenue: 1200.5, activeToday: 3 });
});
test("users: filters are passed (NULL when absent); array/object filters -> 400 with no DB call", async () => {
  mysqlImpl = async () => [[[{ id: 2 }], {}]];
  await call("GET /users", { user: admin, query: { role: "teacher", status: "active" } });
  assert.deepStrictEqual(queries.pop().p, [1, "teacher", "active"]);
  await call("GET /users", { user: admin });
  assert.deepStrictEqual(queries.pop().p, [1, null, null]);
  queries.length = 0;
  assert.strictEqual((await call("GET /users", { user: admin, query: { role: ["a", "b"] } })).code, 400);
  assert.strictEqual((await call("GET /users", { user: admin, query: { status: { x: 1 } } })).code, 400);
  assert.strictEqual(queries.length, 0);
  mysqlImpl = async () => { throw denial("Invalid role filter"); };
  assert.strictEqual((await call("GET /users", { user: admin, query: { role: "boss" } })).code, 400);
});
test("status: explicit status required (no toggle); guards map to 403/404/400", async () => {
  queries.length = 0;
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "5" }, body: {} })).code, 400);
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "5" }, body: { status: ["blocked"] } })).code, 400);
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "x" }, body: { status: "blocked" } })).code, 400);
  assert.strictEqual(queries.length, 0);
  mysqlImpl = async () => { throw denial("Admins cannot block themselves"); };
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "1" }, body: { status: "blocked" } })).code, 403);
  mysqlImpl = async () => { throw denial("User not found"); };
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "99" }, body: { status: "active" } })).code, 404);
  mysqlImpl = async () => { throw denial("Invalid status"); };
  assert.strictEqual((await call("PUT /users/:id/status", { user: admin, params: { id: "5" }, body: { status: "banned" } })).code, 400);
});
test("delete user: bad id -> 400; self / other admin -> 403; missing -> 404", async () => {
  queries.length = 0;
  assert.strictEqual((await call("DELETE /users/:id", { user: admin, params: { id: "5 OR 1=1" } })).code, 400);
  assert.strictEqual(queries.length, 0);
  mysqlImpl = async () => { throw denial("Admins cannot delete themselves"); };
  assert.strictEqual((await call("DELETE /users/:id", { user: admin, params: { id: "1" } })).code, 403);
  mysqlImpl = async () => { throw denial("Admin accounts cannot be deleted here"); };
  assert.strictEqual((await call("DELETE /users/:id", { user: admin, params: { id: "2" } })).code, 403);
  mysqlImpl = async () => { throw denial("User not found"); };
  assert.strictEqual((await call("DELETE /users/:id", { user: admin, params: { id: "99" } })).code, 404);
});
test("reports: status filter + update passes notes (NULL keeps existing); validation -> 400", async () => {
  mysqlImpl = async () => [[[], {}]];
  await call("GET /reports", { user: admin, query: { status: "pending" } });
  assert.deepStrictEqual(queries.pop().p, [1, "pending"]);
  mysqlImpl = async () => [{}];
  await call("PUT /reports/:id", { user: admin, params: { id: "2" }, body: { status: "in_review" } });
  assert.deepStrictEqual(queries.pop().p, [1, 2, "in_review", null]);
  await call("PUT /reports/:id", { user: admin, params: { id: "2" }, body: { status: "resolved", admin_notes: "Fixed" } });
  assert.deepStrictEqual(queries.pop().p, [1, 2, "resolved", "Fixed"]);
  queries.length = 0;
  assert.strictEqual((await call("PUT /reports/:id", { user: admin, params: { id: "2" }, body: {} })).code, 400);
  assert.strictEqual((await call("PUT /reports/:id", { user: admin, params: { id: "2" }, body: { status: "resolved", admin_notes: { a: 1 } } })).code, 400);
  assert.strictEqual((await call("PUT /reports/:id", { user: admin, params: { id: "zz" }, body: { status: "resolved" } })).code, 400);
  assert.strictEqual(queries.length, 0);
  mysqlImpl = async () => { throw denial("Report not found"); };
  assert.strictEqual((await call("PUT /reports/:id", { user: admin, params: { id: "2" }, body: { status: "resolved" } })).code, 404);
});
test("add book: args in order, defaults are NULL (procedure defaults stock to 10)", async () => {
  mysqlImpl = async () => [[[{ book_id: 42 }], {}]];
  const r = await call("POST /books", { user: admin, body: { title: "SQL", author: "Ann", isbn: "978-0", category_id: "3", price: "199.5", stock: 5 } });
  assert.strictEqual(r.code, 201); assert.strictEqual(r.body.id, 42);
  assert.deepStrictEqual(queries.pop().p, [1, "SQL", "Ann", "978-0", 3, 199.5, 5]);
  await call("POST /books", { user: admin, body: { title: "Free", author: "Bo", price: 0 } });
  assert.deepStrictEqual(queries.pop().p, [1, "Free", "Bo", null, null, 0, null]);
});
test("add book: bad input -> 400 with no DB call; duplicate ISBN -> 409", async () => {
  const ok = { title: "T", author: "A", price: 10 };
  const badBodies = [
    {}, { ...ok, title: "  " }, { ...ok, title: ["a"] }, { ...ok, author: { a: 1 } },
    { ...ok, price: undefined }, { ...ok, price: "abc" }, { ...ok, price: -1 }, { ...ok, price: [5] },
    { ...ok, isbn: { a: 1 } }, { ...ok, isbn: "1".repeat(21) },
    { ...ok, stock: -3 }, { ...ok, stock: "1.5" }, { ...ok, category_id: "x" },
  ];
  for (const body of badBodies) {
    queries.length = 0;
    assert.strictEqual((await call("POST /books", { user: admin, body })).code, 400, JSON.stringify(body));
    assert.strictEqual(queries.length, 0, JSON.stringify(body));
  }
  mysqlImpl = async () => { throw denial("ISBN already exists"); };
  assert.strictEqual((await call("POST /books", { user: admin, body: { ...ok, isbn: "123" } })).code, 409);
  mysqlImpl = async () => { throw Object.assign(new Error("fk"), { errno: 1452 }); };
  assert.strictEqual((await call("POST /books", { user: admin, body: { ...ok, category_id: 999 } })).code, 400);
});
test("unexpected DB errors never leak internals", async () => {
  mysqlImpl = async () => { throw new Error("connection lost: secret-host"); };
  for (const key of ["GET /dashboard", "GET /logs", "GET /users", "GET /reports"]) {
    const r = await silent(() => call(key, { user: admin }));
    assert.strictEqual(r.code, 500, key); assert.ok(!JSON.stringify(r.body).includes("secret-host"), key);
  }
});
