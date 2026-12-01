// Access / refresh token signing, shared by routes/auth.js and routes/users.js (change password).
// No insecure fallbacks (bug #5): refuse to load without both secrets.
const jwt = require('jsonwebtoken');

const ACCESS_SECRET = process.env.JWT_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
if (!ACCESS_SECRET || !REFRESH_SECRET) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must both be set (see .env.example).');
}
if (ACCESS_SECRET === REFRESH_SECRET) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different values.');
}

// Short-lived access token + long-lived refresh token (bug #6). The refresh token is signed with
// its own secret and carries only the user id: role and blocked status are re-read from the
// database on every refresh, so blocking a user or promoting a teacher takes effect within one
// access-token lifetime. users.token_valid_after (set on password change/reset and on account
// deletion) additionally kills every refresh token issued before it.
const ACCESS_TTL = '1h';
const REFRESH_TTL = '30d';

const signAccess = (u) => jwt.sign({ id: u.id, email: u.email, role: u.role }, ACCESS_SECRET, { algorithm: 'HS256', expiresIn: ACCESS_TTL });
const signRefresh = (u) => jwt.sign({ id: u.id, type: 'refresh' }, REFRESH_SECRET, { algorithm: 'HS256', expiresIn: REFRESH_TTL });
const verifyRefresh = (token) => jwt.verify(token, REFRESH_SECRET, { algorithms: ['HS256'] });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

module.exports = { signAccess, signRefresh, verifyRefresh, publicUser };
