const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text } = require('../middleware/validate');

const submitRules = [
  text.required('subject', 200, 'subject and description are required'),
  text.required('description', 5000, 'subject and description are required'),
  text.optional('category', 100, 'Invalid category'),
];

// Authenticated users only (guard() in server.js). The reporter is ALWAYS the
// token user - never a client-supplied user_id - and who may read whose reports
// is decided inside the procedures (self or admin). Use /user/me for "my reports".
// Admin triage (list all / change status) lives in routes/admin.js.

const resolveId = (req) => {
  if (req.params.id === 'me') return req.user.id;
  return /^\d+$/.test(req.params.id) ? Number(req.params.id) : null;
};

// POST /api/reports - file a report
router.post('/', submitRules, validate, async (req, res) => {
  try {
    const { subject, category, description } = req.body;
    const hasCategory = category !== undefined && category !== null && category !== '';

    const [[created]] = await db.callProcedure(req.user, 'SubmitReport',
      [subject, hasCategory ? category : null, description]);
    res.status(201).json({ success: true, message: 'Report submitted', id: created.report_id });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to submit report');
  }
});

// GET /api/reports/user/:id - a user's reports (:id = number or "me"; number only for self/admin)
router.get('/user/:id', async (req, res) => {
  try {
    const id = resolveId(req);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid user id' });

    const [rows] = await db.callProcedure(req.user, 'ListUserReports', [id]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch reports');
  }
});

module.exports = router;
