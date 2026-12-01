const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, rule, isWhole } = require('../middleware/validate');

// Any authenticated user (guard() in server.js). The enrolling user is ALWAYS the
// token user; EnrollInCourse decides everything else (course exists, is published,
// not already enrolled) - fixes bug #12, the missing enrollment endpoint.
// "My enrollments" is served by GET /api/users/me.
// Paid courses answer 402 until real payments exist (Phase 5) - nobody enrolls for free.

// POST /api/enrollments - body { course_id }
router.post('/', [rule('course_id', isWhole, 'course_id is required')], validate, async (req, res) => {
  try {
    const [[enrollment]] = await db.callProcedure(req.user, 'EnrollInCourse', [Number(req.body.course_id)]);
    res.status(201).json({
      success: true,
      message: 'Enrolled successfully',
      data: { id: enrollment.enrollment_id, course_id: enrollment.course_id, progress: enrollment.progress },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to enroll');
  }
});

module.exports = router;
