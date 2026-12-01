// One MySQL pool per application role (ADR-003). The pool is chosen from the
// verified JWT role (req.user.role) - never from anything else the client sends.
// Each MySQL account can only EXECUTE the procedures its role needs
// (see database/roles_and_grants.sql).
const mysql = require('mysql2/promise');

const ROLES = ['student', 'teacher', 'admin'];

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see .env.example)`);
  return v;
}

function makePool(role) {
  const R = role.toUpperCase();
  return mysql.createPool({
    host: required('DB_HOST'),
    database: required('DB_NAME'),
    user: required(`DB_${R}_USER`),
    password: required(`DB_${R}_PASSWORD`),
    waitForConnections: true,
    connectionLimit: 10,
  });
}

const pools = Object.fromEntries(ROLES.map((r) => [r, makePool(r)]));

function poolFor(role) {
  const pool = pools[role];
  if (!pool) throw new Error(`No database pool for role "${role}"`);
  return pool;
}

// CALL a stored procedure as the given user. `name` is interpolated (identifiers
// cannot be bound), so it is restricted to letters/underscores; arguments are bound.
// Returns the procedure's result sets (array of row arrays).
async function callProcedure(user, name, args = []) {
  if (!/^[A-Za-z_]+$/.test(name)) throw new Error('Invalid procedure name');
  const marks = ['?', ...args.map(() => '?')].join(', ');
  const [result] = await poolFor(user.role).query(`CALL ${name}(${marks})`, [user.id, ...args]);
  return Array.isArray(result) && Array.isArray(result[0]) ? result.filter(Array.isArray) : [result];
}

// CALL a pre-auth procedure (register/login): there is no caller yet, so no user id
// is passed, and it runs on the least-privileged (student) account.
async function callPublicProcedure(name, args = []) {
  if (!/^[A-Za-z_]+$/.test(name)) throw new Error('Invalid procedure name');
  const marks = args.map(() => '?').join(', ');
  const [result] = await pools.student.query(`CALL ${name}(${marks})`, args);
  return Array.isArray(result) && Array.isArray(result[0]) ? result.filter(Array.isArray) : [result];
}

// The push dispatcher is a background job, not a user (ADR-008): it has its own least-privilege
// account (edumatrix_push - EXECUTE on three Push* procedures only). The pool is created lazily
// so a deployment that never enables push does not need DB_PUSH_* set.
let servicePool = null;
function servicePoolFor() {
  if (!servicePool) {
    servicePool = mysql.createPool({
      host: required('DB_HOST'),
      database: required('DB_NAME'),
      user: required('DB_PUSH_USER'),
      password: required('DB_PUSH_PASSWORD'),
      waitForConnections: true,
      connectionLimit: 2,
    });
  }
  return servicePool;
}

// CALL a system procedure (no caller id is passed). Only Push* names are accepted, so this can
// never be used to reach a user-facing procedure. Returns the result sets like callProcedure.
async function callServiceProcedure(name, args = []) {
  if (!/^Push[A-Za-z]+$/.test(name)) throw new Error('Invalid service procedure name');
  const marks = args.map(() => '?').join(', ');
  const [result] = await servicePoolFor().query(`CALL ${name}(${marks})`, args);
  return Array.isArray(result) && Array.isArray(result[0]) ? result.filter(Array.isArray) : [result];
}

// Procedures reject with SQLSTATE 45000 and a safe, human-readable message.
const isProcedureDenial = (err) => err && err.sqlState === '45000';

// Maps a procedure denial to an HTTP status from its (safe, fixed) message.
function denialStatus(err) {
  const m = String(err.sqlMessage || err.message || '').toLowerCase();
  if (m.startsWith('payment required')) return 402;
  if (m.includes('not found')) return 404;
  if (m.includes('already')) return 409;
  if (m.startsWith('only ') || m.includes('you can only') || m.includes('blocked') || m.includes('cannot')) return 403;
  return 400;
}

// One place that turns a database error into a JSON response.
//  - procedure denial (SQLSTATE 45000)  -> 400/403/404/409 with the procedure's message
//  - CHECK / FK / out-of-range / too-long   -> 400 generic (bad input)
//  - access denied (1370 / 1142)        -> 403 generic (role account lacks the grant)
//  - anything else                      -> logged, generic 500 (no internals leaked)
function sendDbError(res, err, fallbackMessage) {
  if (isProcedureDenial(err)) {
    return res.status(denialStatus(err)).json({ success: false, message: err.sqlMessage });
  }
  // CHECK / FK failure, or a value MySQL cannot store (1264 out of range, 1406 too long, 1366 / 1292 wrong value):
  // all bad client input, not a server fault. Validators catch most of these first; this is the backstop.
  if (err && [3819, 1452, 1264, 1406, 1366, 1292].includes(err.errno)) {
    return res.status(400).json({ success: false, message: 'Invalid input' });
  }
  // The role's MySQL account has no EXECUTE / SELECT on the object (ADR-003 doing its job,
  // e.g. an admin token calling a student-only procedure). That is a refusal, not a crash.
  if (err && (err.errno === 1370 || err.errno === 1142)) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  console.error(fallbackMessage + ':', err);
  return res.status(500).json({ success: false, message: fallbackMessage });
}

// Close every pool (graceful shutdown, test teardown). Safe to call twice.
async function closeAll() {
  const all = [...Object.values(pools), servicePool].filter(Boolean);
  servicePool = null;
  await Promise.allSettled(all.map((p) => p.end()));
}

module.exports = {
  closeAll,
  sendDbError,
  denialStatus,
  poolFor,
  callProcedure,
  callPublicProcedure,
  callServiceProcedure,
  isProcedureDenial,
};
