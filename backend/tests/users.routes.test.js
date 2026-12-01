// Run: node --test backend/tests/users.routes.test.js
// Real config/db.js + routes/users.js; only express and mysql2 are faked.
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

const routes = {};
const queries = [];
let mysqlImpl;
const orig = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'express') {
    // GET handlers are single functions here; the account routes (POST/DELETE chains) are covered in users.account.test.js
    return { Router: () => ({ get: (p, h) => { routes['GET ' + p] = h; }, post() {}, delete() {} }) };
  }
  if (req === 'mysql2/promise') {
    return { createPool: (o) => ({ query: async (sql, p) => { queries.push({ user: o.user, sql, p }); return mysqlImpl(sql, p); } }) };
  }
  return orig.call(this, req, ...rest);
};
Object.assign(process.env, {
  DB_HOST: 'h', DB_NAME: 'e',
  DB_STUDENT_USER: 's_user', DB_STUDENT_PASSWORD: 'x',
  DB_TEACHER_USER: 't_user', DB_TEACHER_PASSWORD: 'x',
  DB_ADMIN_USER: 'a_user', DB_ADMIN_PASSWORD: 'x',
  JWT_SECRET: 'access-secret-for-tests-0000000', JWT_REFRESH_SECRET: 'refresh-secret-for-tests-111111',
});
require('../routes/users');

const call = (key, { user, params } = {}) => new Promise((resolve) => {
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); } };
  routes[key]({ user, params: params || {}, query: {}, body: {} }, res);
});
const denial = (msg) => Object.assign(new Error(msg), { sqlState: '45000', sqlMessage: msg });

const student = { id: 8, role: 'student' };
const enr = [{ id: 1, title: 'C1', progress: 40 }];
const pur = [{ book_id: 2, title: 'B', amount: 10 }];
const stats = [{ total_courses: 1, completed_courses: 0, avg_progress: '40.0', total_books_purchased: 1, total_spent: '10.00' }];
const dashboard = [[enr, pur, stats, {}]];

test('/me resolves to the token user and never to a client-supplied id', async () => {
  mysqlImpl = async (sql) => (/GetUserProfile/.test(sql) ? [[[{ id: 8, name: 'S' }], {}]] : dashboard);
  const r = await call('GET /:id', { user: student, params: { id: 'me' } });
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, { id: 8, name: 'S', enrollments: enr, purchases: pur });
  assert.deepStrictEqual(queries.map((q) => q.p), [[8, 8], [8, 8]]);
  assert.ok(queries.every((q) => q.user === 's_user'));
  queries.length = 0;
});
test('another user id is passed to the procedure, which denies it -> 403', async () => {
  mysqlImpl = async () => { throw denial('You can only view your own profile'); };
  const r = await call('GET /:id', { user: student, params: { id: '3' } });
  assert.strictEqual(r.code, 403);
  assert.deepStrictEqual(queries.pop().p, [8, 3]);
});
test('unknown user -> 404; junk id -> 400 without touching the DB', async () => {
  mysqlImpl = async () => { throw denial('User not found'); };
  assert.strictEqual((await call('GET /:id', { user: { id: 1, role: 'admin' }, params: { id: '999' } })).code, 404);
  queries.length = 0;
  assert.strictEqual((await call('GET /:id', { user: student, params: { id: '1 OR 1=1' } })).code, 400);
  assert.strictEqual((await call('GET /:id/analytics', { user: student, params: { id: 'x' } })).code, 400);
  assert.strictEqual(queries.length, 0);
});
test('analytics come from the database stats row, not literals (bugs #14/#16)', async () => {
  mysqlImpl = async () => dashboard;
  const r = await call('GET /:id/analytics', { user: student, params: { id: 'me' } });
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, {
    enrolledCourses: 1, completedCourses: 0, avgProgress: 40, booksPurchased: 1, totalSpent: 10, courses: enr, purchases: pur
  });
  assert.match(queries.pop().sql, /GetUserDashboard/);
});
test('analytics for a user with no activity -> zeros, not errors', async () => {
  mysqlImpl = async () => [[[], [], [{ total_courses: 0, completed_courses: 0, avg_progress: null, total_books_purchased: 0, total_spent: '0.00' }], {}]];
  const r = await call('GET /:id/analytics', { user: student, params: { id: 'me' } });
  assert.strictEqual(r.body.data.avgProgress, 0); assert.strictEqual(r.body.data.totalSpent, 0);
  assert.deepStrictEqual(r.body.data.courses, []);
});
