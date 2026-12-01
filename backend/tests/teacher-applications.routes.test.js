// Run: node --test backend/tests/teacher-applications.routes.test.js  (bug #17)
const test = require("node:test");
const assert = require("node:assert");
const { call, queries, state, denial, rows } = require("./_harness")("../routes/teacher-applications");

const student = { id: 9, role: "student" };
const admin = { id: 1, role: "admin" };
const good = { qualification: "BSc CSE, 3 years tutoring", expertise_area: "Databases" };

test("apply: applicant is the token user; extra body fields are ignored", async () => {
  state.mysqlImpl = async () => rows({ application_id: 5, status: "pending" });
  const r = await call("POST /", { user: student, body: { ...good, user_id: 1, status: "approved" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.deepStrictEqual(r.body.data, { id: 5, status: "pending" });
  assert.match(q.sql, /CALL SubmitTeacherApplication\(\?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [9, good.qualification, good.expertise_area]);
  assert.strictEqual(q.user, "s_user");
});
test("apply: bad input -> 400 and no DB call", async () => {
  queries.length = 0;
  for (const body of [{}, { qualification: "x" }, { ...good, qualification: "  " }, { ...good, expertise_area: ["a"] }, { ...good, expertise_area: "x".repeat(201) }, { ...good, qualification: { a: 1 } }]) {
    assert.strictEqual((await call("POST /", { user: student, body })).code, 400, JSON.stringify(body));
  }
  assert.strictEqual(queries.length, 0);
});
test("apply: duplicate -> 409, non-student -> 403", async () => {
  state.mysqlImpl = async () => { throw denial("You already have a pending application"); };
  assert.strictEqual((await call("POST /", { user: student, body: good })).code, 409);
  state.mysqlImpl = async () => { throw denial("Only students can apply to become teachers"); };
  assert.strictEqual((await call("POST /", { user: { id: 4, role: "teacher" }, body: good })).code, 403);
});
test("list: status filter is optional, must be a string; runs on the caller's pool", async () => {
  state.mysqlImpl = async () => rows({ id: 5, status: "pending" });
  const r = await call("GET /", { user: admin, query: { status: "pending" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(q.p, [1, "pending"]);
  assert.strictEqual(q.user, "a_user");
  await call("GET /", { user: student });
  assert.deepStrictEqual(queries.pop().p, [9, null]);
  queries.length = 0;
  assert.strictEqual((await call("GET /", { user: admin, query: { status: ["a", "b"] } })).code, 400);
  assert.strictEqual(queries.length, 0);
});
test("review: admin id from token, decision passed through; the DB decides who may review", async () => {
  state.mysqlImpl = async () => rows({ application_id: 5, user_id: 9, status: "approved" });
  const r = await call("PUT /:id", { user: admin, params: { id: "5" }, body: { decision: "approved" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, { id: 5, user_id: 9, status: "approved" });
  assert.match(q.sql, /CALL ReviewTeacherApplication\(\?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [1, 5, "approved"]);

  state.mysqlImpl = async () => { throw denial("Only admins can review applications"); };
  assert.strictEqual((await call("PUT /:id", { user: student, params: { id: "5" }, body: { decision: "approved" } })).code, 403);
  state.mysqlImpl = async () => { throw denial("Application has already been reviewed"); };
  assert.strictEqual((await call("PUT /:id", { user: admin, params: { id: "5" }, body: { decision: "rejected" } })).code, 409);
  state.mysqlImpl = async () => { throw denial("Application not found"); };
  assert.strictEqual((await call("PUT /:id", { user: admin, params: { id: "99" }, body: { decision: "rejected" } })).code, 404);
});
test("review: bad id or missing/typed decision -> 400 and no DB call", async () => {
  queries.length = 0;
  assert.strictEqual((await call("PUT /:id", { user: admin, params: { id: "abc" }, body: { decision: "approved" } })).code, 400);
  assert.strictEqual((await call("PUT /:id", { user: admin, params: { id: "5" }, body: {} })).code, 400);
  assert.strictEqual((await call("PUT /:id", { user: admin, params: { id: "5" }, body: { decision: ["approved"] } })).code, 400);
  assert.strictEqual(queries.length, 0);
});
