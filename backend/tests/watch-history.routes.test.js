// Run: node --test backend/tests/watch-history.routes.test.js  (bug #19)
const test = require("node:test");
const assert = require("node:assert");
const { call, queries, state, denial, rows } = require("./_harness")("../routes/watch-history");

const student = { id: 9, role: "student" };

test("record: caller from token, numeric args, course progress returned as a number", async () => {
  state.mysqlImpl = async () => rows({ course_id: 3, video_id: 21, course_progress: "37.50" });
  const r = await call("POST /", { user: student, body: { video_id: "21", progress: "62.5", user_id: 1 } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, { course_id: 3, video_id: 21, course_progress: 37.5 });
  assert.match(q.sql, /CALL RecordWatchProgress\(\?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [9, 21, 62.5]);
  assert.strictEqual(q.user, "s_user");
});
test("record: boundaries 0 and 100 are valid", async () => {
  state.mysqlImpl = async () => rows({ course_id: 3, video_id: 21, course_progress: 0 });
  assert.strictEqual((await call("POST /", { user: student, body: { video_id: 21, progress: 0 } })).code, 200);
  assert.strictEqual((await call("POST /", { user: student, body: { video_id: 21, progress: 100 } })).code, 200);
});
test("record: bad input -> 400 and no DB call", async () => {
  queries.length = 0;
  const bad = [{}, { video_id: 1 }, { progress: 5 }, { video_id: "x", progress: 5 }, { video_id: 1, progress: -0.1 }, { video_id: 1, progress: 100.1 },
    { video_id: 1, progress: "abc" }, { video_id: 1, progress: "" }, { video_id: 1, progress: null }, { video_id: 1, progress: [50] }, { video_id: [1], progress: 5 }];
  for (const body of bad) assert.strictEqual((await call("POST /", { user: student, body })).code, 400, JSON.stringify(body));
  assert.strictEqual(queries.length, 0);
});
test("record: not enrolled / unknown video -> 403 / 404 from the procedure", async () => {
  state.mysqlImpl = async () => { throw denial("You must be enrolled in this course"); };
  assert.strictEqual((await call("POST /", { user: student, body: { video_id: 21, progress: 10 } })).code, 400);
  state.mysqlImpl = async () => { throw denial("Video not found"); };
  assert.strictEqual((await call("POST /", { user: student, body: { video_id: 999, progress: 10 } })).code, 404);
});
