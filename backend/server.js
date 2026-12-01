const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Behind a reverse proxy set TRUST_PROXY (e.g. 1) so req.ip - and the login rate limit - see the real client.
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);

// ===== Production sanity checks: fail at startup, not at the first attack =====
if (process.env.NODE_ENV === 'production') {
  for (const n of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    if (String(process.env[n] || '').length < 32) throw new Error(`${n} must be at least 32 characters in production (try: openssl rand -hex 32)`);
  }
  if (!/^https:\/\//.test(process.env.PUBLIC_URL || '')) {
    throw new Error('PUBLIC_URL must be your https:// address in production (it is used in password-reset links).');
  }
}

// ===== Security headers, CORS, body limits, global rate limit =====
// CSP is left to the public pages (routes/pages.js sets its own); the React app is served as-is.
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// The Android app sends no Origin header, so it never needs CORS. Browsers: list your web origin(s) in
// CORS_ORIGINS. Unset in production = no cross-origin browser access; unset in development = open.
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use('/api', cors(corsOrigins.length ? { origin: corsOrigins } : process.env.NODE_ENV === 'production' ? { origin: false } : {}));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
const { rateLimit } = require('./middleware/rateLimit');
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: Number(process.env.API_RATE_LIMIT) || 300, message: 'Too many requests, slow down' }));

// Serve the React web app (built from ../web with `npm run build` -> web/dist).
// Override the location with WEB_DIST if you deploy the build elsewhere.
const fs = require('fs');
const WEB_DIST = process.env.WEB_DIST || path.join(__dirname, '..', 'web', 'dist');
const WEB_INDEX = path.join(WEB_DIST, 'index.html');
app.use(express.static(WEB_DIST));

// ===== Routes =====
const authRoutes = require('./routes/auth');
const courseRoutes = require('./routes/courses');
const bookRoutes = require('./routes/books');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const reportRoutes = require('./routes/reports');
const videoRoutes = require('./routes/videos');
const enrollmentRoutes = require('./routes/enrollments');
const applicationRoutes = require('./routes/teacher-applications');
const watchRoutes = require('./routes/watch-history');
const walletRoutes = require('./routes/wallet');
const notificationRoutes = require('./routes/notifications');
const certificateRoutes = require('./routes/certificates');
const verifyRoutes = require('./routes/verify');
const liveRoutes = require('./routes/live-classes');
const pageRoutes = require('./routes/pages');

// ===== Access policy (ADR-004): who may call what, in one place =====
// Anything not listed as public requires a valid access token. The database
// re-checks authorization inside every stored procedure (ADR-002).
const { guard } = require('./middleware/auth');

app.use('/api/auth', authRoutes);                                              // public: register / login
app.use('/api/courses', guard({ publicRead: true, writeRoles: ['teacher', 'admin'] })); // catalog is public
app.use('/api/courses', courseRoutes);
app.use('/api/books', guard({ publicRead: true }));                            // catalog public; purchase needs login
app.use('/api/books', bookRoutes);
app.use('/api/users', guard());
app.use('/api/users', userRoutes);
app.use('/api/admin', guard({ roles: ['admin'] }));
app.use('/api/admin', adminRoutes);
app.use('/api/reports', guard());
app.use('/api/reports', reportRoutes);
app.use('/api/videos', guard({ writeRoles: ['teacher', 'admin'] }));
app.use('/api/videos', videoRoutes);
app.use('/api/enrollments', guard());                                          // any signed-in user
app.use('/api/enrollments', enrollmentRoutes);
app.use('/api/teacher-applications', guard({ roles: ['student', 'admin'] })); // students apply, admins review
app.use('/api/teacher-applications', applicationRoutes);
app.use('/api/watch-history', guard());
app.use('/api/watch-history', watchRoutes);
app.use('/api/wallet', guard({ roles: ['teacher', 'admin'] }));                // teachers read their own earnings
app.use('/api/wallet', walletRoutes);
app.use('/api/notifications', guard());                                        // any signed-in user, own rows only
app.use('/api/notifications', notificationRoutes);
app.use('/api/certificates', guard());                                         // own certificates only
app.use('/api/certificates', certificateRoutes);
app.use('/api/verify', guard({ publicRead: true }));                           // public: check a certificate code
app.use('/api/verify', verifyRoutes);

app.use('/api/live-classes', guard());                                         // any signed-in user; manage routes re-check the role
app.use('/api/live-classes', liveRoutes);

// ===== Public pages (Google Play: privacy policy + account-deletion URL; password-reset form) =====
app.use(pageRoutes);

// ===== Health Check =====
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Edumatrix API is running',
    timestamp: new Date().toISOString()
  });
});

// ===== Unknown API paths =====
// Without this, GET /api/typo fell through to the catch-all below and returned index.html
// with a 200 - the mobile app would then try to parse HTML as JSON. Must stay AFTER every
// /api mount and BEFORE the frontend catch-all.
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
});

// ===== Serve Frontend for any non-API route =====
// React Router handles client-side routes, so every non-API GET returns the SPA shell.
app.get('*', (req, res) => {
  if (!fs.existsSync(WEB_INDEX)) {
    return res.status(503).type('text/plain').send(
      'Edumatrix web app is not built yet.\n' +
      'Run:  cd web && npm install && npm run build\n' +
      'or, for development, run `npm run dev` inside web/ and open http://localhost:5173'
    );
  }
  res.sendFile(WEB_INDEX);
});

// ===== Error Handler =====
app.use((err, req, res, next) => {
  // Client mistakes raised by express.json() etc. (malformed JSON, oversized body) are 4xx, not 500.
  const clientStatus = err.status || err.statusCode;
  if (clientStatus >= 400 && clientStatus < 500) {
    return res.status(clientStatus).json({
      success: false,
      message: err.type === 'entity.parse.failed' ? 'Malformed JSON body' : 'Invalid request'
    });
  }
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

// ===== Start Server =====
// Only when run directly (`node server.js`), so tests can require the app without opening a port.
if (require.main === module) {
  // Push delivery is off unless FCM_SERVICE_ACCOUNT_FILE is set; a half-configured setup throws here.
  const push = require('./services/push').startPushFromEnv();
  const ticker = require('./services/live').startLiveTickerFromEnv();

  const server = app.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log(`Edumatrix API listening on http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });

  // Graceful shutdown (PM2 / Docker send SIGTERM): stop timers, finish in-flight requests, exit.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    if (push) push.stop();
    if (ticker) ticker.stop();
    server.close(() => require('./config/db').closeAll().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;
