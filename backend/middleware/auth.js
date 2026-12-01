// Authentication middleware (ADR-004). Verifies WHO is calling; what they may
// do is decided in MySQL (ADR-002 / ADR-003). Fixes bugs #1 and #5.
const jwt = require('jsonwebtoken');

// Fail loudly at startup - no insecure fallback (bug #5).
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Refusing to start without it (see .env.example).');
}

const ROLES = ['student', 'teacher', 'admin'];

const deny = (res, status, message) => res.status(status).json({ success: false, message });

// Requires "Authorization: Bearer <access token>". On success sets
// req.user = { id, role }, taken ONLY from the signed token payload.
function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return deny(res, 401, 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    return deny(res, 401, err.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token');
  }

  // A refresh token (signed with its own secret in practice) must never work as an access token.
  if (payload.type === 'refresh') return deny(res, 401, 'Invalid token');

  const id = Number(payload.id);
  if (!Number.isInteger(id) || id <= 0 || !ROLES.includes(payload.role)) {
    return deny(res, 401, 'Invalid token');
  }

  req.user = { id, role: payload.role };
  next();
}

// Coarse route guard. Use AFTER verifyToken. The database re-checks
// authorization inside every procedure, so this is a first gate, not the only one.
function requireRole(...allowed) {
  if (allowed.length === 0 || !allowed.every((r) => ROLES.includes(r))) {
    throw new Error(`requireRole: expected one or more of ${ROLES.join('/')}, got [${allowed}]`);
  }
  return (req, res, next) => {
    if (!req.user) return deny(res, 401, 'Authentication required');
    if (!allowed.includes(req.user.role)) return deny(res, 403, 'Forbidden');
    next();
  };
}

// Mount-level guard, so the access policy for a whole route file is visible in
// one place (server.js) instead of being remembered per handler (bug #1).
//   publicRead  - GET/HEAD need no token (a token, if sent, is still verified)
//   roles       - allowed roles for every method that requires a token
//   writeRoles  - allowed roles for non-GET/HEAD methods only
// Anything not explicitly public requires a valid token.
function guard({ publicRead = false, roles = null, writeRoles = null } = {}) {
  const roleCheck = roles ? requireRole(...roles) : null;
  const writeCheck = writeRoles ? requireRole(...writeRoles) : null;
  return (req, res, next) => {
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    if (publicRead && isRead) {
      // Anonymous is fine; but if a token IS sent it must be valid (lets the app
      // notice an expired token and refresh), and then req.user is available.
      return req.headers.authorization ? verifyToken(req, res, next) : next();
    }
    verifyToken(req, res, () => {
      const steps = [roleCheck, isRead ? null : writeCheck].filter(Boolean);
      const run = (i) => (i === steps.length ? next() : steps[i](req, res, () => run(i + 1)));
      run(0);
    });
  };
}

module.exports = { verifyToken, requireRole, guard };
