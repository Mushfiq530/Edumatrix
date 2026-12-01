const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../config/db');
const { makeCertificatePdf } = require('../services/pdf');

// Signed-in users (guard() in server.js). The certificate is looked up by the TOKEN user +
// course id inside GetMyCertificate: it is issued once, only for a completed enrollment.
// (Public verification lives in routes/verify.js.)

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// EDU- + 12 hex (48 random bits from the OS CSPRNG). Generated here, not in SQL, because
// MariaDB 10.4 has no RANDOM_BYTES; GetMyCertificate validates the format and only uses the
// code the first time a certificate is issued.
const newCode = () => `EDU-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

async function load(req, res) {
  const courseId = toId(req.params.courseId);
  if (courseId === null) { res.status(400).json({ success: false, message: 'Invalid course id' }); return null; }
  // An empty result means the fresh code collided with ANOTHER certificate's code (about
  // 1 in 2^48); try again with a new one rather than leave the request hanging.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [[cert]] = await db.callProcedure(req.user, 'GetMyCertificate', [courseId, newCode()]);
    if (cert) return cert;
  }
  throw new Error('Could not issue a certificate code');
}

// GET /api/certificates/:courseId -> { data: { code, student_name, course_title, instructor_name, completed_at, issued_at, verify_path } }
router.get('/:courseId', async (req, res) => {
  try {
    const cert = await load(req, res);
    if (!cert) return;
    res.json({ success: true, data: { ...cert, verify_path: `/api/verify/${cert.code}` } });
  } catch (error) {
    db.sendDbError(res, error, 'Failed to fetch certificate');
  }
});

// GET /api/certificates/:courseId/pdf -> application/pdf attachment
router.get('/:courseId/pdf', async (req, res) => {
  try {
    const cert = await load(req, res);
    if (!cert) return;
    const pdf = makeCertificatePdf(cert);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="edumatrix-certificate-${cert.code}.pdf"`);
    res.setHeader('Content-Length', String(pdf.length));
    res.end(pdf);
  } catch (error) {
    db.sendDbError(res, error, 'Failed to build certificate');
  }
});

module.exports = router;
