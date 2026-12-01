// Run: node --test backend/tests/verify.routes.test.js
// (Its own file: config/db.js is cached per process, so two route harnesses cannot share one.)
const test = require("node:test");
const assert = require("node:assert");
const h = require("./_harness")("../routes/verify");

const row = { code: "EDU-A1B2C3D4E5F6", student_name: "Rahul", course_title: "DSA", instructor_name: "Aarav", completed_at: "2026-09-20", issued_at: "2026-09-21" };
const one = async () => [[[row], {}], []];

test("verify: public procedure on the student pool; code is normalised; bad shapes are 400 before any query", async () => {
  h.state.mysqlImpl = one;
  const r = await h.call("GET /:code", { params: { code: "edu-a1b2c3d4e5f6" } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.data.valid, true);
  assert.strictEqual(r.body.data.student_name, "Rahul");
  assert.strictEqual(q.user, "s_user");
  assert.match(q.sql, /CALL VerifyCertificate\(\?\)/);
  assert.deepStrictEqual(q.p, ["EDU-A1B2C3D4E5F6"]);
  for (const bad of ["1", "EDU-XYZ", "EDU-A1B2C3D4E5F6'; DROP", "EDU-A1B2C3D4E5F"]) {
    assert.strictEqual((await h.call("GET /:code", { params: { code: bad } })).code, 400, bad);
  }
  assert.strictEqual(h.queries.length, 0);
});

test("verify: unknown code -> 404; unexpected failure -> generic 500", async () => {
  h.state.mysqlImpl = async () => { throw h.denial("Certificate not found"); };
  assert.strictEqual((await h.call("GET /:code", { params: { code: "EDU-000000000000" } })).code, 404);
  h.state.mysqlImpl = async () => { throw new Error("boom"); };
  const r = await h.silent(() => h.call("GET /:code", { params: { code: "EDU-000000000000" } }));
  assert.strictEqual(r.code, 500);
});

test("verify: the 61st lookup from one IP inside the window is 429 (brute-force guard)", async () => {
  h.state.mysqlImpl = one;
  h.queries.length = 0;
  const codes = [];
  for (let i = 0; i < 70; i++) codes.push((await h.call("GET /:code", { params: { code: "EDU-A1B2C3D4E5F6" } })).code);
  const firstBlocked = codes.indexOf(429);
  assert.ok(firstBlocked > 0 && firstBlocked <= 60, "blocked at " + firstBlocked);
  assert.ok(codes.slice(firstBlocked).every((c) => c === 429));
});
