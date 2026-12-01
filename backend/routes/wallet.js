const express = require('express');
const router = express.Router();
const db = require('../config/db');

// GET /api/wallet - the caller's own earnings (teacher/admin; guard() in server.js).
// The wallet is found by the token's user id inside GetMyWallet - there is no :id to tamper with.
// Crediting happens only in the payment-confirmation path (CreditTeacherForSale), never here.
router.get('/', async (req, res) => {
  try {
    const [[totals], transactions] = await db.callProcedure(req.user, 'GetMyWallet');
    res.json({
      success: true,
      data: {
        balance: Number(totals.balance),
        total_earned: Number(totals.total_earned),
        total_withdrawn: Number(totals.total_withdrawn),
        transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      },
    });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch wallet');
  }
});

module.exports = router;
