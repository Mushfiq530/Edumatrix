// Run: node --test backend/tests/notifications.routes.test.js
// Real config/db.js + routes/notifications.js; only express and mysql2 are faked.
// (Needs express-validator installed, like the other route tests.)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const h = require("./_harness")("../routes/notifications");

const student = { id: 9, role: "student" };
const DB = path.join(__dirname, "..", "..", "database");
const sql = (f) => fs.readFileSync(path.join(DB, f), "utf8");
const body = (name) => { const s = sql("procedures.sql"); const i = s.indexOf("CREATE PROCEDURE " + name + "("); return s.slice(i, s.indexOf("END //", i)); };

test("GET /: user id comes from the token; unread is a number; is_read is a boolean", async () => {
  h.state.mysqlImpl = async () => [[[{ id: 1, type: "new_lesson", title: "T", body: "B", is_read: 0, created_at: "x" }], [{ unread: "3" }], {}], []];
  const r = await h.call("GET /", { user: student, query: { user_id: 1 } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.data.unread, 3);
  assert.strictEqual(r.body.data.items[0].is_read, false);
  assert.match(q.sql, /CALL ListMyNotifications\(\?\)/);
  assert.deepStrictEqual(q.p, [9]);
});

test("PUT /read: no id = all (NULL); a numeric id is passed; garbage is 400; unknown id is 404", async () => {
  h.state.mysqlImpl = async () => [{}, []];
  await h.call("PUT /read", { user: student, body: {} });
  assert.deepStrictEqual(h.queries.pop().p, [9, null]);
  await h.call("PUT /read", { user: student, body: { id: "7" } });
  assert.deepStrictEqual(h.queries.pop().p, [9, 7]);
  assert.strictEqual((await h.call("PUT /read", { user: student, body: { id: ["1"] } })).code, 400);
  assert.strictEqual(h.queries.length, 0);
  h.state.mysqlImpl = async () => { throw h.denial("Notification not found"); };
  assert.strictEqual((await h.call("PUT /read", { user: student, body: { id: 5 } })).code, 404);
});

test("POST /devices: token required, owner is the token user, teacher uses own pool", async () => {
  h.state.mysqlImpl = async () => [{}, []];
  const tok = "fcm-token-abcdefghijklmnop";
  assert.strictEqual((await h.call("POST /devices", { user: student, body: {} })).code, 400);
  const r = await h.call("POST /devices", { user: { id: 4, role: "teacher" }, body: { token: tok, user_id: 1 } });
  const q = h.queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(q.user, "t_user");
  assert.deepStrictEqual(q.p, [4, tok, null]);
  h.state.mysqlImpl = async () => { throw h.denial("Invalid device token"); };
  assert.strictEqual((await h.call("POST /devices", { user: student, body: { token: "short" } })).code, 400);
});

test("DELETE /devices/:token: removes only for the caller", async () => {
  h.state.mysqlImpl = async () => [{}, []];
  const r = await h.call("DELETE /devices/:token", { user: student, params: { token: "abc:def" } });
  assert.strictEqual(r.code, 200);
  const q = h.queries.pop();
  assert.match(q.sql, /CALL UnregisterDeviceToken/);
  assert.deepStrictEqual(q.p, [9, "abc:def"]);
});

test("SQL: the three events write notifications inside their own procedures", () => {
  assert.match(body("AddVideo"), /INSERT INTO notifications[\s\S]*'new_lesson'/);
  assert.match(body("ReviewTeacherApplication"), /INSERT INTO notifications[\s\S]*'application_decision'/);
  assert.match(body("AdminSetReportStatus"), /INSERT INTO notifications[\s\S]*'report_status'/);
});

test("SQL: AddVideo captures LAST_INSERT_ID before the notification INSERT can overwrite it", () => {
  const b = body("AddVideo");
  const captured = b.indexOf("SET v_video_id = LAST_INSERT_ID()");
  assert.ok(captured > 0 && captured < b.indexOf("INSERT INTO notifications"));
  assert.ok(!/SELECT LAST_INSERT_ID\(\)/.test(b));
});

test("SQL: notification procedures are granted to every role; tables exist", () => {
  const g = sql("roles_and_grants.sql").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  for (const n of ["ListMyNotifications", "MarkNotificationsRead", "RegisterDeviceToken", "UnregisterDeviceToken"]) {
    const line = g.split("\n").find((l) => l.includes(n));
    assert.ok(line && /student/.test(line) && /teacher/.test(line) && /admin/.test(line), n);
  }
  const schema = sql("schema_extended.sql");
  assert.match(schema, /CREATE TABLE IF NOT EXISTS notifications/);
  assert.match(schema, /UNIQUE KEY unique_device_token \(token\)/);
});
