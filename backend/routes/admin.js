const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text, rule, whole, money, has, isMoney } = require('../middleware/validate');

const statusRules = [rule('status', (v) => typeof v === 'string', 'status is required (active or blocked)')];
const reportRules = [
  rule('status', (v) => typeof v === 'string', 'status is required'),
  text.optional('admin_notes', 5000, 'Invalid admin_notes'),
];
const bookRules = [
  text.required('title', 250, 'title and author are required'),
  text.required('author', 150, 'title and author are required'),
  text.optional('isbn', 20, 'Invalid isbn'),
  rule('price', (v) => has(v) && isMoney(v), 'price is required and must be between 0 and 99999999.99'),
  whole('category_id', 'Invalid category_id'),
  whole('stock', 'stock must be a whole number'),
];

// Admin only (guard({ roles: ['admin'] }) in server.js). Every handler is a thin
// caller: each procedure re-checks that the caller is an active admin (ADR-002),
// so no raw SQL and no authorization `if` lives here.

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);
// Optional query filter: absent -> null; anything but a single string -> invalid (undefined)
const filter = (v) => (!has(v) ? null : typeof v === 'string' ? v : undefined);
const bad = (res, message) => res.status(400).json({ success: false, message });

// GET /api/admin/dashboard - overview stats, computed by the database
router.get('/dashboard', async (req, res) => {
  try {
    const [[s]] = await db.callProcedure(req.user, 'AdminDashboardStats');
    res.json({
      success: true,
      data: {
        totalUsers: s.total_users,
        totalCourses: s.total_courses,
        totalBooks: s.total_books,
        totalRevenue: Number(s.total_revenue),
        activeToday: s.active_today,
      },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch dashboard');
  }
});

// GET /api/admin/users?role=&status= - all users (never includes passwords)
router.get('/users', async (req, res) => {
  try {
    const role = filter(req.query.role);
    const status = filter(req.query.status);
    if (role === undefined || status === undefined) return bad(res, 'Invalid filter');

    const [rows] = await db.callProcedure(req.user, 'AdminListUsers', [role, status]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch users');
  }
});

// PUT /api/admin/users/:id/status - body { status: 'active' | 'blocked' } (explicit, not a toggle)
router.put('/users/:id/status', statusRules, validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid user id');
    const { status } = req.body;

    const [[result]] = await db.callProcedure(req.user, 'AdminSetUserStatus', [id, status]);
    res.json({ success: true, message: `User ${result.status}`, data: { id, status: result.status } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to update user');
  }
});

// DELETE /api/admin/users/:id - permanent; not yourself, not another admin (see AdminDeleteUser)
router.delete('/users/:id', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid user id');

    await db.callProcedure(req.user, 'AdminDeleteUser', [id]);
    res.json({ success: true, message: 'User deleted' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to delete user');
  }
});

// GET /api/admin/logs - latest 100 logins
router.get('/logs', async (req, res) => {
  try {
    const [rows] = await db.callProcedure(req.user, 'AdminListLoginLogs');
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch logs');
  }
});

// GET /api/admin/reports?status= - all reports, newest first
router.get('/reports', async (req, res) => {
  try {
    const status = filter(req.query.status);
    if (status === undefined) return bad(res, 'Invalid filter');

    const [rows] = await db.callProcedure(req.user, 'AdminListReports', [status]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch reports');
  }
});

// PUT /api/admin/reports/:id - body { status: pending|in_review|resolved, admin_notes? }
router.put('/reports/:id', reportRules, validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return bad(res, 'Invalid report id');
    const { status, admin_notes } = req.body;

    await db.callProcedure(req.user, 'AdminSetReportStatus', [id, status, has(admin_notes) ? admin_notes : null]);
    res.json({ success: true, message: 'Report updated' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to update report');
  }
});

// POST /api/admin/books - add a book to the library
router.post('/books', bookRules, validate, async (req, res) => {
  try {
    const { title, author, isbn, category_id, price, stock } = req.body;
    const num = Number(price);
    const cat = has(category_id) ? toId(category_id) : null;
    const qty = has(stock) ? toId(stock) : null;

    const [[created]] = await db.callProcedure(req.user, 'AdminAddBook',
      [title, author, has(isbn) ? isbn : null, cat, num, qty]);
    res.status(201).json({ success: true, message: 'Book added', id: created.book_id });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to add book');
  }
});

module.exports = router;
