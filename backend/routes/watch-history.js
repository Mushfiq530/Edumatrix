const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, rule, isWhole } = require('../middleware/validate');

// Any authenticated user (guard() in server.js). RecordWatchProgress requires the
// caller to be enrolled, keeps the furthest progress per video, and recomputes
// enrollments.progress in the same transaction (bug #19).

const isPercent = (v) => (typeof v === 'number' || typeof v === 'string') && String(v).trim() !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100;

// POST /api/watch-history - body { video_id, progress } (progress = percent watched, 0-100)
router.post('/', [
  rule('video_id', isWhole, 'video_id is required'),
  rule('progress', isPercent, 'progress must be a number between 0 and 100'),
], validate, async (req, res) => {
  try {
    const [[result]] = await db.callProcedure(req.user, 'RecordWatchProgress', [Number(req.body.video_id), Number(req.body.progress)]);
    res.json({
      success: true,
      data: { course_id: result.course_id, video_id: result.video_id, course_progress: Number(result.course_progress) },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to record progress');
  }
});

module.exports = router;
