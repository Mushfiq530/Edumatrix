// Run: node --test backend/tests/videos.routes.test.js
// Real config/db.js + real routes/videos.js; only express and mysql2 are faked.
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
require("../routes/videos");

const call = (key, { user, body, params, query } = {}) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  runChain(routes[key], { user, body: body || {}, params: params || {}, query: query || {} }, res);
});
const denial = (msg) => Object.assign(new Error(msg), { sqlState: "45000", sqlMessage: msg });
const silent = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };

const teacher = { id: 4, role: "teacher" };
const admin = { id: 1, role: "admin" };
const created = [[[{ video_id: 31, lesson_order: 3, duration_min: 10 }], {}]];
const good = { course_id: 7, title: "  Joins  ", video_url: "https://youtu.be/abc", duration_min: 12 };

test("add: caller id comes from the token, runs on the caller's pool, body extras are ignored", async () => {
  mysqlImpl = async () => [[[{ video_id: 31, lesson_order: 3, duration_min: 12 }], {}]];
  const r = await call("POST /", { user: teacher, body: { ...good, instructor_id: 1, user_id: 1, lesson_order: 99 } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.deepStrictEqual(r.body.data, { id: 31, course_id: 7, title: "Joins", video_url: "https://youtu.be/abc", duration_min: 12, lesson_order: 3 });
  assert.strictEqual(q.user, "t_user");
  assert.match(q.sql, /CALL AddVideo\(\?, \?, \?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [4, 7, "  Joins  ", "https://youtu.be/abc", 12]);
});
test("add: admin uses the admin pool; omitted duration is passed as NULL (procedure defaults it)", async () => {
  mysqlImpl = async () => created;
  const r = await call("POST /", { user: admin, body: { course_id: "7", title: "Intro", video_url: "http://x.test/v" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(r.body.data.duration_min, 10);
  assert.strictEqual(q.user, "a_user");
  assert.deepStrictEqual(q.p, [1, 7, "Intro", "http://x.test/v", null]);
});
test("add: bad input -> 400 and no DB call", async () => {
  const bad = [
    {},
    { ...good, course_id: undefined },
    { ...good, course_id: "7; DROP TABLE videos" },
    { ...good, title: "   " },
    { ...good, title: { a: 1 } },                 // objects/arrays must not reach mysql2's query() expansion
    { ...good, title: ["a", "b"] },
    { ...good, title: "x".repeat(251) },
    { ...good, video_url: undefined },
    { ...good, video_url: "https://x.test/" + "a".repeat(500) },
    { ...good, duration_min: "abc" },
    { ...good, duration_min: -5 },
    { ...good, duration_min: 1.5 },
  ];
  for (const body of bad) {
    queries.length = 0;
    const r = await call("POST /", { user: teacher, body });
    assert.strictEqual(r.code, 400, JSON.stringify(body));
    assert.strictEqual(queries.length, 0, JSON.stringify(body));
  }
});
test("add: procedure denials map to 403 / 404 / 400", async () => {
  mysqlImpl = async () => { throw denial("Only teachers can add lessons"); };
  assert.strictEqual((await call("POST /", { user: { id: 9, role: "student" }, body: good })).code, 403);
  mysqlImpl = async () => { throw denial("You can only modify your own courses"); };
  assert.strictEqual((await call("POST /", { user: teacher, body: good })).code, 403);
  mysqlImpl = async () => { throw denial("Course not found"); };
  assert.strictEqual((await call("POST /", { user: teacher, body: good })).code, 404);
  mysqlImpl = async () => { throw denial("Invalid video URL"); };
  const r = await call("POST /", { user: teacher, body: { ...good, video_url: "ftp://nope" } });
  assert.strictEqual(r.code, 400); assert.strictEqual(r.body.message, "Invalid video URL");
});
test("add: CHECK/FK failure -> 400 generic; unexpected error -> generic 500 without internals", async () => {
  mysqlImpl = async () => { throw Object.assign(new Error("chk"), { errno: 3819 }); };
  assert.strictEqual((await call("POST /", { user: teacher, body: good })).code, 400);
  mysqlImpl = async () => { throw new Error("connection lost: secret-host"); };
  const r = await silent(() => call("POST /", { user: teacher, body: good }));
  assert.strictEqual(r.code, 500); assert.ok(!JSON.stringify(r.body).includes("secret-host"));
});
test("delete: calls DeleteVideo as the token user; bad id -> 400", async () => {
  mysqlImpl = async () => [{}];
  const r = await call("DELETE /:id", { user: teacher, params: { id: "31" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(q.user, "t_user"); assert.match(q.sql, /CALL DeleteVideo/); assert.deepStrictEqual(q.p, [4, 31]);
  queries.length = 0;
  assert.strictEqual((await call("DELETE /:id", { user: teacher, params: { id: "31 OR 1=1" } })).code, 400);
  assert.strictEqual(queries.length, 0);
});
test("delete: someone else's lesson -> 403; missing lesson -> 404; student -> 403", async () => {
  mysqlImpl = async () => { throw denial("You can only modify your own courses"); };
  assert.strictEqual((await call("DELETE /:id", { user: teacher, params: { id: "31" } })).code, 403);
  mysqlImpl = async () => { throw denial("Lesson not found"); };
  assert.strictEqual((await call("DELETE /:id", { user: teacher, params: { id: "31" } })).code, 404);
  mysqlImpl = async () => { throw denial("Only teachers can delete lessons"); };
  assert.strictEqual((await call("DELETE /:id", { user: { id: 9, role: "student" }, params: { id: "31" } })).code, 403);
});
test("list: goes through GetCourse (video_url hiding lives in the DB), not a raw SELECT", async () => {
  mysqlImpl = async () => [[[{ id: 7 }], [{ id: 1, video_url: null }, { id: 2, video_url: null }], {}]];
  const student = { id: 9, role: "student" };
  const r = await call("GET /course/:courseId", { user: student, params: { courseId: "7" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, [{ id: 1, video_url: null }, { id: 2, video_url: null }]);
  assert.strictEqual(q.user, "s_user"); assert.match(q.sql, /CALL GetCourse/); assert.deepStrictEqual(q.p, [9, 7]);
  assert.ok(!/SELECT/i.test(q.sql));
});
test("list: bad id -> 400; draft/unknown course -> 404", async () => {
  assert.strictEqual((await call("GET /course/:courseId", { user: teacher, params: { courseId: "abc" } })).code, 400);
  mysqlImpl = async () => { throw denial("Course not found"); };
  assert.strictEqual((await call("GET /course/:courseId", { user: teacher, params: { courseId: "7" } })).code, 404);
});
