const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, text, whole, money } = require('../middleware/validate');

const courseFields = [
  text.optional('description', 5000, 'Invalid description'),
  money('price', 'price must be a number, 0 or more'),
  whole('category_id', 'Invalid category_id'),
  text.optional('difficulty', 20, 'Invalid difficulty'),
];
const createRules = [text.required('title', 200, 'Title is required'), ...courseFields];
const updateRules = [text.optional('title', 200, 'Invalid title'), text.optional('status', 20, 'Invalid status'), ...courseFields];

// Every read/write goes through a stored procedure (ADR-002). The instructor is
// ALWAYS the authenticated user - never taken from the request (bugs #3, #15).
// Access rules per method live in server.js (guard()).

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);
const opt = (v) => (v === undefined || v === '' ? null : v);

// GET /api/courses            - public catalog (published only)
//     ?category_id=&search=   - optional filters
//     ?mine=true              - the caller's own courses (teacher/admin, needs a token)
router.get('/', async (req, res) => {
  try {
    if (req.query.mine === 'true') {
      if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });
      const [rows] = await db.callProcedure(req.user, 'ListMyCourses');
      return res.json({ success: true, data: rows });
    }
    const category = req.query.category_id === undefined ? null : toId(req.query.category_id);
    if (req.query.category_id !== undefined && category === null) {
      return res.status(400).json({ success: false, message: 'Invalid category_id' });
    }
    const search = opt(req.query.search);
    const [rows] = await db.callPublicProcedure('ListPublishedCourses', [category, search && String(search).slice(0, 100)]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch courses');
  }
});

// GET /api/courses/categories - id + name pairs for category pickers (public).
// Must be registered before '/:id' or "categories" would be parsed as a course id.
router.get('/categories', async (req, res) => {
  try {
    const [rows] = await db.callPublicProcedure('ListCategories');
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch categories');
  }
});

// GET /api/courses/:id - one course with its lessons (video_url only for owner/admin/enrolled)
router.get('/:id', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid course id' });

    const sets = req.user
      ? await db.callProcedure(req.user, 'GetCourse', [id])
      : await db.callPublicProcedure('GetCourse', [null, id]);
    const [[course], videos] = sets;
    res.json({ success: true, data: { ...course, videos } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch course');
  }
});

// POST /api/courses - create a draft course (teacher/admin)
router.post('/', createRules, validate, async (req, res) => {
  try {
    const { title, description, price, category_id, difficulty } = req.body;
    const [[created]] = await db.callProcedure(req.user, 'CreateCourse',
      [title, description || '', price || 0, opt(category_id), opt(difficulty)]);
    res.status(201).json({
      success: true,
      message: 'Course created',
      data: { id: created.course_id, title, description, instructor_id: req.user.id, price: price || 0, difficulty: difficulty || 'beginner', status: 'draft' }
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to create course');
  }
});

// PUT /api/courses/:id - update (owner or admin; omitted fields stay unchanged)
router.put('/:id', updateRules, validate, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid course id' });
    const { title, description, price, category_id, difficulty, status } = req.body;

    await db.callProcedure(req.user, 'UpdateCourse',
      [id, opt(title), opt(description), opt(price), opt(category_id), opt(difficulty), opt(status)]);
    res.json({ success: true, message: 'Course updated' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to update course');
  }
});

// DELETE /api/courses/:id - delete (owner or admin); lessons cascade
router.delete('/:id', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid course id' });

    await db.callProcedure(req.user, 'DeleteCourse', [id]);
    res.json({ success: true, message: 'Course deleted' });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to delete course');
  }
});

module.exports = router;
