// Run: node --test backend/tests/enrollments.routes.test.js  (bug #12)
const test = require("node:test");
const assert = require("node:assert");
const { call, queries, state, denial, silent, rows } = require("./_harness")("../routes/enrollments");

const student = { id: 9, role: "student" };

test("enroll: caller id comes from the token; body user_id is ignored; runs on the caller's pool", async () => {
  state.mysqlImpl = async () => rows({ enrollment_id: 12, course_id: 3, progress: 0 });
  const r = await call("POST /", { user: student, body: { course_id: 3, user_id: 1 } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.deepStrictEqual(r.body.data, { id: 12, course_id: 3, progress: 0 });
  assert.strictEqual(q.user, "s_user");
  assert.match(q.sql, /CALL EnrollInCourse\(\?, \?\)/);
  assert.deepStrictEqual(q.p, [9, 3]);
});
test("enroll: string course_id is accepted and passed as a number; teacher/admin use their own pools", async () => {
  state.mysqlImpl = async () => rows({ enrollment_id: 1, course_id: 4, progress: 0 });
  await call("POST /", { user: { id: 4, role: "teacher" }, body: { course_id: "4" } });
  assert.strictEqual(queries.pop().user, "t_user");
  await call("POST /", { user: { id: 1, role: "admin" }, body: { course_id: "4" } });
  const q = queries.pop();
  assert.strictEqual(q.user, "a_user");
  assert.deepStrictEqual(q.p, [1, 4]);
});
test("enroll: bad input -> 400 and no DB call", async () => {
  queries.length = 0;
  for (const body of [{}, { course_id: "x" }, { course_id: -1 }, { course_id: 1.5 }, { course_id: [1] }, { course_id: { a: 1 } }, { course_id: "3; DROP TABLE courses" }]) {
    assert.strictEqual((await call("POST /", { user: student, body })).code, 400, JSON.stringify(body));
  }
  assert.strictEqual(queries.length, 0);
});
test("enroll: procedure denials map to 404 / 409 / 400 / 403", async () => {
  const cases = [["Course not found", 404], ["Already enrolled in this course", 409], ["Course is not open for enrollment", 400], ["Account is blocked", 403], ["Payment required: paid courses are not available yet", 402]];
  for (const [msg, code] of cases) {
    state.mysqlImpl = async () => { throw denial(msg); };
    const r = await call("POST /", { user: student, body: { course_id: 3 } });
    assert.strictEqual(r.code, code, msg);
    assert.strictEqual(r.body.message, msg);
  }
});
test("enroll: unexpected DB error -> generic 500, no internals", async () => {
  state.mysqlImpl = async () => { throw new Error("ER_SECRET table `users`"); };
  const r = await silent(() => call("POST /", { user: student, body: { course_id: 3 } }));
  assert.strictEqual(r.code, 500);
  assert.ok(!JSON.stringify(r.body).includes("users"));
});
