const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../config/db');
const { requireRole } = require('../middleware/auth');
const { validate, text, rule, isWhole, has } = require('../middleware/validate');

// Live classes (Phase 8). Edumatrix does not host video: a class stores the join link of an
// external meeting (Google Meet / Zoom / Teams / Jitsi / Whereby). The link is secret course
// content: it is only ever returned to the course owner/admin and, through POST /:id/join, to an
// enrolled student while the join window is open. All allow/deny decisions live in the stored
// procedures (ADR-002); requireRole below is only the first gate. Times are UTC ISO-8601.
//
//   GET    /api/live-classes?range=upcoming|past   my classes (enrolled courses + the ones I teach)
//   GET    /api/live-classes/course/:courseId      schedule of one course
//   POST   /api/live-classes                       schedule (teacher/admin)
//   PUT    /api/live-classes/:id                   edit while still scheduled (teacher/admin)
//   POST   /api/live-classes/:id/cancel            { reason? } (teacher/admin)
//   POST   /api/live-classes/:id/start | /end      (teacher/admin)
//   POST   /api/live-classes/:id/join              -> { join_url }  (enrolled student, owner, admin)
//   GET    /api/live-classes/:id/attendance        (teacher/admin; owner checked in the procedure)

const manage = requireRole('teacher', 'admin');
const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// Start times MUST carry a time zone ("2026-10-12T20:00:00+06:00" or "...Z"): a bare local time
// would silently be read in the server's zone. Stored and compared in UTC.
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;
function toUtcSql(v) {
  if (typeof v !== 'string' || !ISO.test(v.trim())) return null;
  const d = new Date(v.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace('T', ' ');
}

const DEFAULT_HOSTS = ['meet.google.com', 'zoom.us', 'teams.microsoft.com', 'teams.live.com', 'meet.jit.si', 'whereby.com'];
const hosts = () => (process.env.LIVE_ALLOWED_HOSTS ? process.env.LIVE_ALLOWED_HOSTS.split(',') : DEFAULT_HOSTS).map((s) => s.trim().toLowerCase()).filter(Boolean);
function allowedUrl(v) {
  let u;
  try { u = new URL(v); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  const list = hosts();
  if (list.includes('*')) return true;
  const h = u.hostname.toLowerCase();
  return list.some((a) => h === a || h.endsWith('.' + a));
}
const URL_MSG = 'join_url must be an https link from an allowed meeting service (Google Meet, Zoom, Teams, Jitsi, Whereby)';
const urlRule = () => rule('join_url', (v) => !has(v) || (typeof v === 'string' && v.length <= 500 && allowedUrl(v)), URL_MSG);
const startRule = (optional) => rule('starts_at', (v) => (optional && !has(v)) || toUtcSql(v) !== null, 'starts_at must be an ISO date-time with a time zone, e.g. 2026-10-12T20:00:00+06:00');
const durationRule = (optional) => rule('duration_min', (v) => (optional && !has(v)) || (isWhole(v) && Number(v) >= 5 && Number(v) <= 480), 'duration_min must be between 5 and 480');

const createRules = [
  rule('course_id', isWhole, 'course_id is required'),
  text.required('title', 200, 'title is required'),
  text.optional('description', 5000, 'Invalid description'),
  startRule(false), durationRule(false), urlRule(),
];
const updateRules = [
  text.optional('title', 200, 'Invalid title'),
  text.optional('description', 5000, 'Invalid description'),
  startRule(true), durationRule(true), urlRule(),
];
const cancelRules = [text.optional('reason', 255, 'reason is too long')];

const shape = (r) => ({
  ...r,
  can_join: r.can_join === undefined ? undefined : !!Number(r.can_join),
  is_mine: r.is_mine === undefined ? undefined : !!Number(r.is_mine),
  attendees: r.attendees === undefined || r.attendees === null ? r.attendees : Number(r.attendees),
});
const bad = (res, message) => res.status(400).json({ success: false, message });
const orNull = (v) => (v === undefined || v === null ? null : v);

// GET /api/live-classes?range=upcoming|past
router.get('/', async (req, res) => {
  try {
    const range = req.query.range === undefined ? null : String(req.query.range);
    const [rows] = await db.callProcedure(req.user, 'ListMyLiveClasses', [range]);
    res.json({ success: true, data: rows.map(shape) });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch live classes');
  }
});

// GET /api/live-classes/course/:courseId
router.get('/course/:courseId', async (req, res) => {
  try {
    const courseId = toId(req.params.courseId);
    if (courseId === null) return bad(res, 'Invalid course id');
    const [rows] = await db.callProcedure(req.user, 'ListCourseLiveClasses', [courseId]);
    res.json({ success: true, data: rows.map(shape) });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch live classes');
  }
});

// POST /api/live-classes - join_url is optional: without one a private Jitsi room is created.
router.post('/', manage, createRules, validate, async (req, res) => {
  try {
    const { course_id, title, description, starts_at, duration_min, join_url } = req.body;
    const joinUrl = has(join_url) ? join_url : `https://meet.jit.si/edumatrix-${crypto.randomBytes(12).toString('hex')}`;
    const [[created]] = await db.callProcedure(req.user, 'ScheduleLiveClass',
      [Number(course_id), title, has(description) ? description : null, toUtcSql(starts_at), Number(duration_min), joinUrl]);
    res.status(201).json({
      success: true,
      message: 'Live class scheduled',
      data: { ...created, course_id: Number(course_id), title: title.trim(), duration_min: Number(duration_min), join_url: joinUrl },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to schedule live class');
  }
});

// PUT /api/live-classes/:id - omitted fields stay unchanged; description "" clears it.
router.put('/:id', manage, updateRules, validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const { title, description, starts_at, duration_min, join_url } = req.body;
    const [[updated]] = await db.callProcedure(req.user, 'UpdateLiveClass', [
      id, has(title) ? title : null, orNull(description), has(starts_at) ? toUtcSql(starts_at) : null,
      has(duration_min) ? Number(duration_min) : null, has(join_url) ? join_url : null,
    ]);
    res.json({ success: true, message: 'Live class updated', data: updated });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to update live class');
  }
});

router.post('/:id/cancel', manage, cancelRules, validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const [[r]] = await db.callProcedure(req.user, 'CancelLiveClass', [id, has(req.body.reason) ? req.body.reason : null]);
    res.json({ success: true, message: 'Live class cancelled', data: r });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to cancel live class');
  }
});

router.post('/:id/start', manage, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const [[r]] = await db.callProcedure(req.user, 'StartLiveClass', [id]);
    res.json({ success: true, message: 'Live class started', data: r });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to start live class');
  }
});

router.post('/:id/end', manage, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const [[r]] = await db.callProcedure(req.user, 'EndLiveClass', [id]);
    res.json({ success: true, message: 'Live class ended', data: { ...r, attendees: Number(r.attendees) } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to end live class');
  }
});

// POST /api/live-classes/:id/join - POST (not GET) because it records attendance.
router.post('/:id/join', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const [[r]] = await db.callProcedure(req.user, 'JoinLiveClass', [id]);
    res.json({ success: true, data: r });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to join live class');
  }
});

router.get('/:id/attendance', manage, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid live class id');
    const [[summary], attendees] = await db.callProcedure(req.user, 'GetLiveClassAttendance', [id]);
    res.json({ success: true, data: { ...summary, enrolled: Number(summary.enrolled), attended: Number(summary.attended), attendees } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch attendance');
  }
});

module.exports = router;
