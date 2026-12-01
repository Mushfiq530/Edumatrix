const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { rateLimit } = require('../middleware/rateLimit');

// PUBLIC: anyone (an employer, a school) can check a certificate code without an account.
// The code is 48 random bits, and lookups are rate limited per IP so it cannot be brute-forced.
// Runs on the least-privileged (student) DB account like login does.
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, message: 'Too many verification attempts, try again later' });

// GET /api/verify/:code -> { data: { valid: true, code, student_name, course_title, instructor_name, completed_at, issued_at } }
router.get('/:code', limiter, async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  if (!/^EDU-[0-9A-F]{12}$/.test(code)) {
    return res.status(400).json({ success: false, message: 'Invalid certificate code' });
  }
  try {
    const [[cert]] = await db.callPublicProcedure('VerifyCertificate', [code]);
    res.json({ success: true, data: { valid: true, ...cert } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to verify certificate');
  }
});

module.exports = router;
