const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text, rule, isWhole, has } = require('../middleware/validate');

const addRules = [
  rule('course_id', isWhole, 'course_id, title, and video_url are required'),
  text.required('title', 250, 'course_id, title, and video_url are required'),
  text.required('video_url', 500, 'course_id, title, and video_url are required'),
  rule('duration_min', (v) => !has(v) || isWhole(v), 'duration_min must be a whole number of minutes'),
];

// Lessons are written only through stored procedures (ADR-002): AddVideo and
// DeleteVideo check role + course ownership themselves. Access rules per method
// live in server.js (guard()). Reading lessons reuses GetCourse, which returns
// video_url only to the owner, admins and enrolled users - the old raw
// `SELECT * FROM videos` leaked every paid lesson link to any caller.

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// GET /api/videos/course/:courseId - the course's lessons (video_url null unless allowed to watch)
router.get('/course/:courseId', async (req, res) => {
  try {
    const courseId = toId(req.params.courseId);
    if (courseId === null) return res.status(400).json({ success: false, message: 'Invalid course id' });

    const [, videos] = await db.callProcedure(req.user, 'GetCourse', [courseId]);
    res.json({ success: true, data: videos });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch videos');
  }
});

// POST /api/videos - add a lesson to one of the caller's own courses (admin: any course)
router.post('/', addRules, validate, async (req, res) => {
  try {
    const { course_id, title, video_url, duration_min } = req.body;
    const courseId = toId(course_id);
    const duration = has(duration_min) ? toId(duration_min) : null;

    const [[created]] = await db.callProcedure(req.user, 'AddVideo', [courseId, title, video_url, duration]);
    res.status(201).json({
      success: true,
      message: 'Video added',
      data: {
        id: created.video_id,
        course_id: courseId,
        title: title.trim(),
        video_url,
        duration_min: created.duration_min,
        lesson_order: created.lesson_order,
      },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to add video');
  }
});

// DELETE /api/videos/:id - remove a lesson (owner of its course, or admin)
router.delete('/:id', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid video id' });

    await db.callProcedure(req.user, 'DeleteVideo', [id]);
    res.json({ success: true, message: 'Video removed' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to delete video');
  }
});

module.exports = router;
