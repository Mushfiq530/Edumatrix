// Integration tests for the enrollment and purchase flows against a REAL MySQL.
//
// These are NOT part of `npm test` (that globs tests/*.test.js only). Run them with:
//   cd backend && npm run test:integration
// They need backend/.env filled in and database/run_all.sql already applied (seed data present).
//
// What they touch: the tests create their own users, courses and books (random names), then
// delete the users and courses again. Books cannot be deleted by any role account, so each run
// leaves 5 small test books (titles start "IT Book", stock 0-2) behind - remove them by hand
// as root if you care: DELETE FROM books WHERE title LIKE 'IT Book%';
// Never point this at a production database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const enabled = process.env.EDUMATRIX_INTEGRATION === '1';
const skip = enabled ? false : 'set EDUMATRIX_INTEGRATION=1 (npm run test:integration) to run against MySQL';

let db;
const run = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const made = { students: [], courses: [] };
let admin, teacher, categoryId;

// ---- helpers -------------------------------------------------------------------------------
const first = (sets) => sets[0][0];
const call = (user, name, args) => db.callProcedure(user, name, args);

async function newStudent(label) {
  const email = `it-${run}-${label}@test.invalid`;
  const [rows] = await db.callPublicProcedure('RegisterUser', [`IT ${label}`, email, 'x'.repeat(60)]);
  const user = { id: rows[0].id, role: 'student' };
  made.students.push(user.id);
  return user;
}

async function newCourse({ price = 0, publish = true, lessons = 0 } = {}) {
  const c = first(await call(teacher, 'CreateCourse',
    [`IT Course ${run}`, 'integration test course', price, categoryId, 'beginner']));
  made.courses.push(c.course_id);
  const videoIds = [];
  for (let i = 1; i <= lessons; i++) {
    const v = first(await call(teacher, 'AddVideo', [c.course_id, `Lesson ${i}`, 'https://example.com/v', 5]));
    videoIds.push(v.video_id);
  }
  if (publish) {
    await call(teacher, 'UpdateCourse', [c.course_id, null, null, null, null, null, 'published']);
  }
  return { id: c.course_id, videoIds };
}

async function newBook(stock) {
  const isbn = String(Math.floor(Math.random() * 9e12) + 1e12); // digits only, passes the ISBN check
  const b = first(await call(admin, 'AdminAddBook', [`IT Book ${run}`, 'IT Author', isbn, null, 99.5, stock]));
  return b.book_id;
}

const stockOf = async (_student, bookId) => Number(first(await db.callPublicProcedure('GetBook', [bookId]))?.stock);

// Expects the call to reject with a procedure denial (SQLSTATE 45000) whose message contains `text`.
async function denied(promise, text) {
  await assert.rejects(promise, (err) => {
    assert.equal(err.sqlState, '45000', `expected a procedure denial, got: ${err.message}`);
    assert.match(err.sqlMessage, new RegExp(text, 'i'));
    return true;
  });
}

before(async () => {
  if (!enabled) return;
  db = require('../../config/db');
  const [a] = await db.callPublicProcedure('GetUserForLogin', ['admin@edumatrix.com']);
  const [t] = await db.callPublicProcedure('GetUserForLogin', ['aarav.sharma@email.com']);
  assert.ok(a[0] && t[0], 'seed users missing - run database/run_all.sql first');
  admin = { id: a[0].id, role: 'admin' };
  teacher = { id: t[0].id, role: 'teacher' };
  const [cats] = await db.callPublicProcedure('ListCategories');
  categoryId = cats[0].id;
});

after(async () => {
  if (!enabled || !db) return;
  for (const id of made.courses) await call(teacher, 'DeleteCourse', [id]).catch(() => {});
  for (const id of made.students) await call(admin, 'AdminDeleteUser', [id]).catch(() => {});
  // Close every pool so node:test can exit.
  for (const role of ['student', 'teacher', 'admin']) await db.poolFor(role).end().catch(() => {});
});

// ---- enrollment ----------------------------------------------------------------------------
test('enroll: free published course succeeds with progress 0', { skip }, async () => {
  const s = await newStudent('enroll-ok');
  const c = await newCourse();
  const e = first(await call(s, 'EnrollInCourse', [c.id]));
  assert.equal(e.course_id, c.id);
  assert.equal(Number(e.progress), 0);
  assert.ok(e.enrollment_id > 0);
});

test('enroll: a second enrollment is refused (409 message)', { skip }, async () => {
  const s = await newStudent('enroll-twice');
  const c = await newCourse();
  await call(s, 'EnrollInCourse', [c.id]);
  await denied(call(s, 'EnrollInCourse', [c.id]), 'already enrolled');
});

test('enroll: two simultaneous requests create exactly one enrollment', { skip }, async () => {
  const s = await newStudent('enroll-race');
  const c = await newCourse();
  const results = await Promise.allSettled([
    call(s, 'EnrollInCourse', [c.id]),
    call(s, 'EnrollInCourse', [c.id]),
  ]);
  const ok = results.filter((r) => r.status === 'fulfilled');
  const bad = results.filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1, 'exactly one request may win');
  assert.equal(bad.length, 1);
  assert.equal(bad[0].reason.sqlState, '45000', 'the loser must get a clean denial, not a raw 1062');
  assert.match(bad[0].reason.sqlMessage, /already enrolled/i);
});

