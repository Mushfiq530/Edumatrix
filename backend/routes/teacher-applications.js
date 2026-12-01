const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text, rule, isWhole } = require('../middleware/validate');

// Students and admins only (guard({ roles: ['student', 'admin'] }) in server.js);
// the procedures re-check the role (ADR-002). Becoming a teacher is now an
// admin-approved step instead of a role picked at registration (bug #17).

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// POST /api/teacher-applications - a student applies; a rejected applicant may re-apply
router.post('/', [
  text.required('qualification', 5000, 'qualification and expertise_area are required'),
  text.required('expertise_area', 200, 'qualification and expertise_area are required'),
], validate, async (req, res) => {
  try {
    const { qualification, expertise_area } = req.body;
    const [[app]] = await db.callProcedure(req.user, 'SubmitTeacherApplication', [qualification, expertise_area]);
    res.status(201).json({ success: true, message: 'Application submitted', data: { id: app.application_id, status: app.status } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to submit application');
  }
});

// GET /api/teacher-applications?status= - admin: all applications; student: only their own
router.get('/', async (req, res) => {
  try {
    const status = req.query.status;
    if (status !== undefined && typeof status !== 'string') {
      return res.status(400).json({ success: false, message: 'Invalid status filter' });
    }
    const [rows] = await db.callProcedure(req.user, 'ListTeacherApplications', [status || null]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch applications');
  }
});

// PUT /api/teacher-applications/:id - admin decides; body { decision: 'approved' | 'rejected' }.
// Approval promotes the applicant to teacher inside the procedure. The applicant's
// current access token still says "student" until it expires or is refreshed.
router.put('/:id', [rule('decision', (v) => typeof v === 'string', 'decision is required (approved or rejected)')], validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid application id' });

    const [[result]] = await db.callProcedure(req.user, 'ReviewTeacherApplication', [id, req.body.decision]);
    res.json({ success: true, message: `Application ${result.status}`, data: { id: result.application_id, user_id: result.user_id, status: result.status } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to review application');
  }
});

module.exports = router;
