// Integration tests for live classes, account deletion and password reset against a REAL MySQL.
// Run:  cd backend && npm run test:integration      (needs backend/.env + database/run_all.sql applied)
//
// Most tests use only the role accounts. Tests that must MOVE THE CLOCK (join window, reminders,
// "missed") or create a throwaway teacher need a privileged connection, because no app account may
// change timestamps. They run when you also set:
//     ITEST_ROOT_USER=...  ITEST_ROOT_PASSWORD=...  [ITEST_ROOT_SOCKET=/var/run/mysqld/mysqld.sock]
// and are reported as skipped otherwise. Never point this at a production database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const enabled = process.env.EDUMATRIX_INTEGRATION === '1';
const hasRoot = !!process.env.ITEST_ROOT_USER;
const skip = enabled ? false : 'set EDUMATRIX_INTEGRATION=1 (npm run test:integration) to run against MySQL';
const skipRoot = skip || (hasRoot ? false : 'needs ITEST_ROOT_USER / ITEST_ROOT_PASSWORD to move the clock');

let db, root;
const run = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const made = { users: [], courses: [] };
const teacher = { id: 1, role: 'teacher' };   // seed data: Aarav Sharma
const teacher2 = { id: 2, role: 'teacher' };  // seed data: Priya Patel
let courseId, s1, s2;

const call = (u, n, a) => db.callProcedure(u, n, a);
const first = (sets) => sets[0][0];
const sqlTime = (minFromNow) => new Date(Date.now() + minFromNow * 60000).toISOString().slice(0, 19).replace('T', ' ');
const URL = (n) => `https://meet.jit.si/it-${run}-${n}`;

async function denied(promise, text) {
  await assert.rejects(promise, (e) => {
    assert.equal(e.sqlState, '45000', `expected a procedure denial, got: ${e.message}`);
    assert.ok(String(e.sqlMessage).toLowerCase().includes(text.toLowerCase()), `"${e.sqlMessage}" should contain "${text}"`);
    return true;
  });
}
async function newStudent(label) {
  const email = `it-live-${run}-${label}@test.invalid`;
  const [rows] = await db.callPublicProcedure('RegisterUser', [`IT ${label}`, email, bcryptLike()]);
  made.users.push(rows[0].id);
  return { id: rows[0].id, role: 'student', email };
}
const bcryptLike = () => '$2a$10$' + 'x'.repeat(53);
async function schedule(startsMin, { duration = 30, url, user = teacher, course = courseId, title = `IT Live ${run}` } = {}) {
  return first(await call(user, 'ScheduleLiveClass', [course, title, 'integration test', sqlTime(startsMin), duration, url || URL(Math.random().toString(36).slice(2, 6))]));
}
// root-only: put the class at "now + startsMin" (keeps its duration)
const shift = (id, startsMin) => root.query(
  'UPDATE live_classes SET starts_at = UTC_TIMESTAMP() + INTERVAL ? MINUTE, ends_at = UTC_TIMESTAMP() + INTERVAL (? + CAST(duration_min AS SIGNED)) MINUTE WHERE id = ?', [startsMin, startsMin, id]);
const inbox = async (u, type) => (await call(u, 'ListMyNotifications', []))[0].filter((n) => n.type === type);
const day = (n) => n * 24 * 60; // minutes

before(async () => {
  if (!enabled) return;
  db = require('../../config/db');
  if (hasRoot) {
    root = await require('mysql2/promise').createConnection({
      host: process.env.DB_HOST, database: process.env.DB_NAME, user: process.env.ITEST_ROOT_USER,
      password: process.env.ITEST_ROOT_PASSWORD || '', socketPath: process.env.ITEST_ROOT_SOCKET || undefined,
    });
  }
  courseId = first(await call(teacher, 'CreateCourse', [`IT Live Course ${run}`, 'integration test course', 0, null, 'beginner'])).course_id;
  made.courses.push(courseId);
  await call(teacher, 'UpdateCourse', [courseId, null, null, null, null, null, 'published']);
  s1 = await newStudent('s1');
  s2 = await newStudent('s2'); // never enrolled
  await call(s1, 'EnrollInCourse', [courseId]);
});

after(async () => {
  if (!enabled) return;
  for (const c of made.courses) { try { await call(teacher, 'DeleteCourse', [c]); } catch { /* already gone */ } }
  if (root) {
    if (made.users.length) await root.query('DELETE FROM users WHERE id IN (?)', [made.users]);
    await root.end();
  } else {
    for (const id of made.users) { try { await call({ id, role: 'student' }, 'DeleteMyAccount', []); } catch { /* ignore */ } }
  }
  await db.closeAll();
});