test('enroll: draft and archived courses are refused', { skip }, async () => {
  const s = await newStudent('enroll-closed');
  const draft = await newCourse({ publish: false });
  await denied(call(s, 'EnrollInCourse', [draft.id]), 'not open for enrollment');
  const archived = await newCourse();
  await call(teacher, 'UpdateCourse', [archived.id, null, null, null, null, null, 'archived']);
  await denied(call(s, 'EnrollInCourse', [archived.id]), 'not open for enrollment');
});

test('enroll: a priced course is refused with the payment-required message (HTTP 402)', { skip }, async () => {
  const s = await newStudent('enroll-paid');
  const c = await newCourse({ price: 50 });
  await assert.rejects(call(s, 'EnrollInCourse', [c.id]), (err) => {
    assert.equal(err.sqlState, '45000');
    assert.equal(db.denialStatus(err), 402);
    return true;
  });
});

test('enroll: unknown course -> not found', { skip }, async () => {
  const s = await newStudent('enroll-404');
  await denied(call(s, 'EnrollInCourse', [2147483000]), 'course not found');
});

test('enroll: a blocked account is refused, and works again once unblocked', { skip }, async () => {
  const s = await newStudent('enroll-blocked');
  const c = await newCourse();
  await call(admin, 'AdminSetUserStatus', [s.id, 'blocked']);
  await denied(call(s, 'EnrollInCourse', [c.id]), 'blocked');
  await call(admin, 'AdminSetUserStatus', [s.id, 'active']);
  assert.ok(first(await call(s, 'EnrollInCourse', [c.id])).enrollment_id > 0);
});

// ---- watch -> progress -> certificate -------------------------------------------------------
test('watch progress: furthest value kept, course progress averaged, certificate issued once', { skip }, async () => {
  const s = await newStudent('watch');
  const c = await newCourse({ lessons: 2 });
  const [v1, v2] = c.videoIds;

  await denied(call(s, 'RecordWatchProgress', [v1, 100]), 'must be enrolled');
  await call(s, 'EnrollInCourse', [c.id]);
  const newCode = () => `EDU-${require('node:crypto').randomBytes(6).toString('hex').toUpperCase()}`;
  await denied(call(s, 'GetMyCertificate', [c.id, newCode()]), 'not completed');

  assert.equal(Number(first(await call(s, 'RecordWatchProgress', [v1, 100])).course_progress), 50);
  // A re-watch at a lower value must never lower the stored progress.
  assert.equal(Number(first(await call(s, 'RecordWatchProgress', [v1, 10])).course_progress), 50);
  await denied(call(s, 'RecordWatchProgress', [v1, 101]), 'between 0 and 100');

  assert.equal(Number(first(await call(s, 'RecordWatchProgress', [v2, 100])).course_progress), 100);

  await denied(call(s, 'GetMyCertificate', [c.id, 'not-a-code']), 'invalid certificate code');
  const cert1 = first(await call(s, 'GetMyCertificate', [c.id, newCode()]));
  assert.match(cert1.code, /^EDU-[0-9A-F]{12}$/);
  const cert2 = first(await call(s, 'GetMyCertificate', [c.id, newCode()]));
  assert.equal(cert2.code, cert1.code, 'the certificate is issued once, not re-rolled');
});

// ---- book purchase -------------------------------------------------------------------------
test('purchase: succeeds, records the price and decrements stock by one', { skip }, async () => {
  const s = await newStudent('buy-ok');
  const book = await newBook(3);
  const p = first(await call(s, 'PurchaseBook', [book]));
  assert.ok(p.purchase_id > 0);
  assert.equal(Number(p.amount), 99.5);
  assert.equal(await stockOf(s, book), 2);
});

test('purchase: unknown book -> not found', { skip }, async () => {
  const s = await newStudent('buy-404');
  await denied(call(s, 'PurchaseBook', [2147483000]), 'book not found');
});

test('purchase: an out-of-stock book is refused and stock never goes negative', { skip }, async () => {
  const s = await newStudent('buy-oos');
  const book = await newBook(1);
  await call(s, 'PurchaseBook', [book]);
  await denied(call(s, 'PurchaseBook', [book]), 'out of stock');
  assert.equal(await stockOf(s, book), 0);
});

test('purchase: 5 buyers racing for the last copy - exactly one wins (bug #11)', { skip }, async () => {
  const buyers = await Promise.all([1, 2, 3, 4, 5].map((i) => newStudent(`buy-race-${i}`)));
  const book = await newBook(1);
  const results = await Promise.allSettled(buyers.map((b) => call(b, 'PurchaseBook', [book])));
  const ok = results.filter((r) => r.status === 'fulfilled');
  const bad = results.filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1, 'only one purchase may succeed');
  for (const r of bad) {
    assert.equal(r.reason.sqlState, '45000');
    assert.match(r.reason.sqlMessage, /out of stock/i);
  }
  assert.equal(await stockOf(buyers[0], book), 0);
});

test('purchase: a blocked account is refused', { skip }, async () => {
  const s = await newStudent('buy-blocked');
  const book = await newBook(1);
  await call(admin, 'AdminSetUserStatus', [s.id, 'blocked']);
  await denied(call(s, 'PurchaseBook', [book]), 'blocked');
  assert.equal(await stockOf(await newStudent('buy-blocked-check'), book), 1, 'stock untouched');
});

test('purchase: the admin MySQL account has no EXECUTE on PurchaseBook (grant check)', { skip }, async () => {
  const book = await newBook(1);
  await assert.rejects(call(admin, 'PurchaseBook', [book]), (err) => {
    assert.ok([1370, 1142].includes(err.errno), `expected an access-denied error, got ${err.errno}: ${err.message}`);
    assert.notEqual(err.sqlState, '45000', 'a grant failure, not a procedure denial');
    return true;
  });
});
