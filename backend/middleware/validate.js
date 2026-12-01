// Server-side input validation (bug #20). Chains are built with express-validator;
// `validate` turns the first failure into the API's standard 400 body. Rules only
// check shape/type/length - what a value MEANS (roles, status values, ownership)
// is still decided in MySQL (ADR-002), and DB CHECK constraints remain the backstop.
const { body, validationResult } = require('express-validator');

const has = (v) => v !== undefined && v !== null && v !== '';
const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
// Ranges match the columns (INT ids/counts, DECIMAL(10,2) prices): a value that passes here but not
// MySQL used to surface as a 500 (error 1264 "out of range") instead of a clean 400.
const MAX_INT = 2147483647;
const MAX_MONEY = 99999999.99;
const isWhole = (v) => (typeof v === 'number' || typeof v === 'string') && /^\d+$/.test(String(v)) && Number(v) <= MAX_INT;
const isMoney = (v) => (typeof v === 'number' || typeof v === 'string') && has(v) && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= MAX_MONEY;

// Rules built on custom() so arrays/objects (which mysql2's query() would expand
// into SQL) are rejected by type instead of being coerced to strings.
const rule = (name, ok, message) => body(name).custom(ok).withMessage(message);
const required = (name, max, message) => rule(name, (v) => isText(v, max), message);
const optional = (name, ok, message) => rule(name, (v) => !has(v) || ok(v), message);

const text = { required, optional: (name, max, message) => optional(name, (v) => isText(v, max), message) };
const whole = (name, message) => optional(name, isWhole, message);
const money = (name, message) => optional(name, isMoney, message);

// bcrypt only uses the first 72 BYTES of a password. Counting characters is not enough: Bangla
// letters are 3 bytes in UTF-8, so a 40-letter passphrase (120 bytes) would be silently cut to 24 letters.
const MAX_PASSWORD_BYTES = 72;
const passwordRule = (name) => rule(name,
  (v) => typeof v === 'string' && v.length >= 8 && Buffer.byteLength(v, 'utf8') <= MAX_PASSWORD_BYTES,
  'password must be at least 8 characters and at most 72 bytes (a Bangla letter is 3 bytes)');

function validate(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  const [first] = errors.array({ onlyFirstError: true });
  return res.status(400).json({ success: false, message: first.msg });
}

module.exports = { validate, has, isText, isWhole, isMoney, rule, text, whole, money, body, passwordRule, MAX_PASSWORD_BYTES };