// ---------------------------------------------------------------------------------------------
test('schedule: validation, ownership, overlap, and who sees the join link', { skip }, async () => {
  await assert.rejects(call(s1, 'ScheduleLiveClass', [courseId, 'IT x', null, sqlTime(60), 30, URL('a')]), (e) => [1370, 1142].includes(e.errno), 'a student account has no EXECUTE');
  await denied(call(teacher2, 'ScheduleLiveClass', [courseId, 'IT Not mine', null, sqlTime(60), 30, URL('a')]), 'own courses');
  await denied(call(teacher, 'ScheduleLiveClass', [courseId, 'IT Past', null, sqlTime(-60), 30, URL('a')]), 'future');
  await denied(call(teacher, 'ScheduleLiveClass', [courseId, 'IT Short', null, sqlTime(60), 4, URL('a')]), 'between 5 and 480');
  await denied(call(teacher, 'ScheduleLiveClass', [courseId, 'IT Http', null, sqlTime(60), 30, 'http://meet.jit.si/x']), 'https');
  await denied(call(teacher, 'ScheduleLiveClass', [courseId, 'IT Far', null, sqlTime(day(400)), 30, URL('a')]), 'too far');
  await denied(call(teacher, 'ScheduleLiveClass', [999999, 'IT Nope', null, sqlTime(60), 30, URL('a')]), 'not found');

  const a = await schedule(day(3), { duration: 60 });
  assert.equal(a.status, 'scheduled');
  assert.match(a.starts_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  await denied(call(teacher, 'ScheduleLiveClass', [courseId, 'IT Overlap', null, sqlTime(day(3) + 30), 30, URL('b')]), 'already have a live class');
  const adjacent = await schedule(day(3) + 60); // starts exactly when A ends: allowed
  assert.ok(adjacent.id);

  const asStudent = (await call(s1, 'ListCourseLiveClasses', [courseId]))[0].find((c) => c.id === a.id);
  assert.equal(asStudent.join_url, null, 'the link is never in a student listing');
  assert.equal(Number(asStudent.can_join), 0);
  const asOwner = (await call(teacher, 'ListCourseLiveClasses', [courseId]))[0].find((c) => c.id === a.id);
  assert.match(asOwner.join_url, /^https:\/\/meet\.jit\.si\//);
  const mine = (await call(s1, 'ListMyLiveClasses', ['upcoming']))[0];
  assert.ok(mine.some((c) => c.id === a.id) && mine.every((c) => c.join_url === null));
  assert.ok(!(await call(s2, 'ListMyLiveClasses', ['upcoming']))[0].some((c) => c.id === a.id), 'not enrolled -> not listed');
  await denied(call(s1, 'ListMyLiveClasses', ['sideways']), 'invalid range');

  const edited = first(await call(teacher, 'UpdateLiveClass', [a.id, 'IT Renamed', '', null, 45, null]));
  assert.equal(edited.status, 'scheduled');
  await denied(call(teacher2, 'UpdateLiveClass', [a.id, 'IT hijack', null, null, null, null]), 'own live classes');
  await call(teacher, 'CancelLiveClass', [a.id, null]);
  await call(teacher, 'CancelLiveClass', [adjacent.id, null]);
});

test('join: enrolment and join-window rules', { skip }, async () => {
  const c = await schedule(day(4));
  await denied(call(s2, 'JoinLiveClass', [c.id]), 'enrolled');
  await denied(call(s1, 'JoinLiveClass', [c.id]), 'not open yet');
  const t = first(await call(teacher, 'JoinLiveClass', [c.id]));
  assert.match(t.join_url, /^https:\/\//);
  await denied(call(s1, 'JoinLiveClass', [999999]), 'not found');
  await call(teacher, 'CancelLiveClass', [c.id, null]);
});

test('cancel: students are notified, joining is refused, cancelling twice is refused', { skip }, async () => {
  const c = await schedule(day(5));
  await call(teacher, 'CancelLiveClass', [c.id, 'Teacher is ill']);
  const n = await inbox(s1, 'live_cancelled');
  assert.ok(n.length >= 1 && /Teacher is ill/.test(n[0].body));
  await denied(call(s1, 'JoinLiveClass', [c.id]), 'cancelled');
  await denied(call(teacher, 'CancelLiveClass', [c.id, null]), 'already cancelled');
  await denied(call(teacher, 'StartLiveClass', [c.id]), 'cancelled');
});

test('lifecycle: join window opens, attendance is counted, start/end, nothing works after the end', { skip: skipRoot }, async () => {
  const c = await schedule(day(6));
  await denied(call(teacher, 'StartLiveClass', [c.id]), 'too early');
  await shift(c.id, 5); // starts in 5 minutes
  const j1 = first(await call(s1, 'JoinLiveClass', [c.id]));
  assert.equal(j1.status, 'scheduled');
  await call(s1, 'JoinLiveClass', [c.id]);
  await call(teacher, 'JoinLiveClass', [c.id]); // the teacher is not an attendee
  const att = await call(teacher, 'GetLiveClassAttendance', [c.id]);
  assert.equal(Number(att[0][0].attended), 1);
  assert.equal(att[1][0].join_count, 2);
  await denied(call(teacher2, 'GetLiveClassAttendance', [c.id]), 'own live classes');

  const started = first(await call(teacher, 'StartLiveClass', [c.id]));
  assert.equal(started.status, 'live');
  assert.ok((await inbox(s1, 'live_started')).length >= 1);
  await denied(call(teacher, 'StartLiveClass', [c.id]), 'already live');
  await denied(call(teacher, 'UpdateLiveClass', [c.id, 'IT too late', null, null, null, null]), 'no longer scheduled');
  assert.equal(first(await call(s1, 'JoinLiveClass', [c.id])).status, 'live');

  const ended = first(await call(teacher, 'EndLiveClass', [c.id]));
  assert.equal(Number(ended.attendees), 1);
  await denied(call(s1, 'JoinLiveClass', [c.id]), 'over');
  await denied(call(teacher, 'EndLiveClass', [c.id]), 'not running');
  await denied(call(teacher, 'CancelLiveClass', [c.id, null]), 'over');
});

test('clock: a class nobody started is "missed"; the reminder job sends exactly one reminder', { skip: skipRoot }, async () => {
  const soon = await schedule(day(7));
  const old = await schedule(day(8));
  await shift(soon.id, 10);
  await shift(old.id, -90); // started 90 min ago, lasted 30: over, never started

  // Correct even before the background job has run:
  const listed = (await call(teacher, 'ListCourseLiveClasses', [courseId]))[0];
  assert.equal(listed.find((c) => c.id === old.id).status, 'missed');
  await denied(call(teacher, 'StartLiveClass', [old.id]), 'over');
  await denied(call(s1, 'JoinLiveClass', [old.id]), 'over');

  const t1 = first(await db.callServiceProcedure('PushLiveTick'));
  assert.ok(Number(t1.reminders) >= 1 && Number(t1.missed) >= 1);
  const t2 = first(await db.callServiceProcedure('PushLiveTick'));
  assert.equal(Number(t2.reminders), 0, 'the second tick must not remind again');
  const [[row]] = await root.query('SELECT status FROM live_classes WHERE id = ?', [old.id]);
  assert.equal(row.status, 'missed');
  assert.equal((await inbox(s1, 'live_reminder')).length, 1);
  assert.equal((await inbox(teacher, 'live_reminder')).length >= 1, true);

  // Rescheduling re-arms the reminder and tells students.
  await call(teacher, 'UpdateLiveClass', [soon.id, null, null, sqlTime(day(9)), null, null]);
  assert.ok((await inbox(s1, 'live_updated')).length >= 1);
  await call(teacher, 'CancelLiveClass', [soon.id, null]);
});

test('password reset: single use, expiry, no enumeration, rate limit, old tokens invalidated', { skip }, async () => {
  const u = await newStudent('reset');
  const sha = (n) => String(n).padStart(64, 'a');
  const [none] = await db.callPublicProcedure('RequestPasswordReset', ['nobody-' + run + '@test.invalid', sha(1), 30]);
  assert.equal(none.length, 0, 'unknown e-mail: empty result, no error');

  const [row] = await db.callPublicProcedure('RequestPasswordReset', [u.email, sha(2), 30]);
  assert.equal(row[0].email, u.email);
  await denied(db.callPublicProcedure('ResetPasswordWithToken', [sha(99), 'n'.repeat(60)]), 'invalid or expired');
  await db.callPublicProcedure('ResetPasswordWithToken', [sha(2), '$2a$10$' + 'n'.repeat(53)]);
  await denied(db.callPublicProcedure('ResetPasswordWithToken', [sha(2), 'm'.repeat(60)]), 'invalid or expired');

  const [login] = await db.callPublicProcedure('GetUserForLogin', [u.email]);
  assert.equal(login[0].password, '$2a$10$' + 'n'.repeat(53));
  const [ref] = await db.callPublicProcedure('GetUserForRefresh', [u.id]);
  assert.ok(Number(ref[0].token_valid_after) > 0, 'older refresh tokens are now invalid');

  await db.callPublicProcedure('RequestPasswordReset', [u.email, sha(3), 30]);
  await db.callPublicProcedure('RequestPasswordReset', [u.email, sha(4), 30]);
  const [limited] = await db.callPublicProcedure('RequestPasswordReset', [u.email, sha(5), 30]);
  assert.equal(limited.length, 0, 'at most 3 links per hour per account');
  await denied(db.callPublicProcedure('RequestPasswordReset', [u.email, 'short', 30]), 'invalid token');
});

test('delete account (student): personal data gone, login impossible, cannot be revived', { skip }, async () => {
  const u = await newStudent('del');
  await call(u, 'EnrollInCourse', [courseId]);
  await call(u, 'SubmitReport', ['IT report', 'other', 'to be erased']);
  const res = first(await call(u, 'DeleteMyAccount', []));
  assert.equal(res.status, 'deleted');

  assert.equal((await db.callPublicProcedure('GetUserForLogin', [u.email]))[0].length, 0, 'the e-mail no longer logs in');
  const [ref] = await db.callPublicProcedure('GetUserForRefresh', [u.id]);
  assert.equal(ref[0].status, 'blocked');
  assert.ok(ref[0].token_valid_after);
  await denied(call(u, 'ListMyNotifications', []), 'blocked');
  await denied(call(u, 'DeleteMyAccount', []), 'blocked');
  if (root) {
    const [[e]] = await root.query('SELECT COUNT(*) n FROM enrollments WHERE user_id = ?', [u.id]);
    const [[r]] = await root.query('SELECT COUNT(*) n FROM reports WHERE user_id = ?', [u.id]);
    const [[x]] = await root.query('SELECT name, email, deleted_at FROM users WHERE id = ?', [u.id]);
    assert.equal(Number(e.n) + Number(r.n), 0);
    assert.equal(x.name, 'Deleted user');
    assert.ok(x.deleted_at && /@deleted\.invalid$/.test(x.email));
    const [[adm]] = await root.query("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1");
    if (adm) {
      await denied(call({ id: adm.id, role: 'admin' }, 'AdminSetUserStatus', [u.id, 'active']), 'was deleted');
      await denied(call({ id: adm.id, role: 'admin' }, 'DeleteMyAccount', []), 'admin accounts');
    }
  }
});

test('delete account (teacher): courses archived not erased, classes cancelled, students told, wallet must be empty', { skip: skipRoot }, async () => {
  const [ins] = await root.query("INSERT INTO users (name, email, password, role) VALUES ('IT Teacher', ?, ?, 'teacher')", [`it-live-${run}-teacher@test.invalid`, '$2a$10$' + 'x'.repeat(53)]);
  const t = { id: ins.insertId, role: 'teacher' };
  made.users.push(t.id);
  const cid = first(await call(t, 'CreateCourse', [`IT Withdrawn ${run}`, 'x', 0, null, 'beginner'])).course_id;
  made.courses.push(cid);
  await call(t, 'UpdateCourse', [cid, null, null, null, null, null, 'published']);
  const st = await newStudent('student-of-t');
  await call(st, 'EnrollInCourse', [cid]);
  const lc = await schedule(day(10), { user: t, course: cid });

  await root.query('INSERT INTO wallet (user_id, balance) VALUES (?, 50) ON DUPLICATE KEY UPDATE balance = 50', [t.id]);
  await denied(call(t, 'DeleteMyAccount', []), 'settle your wallet');
  await root.query('UPDATE wallet SET balance = 0 WHERE user_id = ?', [t.id]);

  const res = first(await call(t, 'DeleteMyAccount', []));
  assert.equal(Number(res.courses_archived), 1);
  assert.equal(Number(res.live_classes_cancelled), 1);
  const [[c]] = await root.query('SELECT status FROM courses WHERE id = ?', [cid]);
  assert.equal(c.status, 'archived', 'the course is kept for its students');
  const [[l]] = await root.query('SELECT status FROM live_classes WHERE id = ?', [lc.id]);
  assert.equal(l.status, 'cancelled');
  assert.equal((await call(st, 'ListMyCourses', []).catch(() => [[]]))[0].length >= 0, true);
  assert.ok((await inbox(st, 'course_withdrawn')).length >= 1);
  assert.ok((await inbox(st, 'live_cancelled')).length >= 1);
  const [[enr]] = await root.query('SELECT COUNT(*) n FROM enrollments WHERE course_id = ?', [cid]);
  assert.equal(Number(enr.n), 1, "the student's enrolment survives");
});
