const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text, rule, isWhole, has } = require('../middleware/validate');

// Any signed-in user (guard() in server.js). Every procedure works on the caller's own rows -
// the user id always comes from the verified token, never from the request.
// Rows are created inside the procedures that cause the event (AddVideo,
// ReviewTeacherApplication, AdminSetReportStatus), not by any route here.

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// GET /api/notifications -> { data: { unread, items: [{id,type,title,body,is_read,created_at}] } } (latest 50)
router.get('/', async (req, res) => {
  try {
    const [items, [counts]] = await db.callProcedure(req.user, 'ListMyNotifications');
    res.json({
      success: true,
      data: { unread: Number(counts.unread), items: items.map((n) => ({ ...n, is_read: !!n.is_read })) },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch notifications');
  }
});

// PUT /api/notifications/read - body { id? }: one notification, or all of the caller's when omitted
router.put('/read', [rule('id', (v) => !has(v) || isWhole(v), 'id must be a whole number')], validate, async (req, res) => {
  try {
    const id = has(req.body.id) ? toId(req.body.id) : null;
    await db.callProcedure(req.user, 'MarkNotificationsRead', [id]);
    res.json({ success: true, message: 'Marked as read' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to update notifications');
  }
});

// POST /api/notifications/devices - body { token, platform? }: register this phone's FCM token
router.post('/devices', [
  text.required('token', 255, 'token is required'),
  text.optional('platform', 20, 'platform must be short text'),
], validate, async (req, res) => {
  try {
    const { token, platform } = req.body;
    await db.callProcedure(req.user, 'RegisterDeviceToken', [token, has(platform) ? platform : null]);
    res.status(201).json({ success: true, message: 'Device registered' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to register device');
  }
});

// DELETE /api/notifications/devices/:token - call on logout (token is URL-encoded by the app)
router.delete('/devices/:token', async (req, res) => {
  try {
    const token = String(req.params.token || '');
    if (!token || token.length > 255) return res.status(400).json({ success: false, message: 'Invalid device token' });
    await db.callProcedure(req.user, 'UnregisterDeviceToken', [token]);
    res.json({ success: true, message: 'Device removed' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to remove device');
  }
});

module.exports = router;
