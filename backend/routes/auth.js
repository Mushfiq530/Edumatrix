const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/db');
const { validate, text, rule, passwordRule } = require('../middleware/validate');
const { rateLimit } = require('../middleware/rateLimit');
const { signAccess, signRefresh, verifyRefresh, publicUser } = require('../services/tokens');
const { createMailer } = require('../services/mailer');

// Login must cost the same whether or not the email exists, or response time reveals which
// emails are registered (the messages are already identical on purpose). For an unknown email we
// run a real bcrypt.compare against a throwaway hash of the same cost. Created once, at load, so
// even the very first unknown-email request is not faster/slower than the rest.
let dummyHash;
const dummyHashFor = () => (dummyHash = dummyHash || bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10));
dummyHashFor().catch(() => { dummyHash = undefined; });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const emailRule = () => rule('email', (v) => typeof v === 'string' && v.length <= 150 && EMAIL.test(v), 'A valid email is required');
const registerRules = [
  text.required('name', 100, 'name is required'),
  emailRule(),
  passwordRule('password'),
];
const loginRules = [
  emailRule(),
  rule('password', (v) => typeof v === 'string' && v.length > 0 && v.length <= 72, 'password is required'),
];
const refreshRules = [rule('refreshToken', (v) => typeof v === 'string' && v.length > 0 && v.length <= 2000, 'refreshToken is required')];
const forgotRules = [emailRule()];
const resetRules = [
  rule('token', (v) => typeof v === 'string' && v.length >= 20 && v.length <= 200, 'A valid reset token is required'),
  passwordRule('password'),
];

// Brute-force protection (bug #6). Login counts only FAILED attempts, per IP and per
// account, so a guessing run is stopped without punishing normal use.
const FIFTEEN_MIN = 15 * 60 * 1000;
const emailKey = (req) => String((req.body && req.body.email) || '').toLowerCase();
const loginByIp = rateLimit({ windowMs: FIFTEEN_MIN, max: 20, skipSuccessful: true, message: 'Too many login attempts, try again in a few minutes' });
const loginByEmail = rateLimit({ windowMs: FIFTEEN_MIN, max: 10, skipSuccessful: true, key: emailKey, message: 'Too many login attempts, try again in a few minutes' });
const registerByIp = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'Too many registrations from this address, try again later' });
const refreshByIp = rateLimit({ windowMs: FIFTEEN_MIN, max: 60, message: 'Too many requests, try again later' });
const forgotByIp = rateLimit({ windowMs: FIFTEEN_MIN, max: 10, message: 'Too many reset requests, try again later' });
const forgotByEmail = rateLimit({ windowMs: 60 * 60 * 1000, max: 3, key: emailKey, message: 'Too many reset requests, try again later' });
const resetByIp = rateLimit({ windowMs: FIFTEEN_MIN, max: 20, message: 'Too many attempts, try again later' });

const mailer = createMailer();
const RESET_TTL_MIN = 30;
const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

// POST /api/auth/register
// Public registration ALWAYS creates a student: any `role` in the body is ignored,
// and RegisterUser hard-codes 'student' in the database as well (bug #2).
router.post('/register', registerByIp, registerRules, validate, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);
    const [[user]] = await db.callPublicProcedure('RegisterUser', [name, email, hashedPassword]);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token: signAccess(user),
      refreshToken: signRefresh(user),
      user: publicUser(user)
    });
  } catch (error) {
    if (db.isProcedureDenial(error)) {
      return res.status(400).json({ success: false, message: error.sqlMessage });
    }
    console.error('Register error:', error);
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', loginByIp, loginRules, validate, loginByEmail, async (req, res) => {
  try {
    const { email, password } = req.body;

    const [users] = await db.callPublicProcedure('GetUserForLogin', [email]);
    if (users.length === 0) {
      await bcrypt.compare(password, await dummyHashFor()); // equalise timing with the wrong-password path
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }
    // Checked AFTER the password so the response cannot be used to probe which emails are blocked.
    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: 'Account is blocked' });
    }

    // Audit trail (fills login_logs). A logging failure must never block a valid login.
    try {
      const ua = req.headers && req.headers['user-agent'];
      await db.callPublicProcedure('RecordLogin', [user.id, req.ip || null, ua ? String(ua).slice(0, 255) : null]);
    } catch (logError) {
      console.error('RecordLogin failed:', logError);
    }

    res.json({
      success: true,
      message: 'Login successful',
      token: signAccess(user),
      refreshToken: signRefresh(user),
      user: publicUser(user)
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Login failed' });
  }
});

// POST /api/auth/refresh - body { refreshToken } -> a new access token.
// Role and status are re-read from the database (see GetUserForRefresh).
router.post('/refresh', refreshByIp, refreshRules, validate, async (req, res) => {
  let payload;
  try {
    payload = verifyRefresh(req.body.refreshToken);
  } catch (err) {
    return res.status(401).json({ success: false, message: err.name === 'TokenExpiredError' ? 'Refresh token expired' : 'Invalid refresh token' });
  }
  const id = Number(payload.id);
  if (payload.type !== 'refresh' || !Number.isInteger(id) || id <= 0) {
    return res.status(401).json({ success: false, message: 'Invalid refresh token' });
  }

  try {
    const [users] = await db.callPublicProcedure('GetUserForRefresh', [id]);
    if (users.length === 0) return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    const user = users[0];
    if (user.status !== 'active') return res.status(403).json({ success: false, message: 'Account is blocked' });
    // A password change/reset or account deletion invalidates every refresh token issued before it.
    if (user.token_valid_after !== null && user.token_valid_after !== undefined && Number(payload.iat) < Number(user.token_valid_after)) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }

    res.json({ success: true, token: signAccess(user), user: publicUser(user) });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(500).json({ success: false, message: 'Token refresh failed' });
  }
});

// POST /api/auth/forgot-password - body { email }
// ALWAYS answers 200 with the same text, whether or not the e-mail has an account (no account
// enumeration), and the e-mail is sent in the background so response time does not reveal it either.
router.post('/forgot-password', forgotByIp, forgotRules, validate, forgotByEmail, async (req, res) => {
  const generic = { success: true, message: 'If that e-mail is registered, a reset link has been sent.' };
  try {
    const token = crypto.randomBytes(32).toString('base64url');
    const [rows] = await db.callPublicProcedure('RequestPasswordReset', [req.body.email, sha256(token), RESET_TTL_MIN]);
    if (rows.length > 0) {
      const base = (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/+$/, '');
      const link = `${base}/reset-password?token=${token}`;
      mailer.sendPasswordReset({ to: rows[0].email, name: rows[0].name, link, ttlMin: RESET_TTL_MIN })
        .catch((err) => console.error('Password reset e-mail failed:', err.message));
    }
    res.json(generic);
  } catch (error) {
    console.error('Forgot-password error:', error);
    res.json(generic); // do not turn an internal failure into an enumeration signal
  }
});

// POST /api/auth/reset-password - body { token, password }; the token is single-use and expires.
router.post('/reset-password', resetByIp, resetRules, validate, async (req, res) => {
  try {
    const hashed = await bcrypt.hash(req.body.password, 10);
    await db.callPublicProcedure('ResetPasswordWithToken', [sha256(req.body.token), hashed]);
    res.json({ success: true, message: 'Password updated. You can now sign in with the new password.' });
  } catch (error) {
    if (db.isProcedureDenial(error)) {
      return res.status(400).json({ success: false, message: error.sqlMessage });
    }
    console.error('Reset-password error:', error);
    res.status(500).json({ success: false, message: 'Password reset failed' });
  }
});

module.exports = router;
