// Run: node --test backend/tests/db.config.test.js
// Uses no real database: mysql2 is replaced with a recorder.
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

const created = [];
const calls = [];
const origLoad = Module._load;
Module._load = function (req, ...r) {
  if (req === 'mysql2/promise') {
    return { createPool: (o) => { created.push(o); return { opts: o, query: async (sql, p) => { calls.push({ user: o.user, sql, p }); return [[[{ ok: 1 }], { affectedRows: 0 }]]; } }; } };
  }
  return origLoad.call(this, req, ...r);
};
Object.assign(process.env, {
  DB_HOST: 'h', DB_NAME: 'edumatrix',
  DB_STUDENT_USER: 'edumatrix_student', DB_STUDENT_PASSWORD: 'sp',
  DB_TEACHER_USER: 'edumatrix_teacher', DB_TEACHER_PASSWORD: 'tp',
  DB_ADMIN_USER: 'edumatrix_admin', DB_ADMIN_PASSWORD: 'ap',
});
const db = require('../config/db');

test('three pools, each with its own account', () => {
  assert.deepStrictEqual(created.map((c) => c.user), ['edumatrix_student', 'edumatrix_teacher', 'edumatrix_admin']);
});
test('callProcedure uses the pool for the caller role and binds user id first', async () => {
  const rows = await db.callProcedure({ id: 9, role: 'teacher' }, 'CreateCourse', ['T', 'D', 0, 1, 'beginner']);
  const c = calls.pop();
  assert.strictEqual(c.user, 'edumatrix_teacher');
  assert.strictEqual(c.sql, 'CALL CreateCourse(?, ?, ?, ?, ?, ?)');
  assert.deepStrictEqual(c.p, [9, 'T', 'D', 0, 1, 'beginner']);
  assert.deepStrictEqual(rows[0], [{ ok: 1 }]);
});
test('unknown role and injection-y procedure names are rejected', async () => {
  await assert.rejects(db.callProcedure({ id: 1, role: 'root' }, 'CreateCourse'));
  await assert.rejects(db.callProcedure({ id: 1, role: 'admin' }, 'X(1); DROP TABLE users; --'));
});
test('no raw db.query is exported any more - every read/write is a procedure call', () => {
  assert.strictEqual(db.query, undefined);
});
test('isProcedureDenial', () => {
  assert.ok(db.isProcedureDenial({ sqlState: '45000' }));
  assert.ok(!db.isProcedureDenial({ sqlState: '23000' }));
});
test('missing env var fails loudly', () => {
  const p = require.resolve('../config/db'); delete require.cache[p];
  delete process.env.DB_ADMIN_PASSWORD;
  assert.throws(() => require('../config/db'), /DB_ADMIN_PASSWORD/);
});

// The mobile app branches on these exact statuses (402 -> "coming soon", 409 -> refresh, ...).
// Reads the REAL SQL so rewording a SIGNAL message cannot silently change an HTTP code.
test('SIGNAL messages in procedures.sql map to the statuses the app relies on', () => {
  const fs = require('fs');
  const path = require('path');
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'procedures.sql'), 'utf8');
  const messages = new Set([...sql.matchAll(/MESSAGE_TEXT\s*=\s*'([^']+)'/g)].map((m) => m[1]));
  const expected = {
    'Payment required: paid courses are not available yet': 402,
    'Already enrolled in this course': 409,
    'Course not found': 404,
    'Book not found': 404,
    'Course is not open for enrollment': 400,
    'Book is out of stock': 400,
    'You must be enrolled in this course': 400,
    'Account is blocked': 403,
    'Only teachers can create courses': 403,
  };
  for (const [msg, status] of Object.entries(expected)) {
    assert.ok(messages.has(msg), `procedures.sql no longer raises "${msg}" - update this test and the app together`);
    assert.strictEqual(db.denialStatus({ sqlMessage: msg }), status, msg);
  }
  // Nothing an authorization check raises may fall through to a generic 400.
  for (const m of messages) {
    if (/^(only|you can only|admins? cannot|cannot)/i.test(m)) assert.strictEqual(db.denialStatus({ sqlMessage: m }), 403, m);
  }
});

test('sendDbError: a missing MySQL grant is a 403 (not a 500) and does not leak the MySQL message', () => {
  const run = (err) => {
    let out;
    const res = { status(c) { this.code = c; return this; }, json(b) { out = { code: this.code, body: b }; } };
    const origErr = console.error; console.error = () => {};
    try { db.sendDbError(res, err, 'Failed'); } finally { console.error = origErr; }
    return out;
  };
  const denied = run({ errno: 1370, sqlMessage: "execute command denied to user 'edumatrix_admin'@'localhost' for routine 'edumatrix.PurchaseBook'" });
  assert.strictEqual(denied.code, 403);
  assert.deepStrictEqual(denied.body, { success: false, message: 'Forbidden' });
  assert.strictEqual(run({ errno: 1142, sqlMessage: 'SELECT command denied' }).code, 403);
  assert.strictEqual(run({ errno: 1064, sqlMessage: 'syntax' }).code, 500);           // real bugs stay 500
  assert.strictEqual(run({ errno: 1452, sqlMessage: 'fk' }).code, 400);                // unchanged
  for (const errno of [1264, 1406, 1366, 1292]) {                                       // unstorable input is a 400, not a crash
    const r = run({ errno, sqlMessage: "Out of range value for column 'p_price' at row 1" });
    assert.deepStrictEqual([r.code, r.body], [400, { success: false, message: 'Invalid input' }], String(errno));
  }
  assert.strictEqual(run({ sqlState: '45000', sqlMessage: 'Course not found' }).code, 404); // unchanged
});
