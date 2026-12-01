// Small in-memory fixed-window rate limiter (bug #6). No dependency, so it can be
// unit-tested without installing anything. State lives in this process: fine for
// one API instance; with several instances put a shared store (Redis) behind it.
//
//   windowMs / max     - at most `max` requests per `key` per window
//   key(req)           - what to count by (default: client IP)
//   skipSuccessful     - a response with status < 400 gives its hit back, so only
//                        FAILED attempts count (used for login)
//   now                - clock, injectable for tests
function rateLimit({ windowMs, max, key = (req) => req.ip, message = 'Too many requests, try again later', skipSuccessful = false, now = Date.now }) {
  if (!(windowMs > 0) || !(max > 0)) throw new Error('rateLimit: windowMs and max must be positive');
  const hits = new Map(); // key -> { count, resetAt }

  const sweep = (t) => { for (const [k, e] of hits) if (e.resetAt <= t) hits.delete(k); };

  return (req, res, next) => {
    const t = now();
    if (hits.size > 5000) sweep(t);
    const k = String(key(req) || 'unknown');

    let entry = hits.get(k);
    if (!entry || entry.resetAt <= t) {
      entry = { count: 0, resetAt: t + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - t) / 1000));
      if (typeof res.setHeader === 'function') res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ success: false, message });
    }

    if (skipSuccessful && typeof res.on === 'function') {
      res.on('finish', () => {
        if (res.statusCode < 400 && entry.resetAt > now() && entry.count > 0) entry.count -= 1;
      });
    }
    next();
  };
}

module.exports = { rateLimit };
