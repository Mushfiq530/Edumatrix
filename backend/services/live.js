'use strict';
// Background job for live classes: once a minute it calls PushLiveTick (on the edumatrix_push
// account), which marks never-started classes as missed, closes classes the teacher forgot to end,
// and writes ONE "starts in N min" reminder per class into the notifications inbox (the push
// dispatcher delivers them if Firebase is configured). Off when DB_PUSH_* is not set or LIVE_TICK=off.
function startLiveTickerFromEnv({ env = process.env, db = require('../config/db'), log = console } = {}) {
  if (env.LIVE_TICK === 'off') return null;
  if (!env.DB_PUSH_USER || !env.DB_PUSH_PASSWORD) {
    log.log('Live-class reminders are off (set DB_PUSH_USER/DB_PUSH_PASSWORD); class status still follows the clock.');
    return null;
  }
  let running = false;
  async function tick() {
    if (running) return { skipped: true };
    running = true;
    try {
      const [rows] = await db.callServiceProcedure('PushLiveTick');
      return rows[0];
    } catch (err) {
      log.error('Live-class tick failed:', err.message);
      return { error: err.message };
    } finally {
      running = false;
    }
  }
  const intervalMs = Math.max(15000, Number(env.LIVE_TICK_MS) || 60000);
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();
  log.log(`Live-class reminders are on (every ${Math.round(intervalMs / 1000)} s).`);
  return { stop: () => clearInterval(timer), tick };
}
module.exports = { startLiveTickerFromEnv };
