// Run: node --test backend/tests/courses.routes.test.js
// Real config/db.js + real routes/courses.js; only express and mysql2 are faked.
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
require("../routes/courses");

const call = (key, { user, body, params, query } = {}) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  runChain(routes[key], { user, body: body || {}, params: params || {}, query: query || {} }, res);
});
const denial = (msg) => Object.assign(new Error(msg), { sqlState: "45000", sqlMessage: msg });
const silent = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

const teacher = { id: 4, role: "teacher" };

test("create: instructor is the token user; body instructor_id is ignored", async () => {
  mysqlImpl = async () => [[[{ course_id: 77 }], {}]];
  const r = await call("POST /", { user: teacher, body: { title: "Intro to SQL", instructor_id: 1, price: 10 } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(r.body.data.instructor_id, 4);
  assert.strictEqual(r.body.data.id, 77);
  assert.strictEqual(q.user, "t_user");
  assert.deepStrictEqual(q.p, [4, "Intro to SQL", "", 10, null, null]);
  assert.ok(!q.p.includes(1));
});
test("create without title -> 400, no DB call", async () => {
  queries.length = 0;
  assert.strictEqual((await call("POST /", { user: teacher, body: {} })).code, 400);
  assert.strictEqual(queries.length, 0);
});
test("create: student-level denial from the procedure -> 403; CHECK failure -> 400", async () => {
  mysqlImpl = async () => { throw denial("Only teachers can create courses"); };
  assert.strictEqual((await call("POST /", { user: { id: 9, role: "student" }, body: { title: "Some title" } })).code, 403);
  mysqlImpl = async () => { throw Object.assign(new Error("chk"), { errno: 3819 }); };
  assert.strictEqual((await call("POST /", { user: teacher, body: { title: "abc" } })).code, 400);
});
test("update maps ownership denial -> 403 and missing course -> 404", async () => {
  mysqlImpl = async () => { throw denial("You can only modify your own courses"); };
  assert.strictEqual((await call("PUT /:id", { user: teacher, params: { id: "5" }, body: { title: "Hacked title" } })).code, 403);
  mysqlImpl = async () => { throw denial("Course not found"); };
  assert.strictEqual((await call("PUT /:id", { user: teacher, params: { id: "5" }, body: {} })).code, 404);
});
test("update sends caller id first and NULL for omitted fields", async () => {
  mysqlImpl = async () => [{}];
  await call("PUT /:id", { user: teacher, params: { id: "5" }, body: { status: "published" } });
  assert.deepStrictEqual(queries.pop().p, [4, 5, null, null, null, null, null, "published"]);
});
test("delete + bad ids", async () => {
  mysqlImpl = async () => [{}];
  assert.strictEqual((await call("DELETE /:id", { user: teacher, params: { id: "5" } })).code, 200);
  assert.strictEqual((await call("DELETE /:id", { user: teacher, params: { id: "5; DROP" } })).code, 400);
  assert.strictEqual((await call("GET /:id", { params: { id: "abc" } })).code, 400);
});
test("anonymous list uses the student pool and ListPublishedCourses", async () => {
  mysqlImpl = async () => [[[{ id: 1, title: "A" }], {}]];
  const r = await call("GET /", { query: { search: "sql", category_id: "2" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200); assert.deepStrictEqual(r.body.data, [{ id: 1, title: "A" }]);
  assert.strictEqual(q.user, "s_user"); assert.match(q.sql, /ListPublishedCourses/); assert.deepStrictEqual(q.p, [2, "sql"]);
  assert.strictEqual((await call("GET /", { query: { category_id: "x" } })).code, 400);
});
test("mine=true needs a token and uses the caller pool", async () => {
  assert.strictEqual((await call("GET /", { query: { mine: "true" } })).code, 401);
  mysqlImpl = async () => [[[{ id: 2 }], {}]];
  await call("GET /", { user: teacher, query: { mine: "true" } });
  const q = queries.pop(); assert.strictEqual(q.user, "t_user"); assert.match(q.sql, /ListMyCourses/);
});
test("course detail: anonymous passes NULL user; logged-in passes the token user", async () => {
  mysqlImpl = async () => [[[{ id: 3, title: "C" }], [{ id: 1, video_url: null }], {}]];
  const anon = await call("GET /:id", { params: { id: "3" } });
  let q = queries.pop();
  assert.strictEqual(q.user, "s_user"); assert.deepStrictEqual(q.p, [null, 3]);
  assert.deepStrictEqual(anon.body.data.videos, [{ id: 1, video_url: null }]);
  await call("GET /:id", { user: teacher, params: { id: "3" } });
  q = queries.pop(); assert.strictEqual(q.user, "t_user"); assert.deepStrictEqual(q.p, [4, 3]);
});
test("draft course for a non-owner -> 404; unexpected error -> generic 500", async () => {
  mysqlImpl = async () => { throw denial("Course not found"); };
  assert.strictEqual((await call("GET /:id", { params: { id: "3" } })).code, 404);
  mysqlImpl = async () => { throw new Error("connection lost: secret-host"); };
  const r = await silent(() => call("GET /:id", { params: { id: "3" } }));
  assert.strictEqual(r.code, 500); assert.ok(!JSON.stringify(r.body).includes("secret-host"));
});

test("create/update: wrong types are rejected by validation with no DB call (bug #20)", async () => {
  const bad = [
    { title: ["a", "b"] },                       // arrays/objects must never reach mysql2's query() expansion
    { title: { $ne: 1 } },
    { title: "x".repeat(201) },
    { title: "Intro", price: -1 },
    { title: "Intro", price: "free" },
    { title: "Intro", price: [5] },
    { title: "Intro", category_id: "3; DROP TABLE courses" },
    { title: "Intro", description: { a: 1 } },
    { title: "Intro", difficulty: ["beginner"] },
    { title: "Intro", price: 1e12 },              // DECIMAL(10,2) overflow: was a 500 from MySQL error 1264
    { title: "Intro", price: "100000000" },
    { title: "Intro", category_id: "99999999999" }, // INT overflow
  ];
  for (const body of bad) {
    queries.length = 0;
    assert.strictEqual((await call("POST /", { user: teacher, body })).code, 400, JSON.stringify(body));
    assert.strictEqual((await call("PUT /:id", { user: teacher, params: { id: "5" }, body })).code, 400, "PUT " + JSON.stringify(body));
    assert.strictEqual(queries.length, 0, JSON.stringify(body));
  }
});

test("GET /categories is public, uses ListCategories on the student pool, and is not shadowed by /:id", async () => {
  mysqlImpl = async () => [[[{ id: 1, name: "Programming" }], {}]];
  const r = await call("GET /categories");
  const q = queries.pop();
  assert.strictEqual(r.code, 200); assert.deepStrictEqual(r.body.data, [{ id: 1, name: "Programming" }]);
  assert.strictEqual(q.user, "s_user"); assert.match(q.sql, /ListCategories/);
});

test("validators enforce the column ranges: INT ids and DECIMAL(10,2) prices (edges accepted, one past rejected)", () => {
  const { isWhole, isMoney } = require("../middleware/validate");
  assert.ok(isWhole("2147483647") && !isWhole("2147483648") && !isWhole("99999999999999999999") && !isWhole(-1) && !isWhole("1.5"));
  assert.ok(isMoney("99999999.99") && isMoney(0) && !isMoney("100000000") && !isMoney(1e12) && !isMoney(-0.01) && !isMoney(NaN));
});
