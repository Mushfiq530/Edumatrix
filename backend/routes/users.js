const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { validate, rule, passwordRule } = require('../middleware/validate');
const { rateLimit } = require('../middleware/rateLimit');
const { signAccess, signRefresh, publicUser } = require('../services/tokens');

// Authenticated users only (guard() in server.js). Whether the caller may see
// user :id is decided INSIDE the procedures (self or admin) - fixes the IDOR (bug #4).
// Use /api/users/me to mean "the logged-in user".

const resolveId = (req) => {
  if (req.params.id === 'me') return req.user.id;
  return /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
};

// GET /api/users/:id - profile with enrollments and purchases
router.get('/:id', async (req, res) => {
  try {
    const id = resolveId(req);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid user id' });

    const [[profile]] = await db.callProcedure(req.user, 'GetUserProfile', [id]);
    const [enrollments, purchases] = await db.callProcedure(req.user, 'GetUserDashboard', [id]);
    res.json({ success: true, data: { ...profile, enrollments, purchases } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch user');
  }
});

// GET /api/users/:id/analytics - learning stats computed by the database (no hardcoded numbers)
router.get('/:id/analytics', async (req, res) => {
  try {
    const id = resolveId(req);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid user id' });

    const [courses, purchases, [stats]] = await db.callProcedure(req.user, 'GetUserDashboard', [id]);
    res.json({
      success: true,
      data: {
        enrolledCourses: stats.total_courses,
        completedCourses: stats.completed_courses,
        avgProgress: stats.avg_progress === null ? 0 : Number(stats.avg_progress),
        booksPurchased: stats.total_books_purchased,
        totalSpent: Number(stats.total_spent),
        courses,
        purchases
      }
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch analytics');
  }
});

// ---------------------------------------------------------------------------------------------
// Account self-service. These always act on the TOKEN user (there is no :id to tamper with) and
// re-check the current password, so a stolen access token alone cannot change the password or
// delete the account. A wrong password answers 403 (not 401, which apps treat as "session over").
// ---------------------------------------------------------------------------------------------
const FIFTEEN_MIN = 15 * 60 * 1000;
const byUser = (req) => (req.user ? `u${req.user.id}` : req.ip);
const passwordByUser = rateLimit({ windowMs: FIFTEEN_MIN, max: 10, key: byUser, message: 'Too many attempts, try again in a few minutes' });
const deleteByUser = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, key: byUser, message: 'Too many attempts, try again later' });
const currentPasswordRule = rule('current_password', (v) => typeof v === 'string' && v.length > 0 && v.length <= 72, 'current_password is required');

// Resolves true when `plain` is the caller's current password.
async function confirmPassword(req, plain) {
  const [[row]] = await db.callProcedure(req.user, 'GetPasswordHashForUser');
  return !!row && (await bcrypt.compare(plain, row.password));
}

// POST /api/users/me/password - body { current_password, new_password }
// Replies with a fresh token pair for THIS device: every older refresh token stops working.
router.post('/me/password', passwordByUser,
  [currentPasswordRule, passwordRule('new_password')], validate, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!(await confirmPassword(req, current_password))) {
      return res.status(403).json({ success: false, message: 'Current password is incorrect' });
    }
    if (current_password === new_password) {
      return res.status(400).json({ success: false, message: 'Choose a password different from the current one' });
    }
    await db.callProcedure(req.user, 'ChangeMyPassword', [await bcrypt.hash(new_password, 10)]);

    const [[user]] = await db.callPublicProcedure('GetUserForRefresh', [req.user.id]);
    res.json({
      success: true,
      message: 'Password changed',
      token: signAccess(user),
      refreshToken: signRefresh(user),
      user: publicUser(user),
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to change password');
  }
});

// DELETE /api/users/me - body { password }: delete (anonymize) the caller's own account.
// POST /api/users/me/delete is the same thing for clients that cannot send a body with DELETE.
// Required by Google Play for apps that let people create an account. See DeleteMyAccount for
// exactly what is erased and what is kept.
const deleteRules = [rule('password', (v) => typeof v === 'string' && v.length > 0 && v.length <= 72, 'password is required')];
async function deleteMe(req, res) {
  try {
    if (!(await confirmPassword(req, req.body.password))) {
      return res.status(403).json({ success: false, message: 'Password is incorrect' });
    }
    const [[result]] = await db.callProcedure(req.user, 'DeleteMyAccount');
    res.json({
      success: true,
      message: 'Your account has been deleted',
      data: { courses_archived: Number(result.courses_archived), live_classes_cancelled: Number(result.live_classes_cancelled) },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to delete account');
  }
}
router.delete('/me', deleteByUser, deleteRules, validate, deleteMe);
router.post('/me/delete', deleteByUser, deleteRules, validate, deleteMe);

module.exports = router;
