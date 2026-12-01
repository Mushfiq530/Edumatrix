// Run: node --test backend/tests/live.routes.test.js
// Real config/db.js + real routes/live-classes.js; only express and mysql2 are faked (see _harness.js).
const test = require("node:test");
const assert = require("node:assert");
Object.assign(process.env, { JWT_SECRET: "access-secret-for-tests-0000000", JWT_REFRESH_SECRET: "refresh-secret-for-tests-111111" });
delete process.env.LIVE_ALLOWED_HOSTS;
const h = require("./_harness")("../routes/live-classes");

const teacher = { id: 4, role: "teacher" };
const admin = { id: 1, role: "admin" };
const student = { id: 9, role: "student" };
const good = { course_id: 7, title: "  Joins Q&A  ", starts_at: "2026-10-12T20:00:00+06:00", duration_min: 60, join_url: "https://meet.google.com/abc-defg-hij" };
const created = h.rows({ id: 5, status: "scheduled", starts_at: "2026-10-12T14:00:00Z", ends_at: "2026-10-12T15:00:00Z" });

test("schedule: UTC conversion, caller from the token, runs on the teacher pool, body extras ignored", async () => {
  h.state.mysqlImpl = async () => created;
  const r = await h.call("POST /", { user: teacher, body: { ...good, teacher_id: 1, user_id: 1, status: "live" } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(q.user, "t_user");
  assert.match(q.sql, /CALL ScheduleLiveClass\(\?, \?, \?, \?, \?, \?, \?\)/);
  assert.deepStrictEqual(q.p, [4, 7, "  Joins Q&A  ", null, "2026-10-12 14:00:00", 60, "https://meet.google.com/abc-defg-hij"]);
  assert.strictEqual(r.body.data.title, "Joins Q&A");
  assert.strictEqual(r.body.data.join_url, good.join_url);
});

test("schedule: without a join_url a private Jitsi room is created", async () => {
  h.state.mysqlImpl = async () => created;
  const { join_url, ...noUrl } = good;
  const r = await h.call("POST /", { user: admin, body: noUrl });
  const q = h.queries.pop();
  assert.strictEqual(q.user, "a_user");
  assert.match(q.p[6], /^https:\/\/meet\.jit\.si\/edumatrix-[0-9a-f]{24}$/);
  assert.strictEqual(r.body.data.join_url, q.p[6]);
});

test("schedule: students are stopped before the database; bad input is a 400 and never reaches MySQL", async () => {
  const before = h.queries.length;
  assert.strictEqual((await h.call("POST /", { user: student, body: good })).code, 403);
  const bads = [
    { ...good, starts_at: "2026-10-12T20:00:00" },          // no time zone
    { ...good, starts_at: "tomorrow" },
    { ...good, join_url: "http://meet.google.com/x" },       // not https
    { ...good, join_url: "https://evil.example.com/room" },  // host not allowed
    { ...good, join_url: "https://user:pw@meet.google.com/x" },
    { ...good, join_url: "https://meet.google.com.evil.io/x" },
    { ...good, duration_min: 4 }, { ...good, duration_min: 481 }, { ...good, duration_min: "abc" },
    { ...good, title: "" }, { ...good, title: ["a"] }, { ...good, course_id: "x" },
  ];
  for (const body of bads) assert.strictEqual((await h.call("POST /", { user: teacher, body })).code, 400, JSON.stringify(body));
  assert.strictEqual(h.queries.length, before);
});

test("schedule: zoom subdomains and LIVE_ALLOWED_HOSTS work", async () => {
  h.state.mysqlImpl = async () => created;
  assert.strictEqual((await h.call("POST /", { user: teacher, body: { ...good, join_url: "https://us02web.zoom.us/j/123" } })).code, 201);
  process.env.LIVE_ALLOWED_HOSTS = "classroom.school.bd";
  assert.strictEqual((await h.call("POST /", { user: teacher, body: { ...good, join_url: "https://meet.google.com/x" } })).code, 400);
  assert.strictEqual((await h.call("POST /", { user: teacher, body: { ...good, join_url: "https://classroom.school.bd/r/1" } })).code, 201);
  delete process.env.LIVE_ALLOWED_HOSTS;
  h.queries.length = 0;
});

test("procedure denials map to HTTP codes", async () => {
  for (const [msg, code] of [["You already have a live class at that time", 409], ["You can only modify your own courses", 403], ["Course not found", 404], ["Start time must be in the future", 400]]) {
    h.state.mysqlImpl = async () => { throw h.denial(msg); };
    assert.strictEqual((await h.call("POST /", { user: teacher, body: good })).code, code, msg);
  }
});

test("update: omitted fields are NULL (unchanged), an empty description is passed through to clear it", async () => {
  h.state.mysqlImpl = async () => created;
  const r = await h.call("PUT /:id", { user: teacher, params: { id: "5" }, body: { description: "", duration_min: "45" } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(q.p, [4, 5, null, "", null, 45, null]);
  assert.strictEqual((await h.call("PUT /:id", { user: teacher, params: { id: "x" }, body: {} })).code, 400);
  assert.strictEqual((await h.call("PUT /:id", { user: student, params: { id: "5" }, body: {} })).code, 403);
});

test("join: any signed-in user reaches the procedure on their own pool; booleans are real booleans in lists", async () => {
  h.state.mysqlImpl = async () => h.rows({ id: 5, title: "T", join_url: "https://meet.jit.si/x", status: "scheduled" });
  const r = await h.call("POST /:id/join", { user: student, params: { id: "5" } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(q.user, "s_user");
  assert.deepStrictEqual(q.p, [9, 5]);
  assert.strictEqual(r.body.data.join_url, "https://meet.jit.si/x");

  h.state.mysqlImpl = async () => h.rows({ id: 5, can_join: 1, is_mine: 0, join_url: null });
  const l = await h.call("GET /", { user: student, query: { range: "past" } });
  assert.strictEqual(h.queries.pop().p[1], "past");
  assert.strictEqual(l.body.data[0].can_join, true);
  assert.strictEqual(l.body.data[0].is_mine, false);
});

test("attendance / start / end / cancel are teacher+admin only; ids are validated", async () => {
  for (const key of ["GET /:id/attendance", "POST /:id/start", "POST /:id/end", "POST /:id/cancel"]) {
    assert.strictEqual((await h.call(key, { user: student, params: { id: "5" } })).code, 403, key);
    assert.strictEqual((await h.call(key, { user: teacher, params: { id: "abc" } })).code, 400, key);
  }
  h.state.mysqlImpl = async () => { throw h.denial("You can only modify your own live classes"); };
  assert.strictEqual((await h.call("POST /:id/start", { user: teacher, params: { id: "5" } })).code, 403);
});
