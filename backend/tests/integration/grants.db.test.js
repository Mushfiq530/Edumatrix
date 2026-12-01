// Grant-matrix integration test (Phase 6: allow/deny for EVERY stored procedure) against a REAL MySQL.
//
// Run with the other integration tests:  cd backend && npm run test:integration
// Needs backend/.env filled in and database/run_all.sql already applied. Skipped otherwise.
//
// How it works - nothing is hand-maintained:
//   1. database/roles_and_grants.sql is parsed for every `GRANT EXECUTE ON PROCEDURE edumatrix.X TO ...`
//      line, giving the set of role accounts each procedure is SUPPOSED to be callable by.
//   2. database/procedures*.sql is parsed for every CREATE PROCEDURE and its parameter count.
//   3. For each procedure x each role pool, the procedure is CALLed with user id 0 (no such user) and NULL
//      for the rest. That can never change data: every user-scoped procedure stops at fn_active_role()
//      ("User not found"), and the few that take no user id (RegisterUser, ListBooks, GetBook, ...) reject
//      or only read. MySQL checks the EXECUTE privilege BEFORE running the body, so:
//        - errno 1370 (routine access denied)  => the account has no grant
//        - anything else (success or a 45000 denial) => the account may call it
//      and that must match step 1 exactly. A procedure with no grant line must be denied to all three roles
//      (this covers the legacy procedures and CreditTeacherForSale), and Push* must be denied to all three.
//   4. Separately, the three role accounts must not be able to SELECT the sensitive tables directly
//      (errno 1142) - the procedures are the only door (ADR-002 / ADR-003).
// Never point this at a production database.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const enabled = process.env.EDUMATRIX_INTEGRATION === '1';
const skip = enabled ? false : 'set EDUMATRIX_INTEGRATION=1 (npm run test:integration) to run against MySQL';

const DB_DIR = path.join(__dirname, '..', '..', '..', 'database');
const ROLES = ['student', 'teacher', 'admin'];

// ---- parsing (pure, runs even when the DB tests are skipped) ------------------------------------
function parseProcedures(sql) {
  const procs = new Map();
  const re = /CREATE\s+PROCEDURE\s+(\w+)\s*\(([\s\S]*?)\)\s*BEGIN/gi;
  let m;
  while ((m = re.exec(sql))) {
    const params = (m[2].match(/\bIN\s+\w+/gi) || []).length;
    procs.set(m[1], params);
  }
  return procs;
}

function parseGrants(sql) {
  const grants = new Map(); // procedure -> Set of roles (student/teacher/admin/push)
  const re = /GRANT\s+EXECUTE\s+ON\s+PROCEDURE\s+edumatrix\.(\w+)\s+TO\s+([^;]+);/gi;
  let m;
  while ((m = re.exec(sql))) {
    const set = grants.get(m[1]) || new Set();
    for (const u of m[2].matchAll(/edumatrix_(student|teacher|admin|push)/g)) set.add(u[1]);
    grants.set(m[1], set);
  }
  return grants;
}

const procs = parseProcedures(['procedures.sql', 'procedures_live.sql', 'procedures_account.sql']
  .map((f) => fs.readFileSync(path.join(DB_DIR, f), 'utf8')).join('\n'));
const grants = parseGrants(fs.readFileSync(path.join(DB_DIR, 'roles_and_grants.sql'), 'utf8'));

test('parser sanity: procedures and grants were found (runs without a database)', () => {
  assert.ok(procs.size >= 40, `expected 40+ procedures, parsed ${procs.size}`);
  assert.ok(grants.size >= 35, `expected 35+ granted procedures, parsed ${grants.size}`);
  assert.equal(procs.get('EnrollInCourse'), 2);
  assert.equal(procs.get('UpdateCourse'), 8);
  assert.deepEqual([...grants.get('PurchaseBook')].sort(), ['student', 'teacher']);
});

test('every GRANT names a procedure that exists (a typo would silently grant nothing)', () => {
  const missing = [...grants.keys()].filter((name) => !procs.has(name));
  assert.deepEqual(missing, []);
});

test('no role account is granted a Push* procedure or CreditTeacherForSale (static)', () => {
  for (const name of procs.keys()) {
    if (!/^Push/.test(name) && name !== 'CreditTeacherForSale') continue;
    const g = grants.get(name) || new Set();
    for (const role of ROLES) assert.ok(!g.has(role), `${name} must not be granted to ${role}`);
  }
  assert.deepEqual([...(grants.get('PushClaim') || [])], ['push'], 'PushClaim belongs to the push account only');
});

// ---- live checks ---------------------------------------------------------------------------------
let db;

before(async () => {
  if (!enabled) return;
  db = require('../../config/db');
});

after(async () => {
  if (!enabled || !db) return;
  for (const role of ROLES) await db.poolFor(role).end().catch(() => {});
});

const DENIED = new Set([1370, 1142]);

async function tryCall(role, name, arity) {
  const marks = Array.from({ length: arity }, () => '?').join(', ');
  const args = Array.from({ length: arity }, (_, i) => (i === 0 ? 0 : null));
  try {
    await db.poolFor(role).query(`CALL ${name}(${marks})`, args);
    return { allowed: true };
  } catch (err) {
    if (DENIED.has(err.errno)) return { allowed: false, err };
    return { allowed: true, err }; // got past the privilege check and failed inside the body
  }
}

for (const [name, arity] of procs) {
  test(`grants: ${name} is callable by exactly the roles roles_and_grants.sql lists`, { skip }, async () => {
    const expected = grants.get(name) || new Set();
    const actual = new Set();
    for (const role of ROLES) {
      const r = await tryCall(role, name, arity);
      if (r.allowed) actual.add(role);
    }
    const want = ROLES.filter((r) => expected.has(r));
    const got = ROLES.filter((r) => actual.has(r));
    assert.deepEqual(got, want, `${name}: expected callable by [${want}] but callable by [${got}]`);
  });
}

const SENSITIVE_TABLES = [
  'users', 'courses', 'videos', 'enrollments', 'purchases', 'books', 'watch_history', 'wallet',
  'transactions', 'certificates', 'notifications', 'device_tokens', 'login_logs', 'reports',
  'teacher_applications', 'activity_log',
];

for (const role of ROLES) {
  test(`tables: the ${role} account cannot SELECT any sensitive table directly`, { skip }, async () => {
    for (const table of SENSITIVE_TABLES) {
      await assert.rejects(
        db.poolFor(role).query(`SELECT 1 FROM ${table} LIMIT 1`),
        (err) => {
          assert.equal(err.errno, 1142, `${role} should be denied SELECT on ${table}, got ${err.errno}: ${err.message}`);
          return true;
        },
      );
    }
  });

  test(`tables: the ${role} account cannot INSERT / UPDATE / DELETE on users`, { skip }, async () => {
    const pool = db.poolFor(role);
    for (const sql of [
      "INSERT INTO users (name, email, password, role) VALUES ('Nope Nope', 'nope@test.invalid', 'x', 'admin')",
      "UPDATE users SET role = 'admin' WHERE id = 0",
      'DELETE FROM users WHERE id = 0',
    ]) {
      await assert.rejects(pool.query(sql), (err) => {
        assert.equal(err.errno, 1142, `expected 1142 for: ${sql} (got ${err.errno})`);
        return true;
      });
    }
  });
}
