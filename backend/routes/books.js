const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { validate, rule, isWhole } = require('../middleware/validate');

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);
const SORTS = ['price-low', 'price-high', 'newest', 'popular'];

// GET /api/books?search=&category_id=&sort=  - public catalog
// (the old `category` param is still accepted as an alias; 'all' = no filter)
router.get('/', async (req, res) => {
  try {
    const { search, sort } = req.query;
    const rawCategory = req.query.category_id !== undefined ? req.query.category_id : req.query.category;
    const category = rawCategory === undefined || rawCategory === 'all' || rawCategory === '' ? null : toId(rawCategory);
    if (rawCategory !== undefined && rawCategory !== 'all' && rawCategory !== '' && category === null) {
      return res.status(400).json({ success: false, message: 'Invalid category_id' });
    }
    if ((search !== undefined && typeof search !== 'string') || (sort !== undefined && !SORTS.includes(sort))) {
      return res.status(400).json({ success: false, message: 'Invalid search or sort' });
    }

    const [rows] = await db.callPublicProcedure('ListBooks', [category, search ? search.slice(0, 100) : null, sort || null]);
    res.json({ success: true, data: rows });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch books');
  }
});

// GET /api/books/:id
router.get('/:id', async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (id === null) return res.status(400).json({ success: false, message: 'Invalid book id' });

    const [rows] = await db.callPublicProcedure('GetBook', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Book not found' });
    }
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch book');
  }
});

// POST /api/books/purchase - body { book_id }
// The buyer is ALWAYS the token user (a body user_id is ignored - it used to be trusted).
// PurchaseBook locks the book row FOR UPDATE and inserts in one transaction, so two
// buyers of the last copy can no longer both succeed (bug #11).
// NOTE: no real payment yet (bKash/Nagad are Phase 5) - test/sandbox flow only.
router.post('/purchase', [rule('book_id', isWhole, 'book_id is required')], validate, async (req, res) => {
  try {
    const [[purchase]] = await db.callProcedure(req.user, 'PurchaseBook', [Number(req.body.book_id)]);
    res.status(201).json({
      success: true,
      message: 'Book purchased successfully!',
      purchaseId: purchase.purchase_id,
      amount: Number(purchase.amount)
    });
  } catch (error) {
    db.sendDbError(res, error, 'Purchase failed');
  }
});

module.exports = router;
