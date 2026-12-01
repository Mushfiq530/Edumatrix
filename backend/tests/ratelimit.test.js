// Run: node --test backend/tests/ratelimit.test.js
const test = require("node:test");
const assert = require("node:assert");
const { rateLimit } = require("../middleware/rateLimit");

const hit = (mw, req = { ip: "1.1.1.1" }, statusAfter) => {
  const res = {
    headers: {}, listeners: {},
    setHeader(k, v) { this.headers[k] = v; },
    on(ev, fn) { this.listeners[ev] = fn; },
    status(c) { this.code = c; this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  let passed = false;
  mw(req, res, () => { passed = true; });
  if (passed && statusAfter) { res.statusCode = statusAfter; res.listeners.finish && res.listeners.finish(); }
  return { passed, res };
};

test("allows `max` requests per window, then 429 with Retry-After", () => {
  let t = 0;
  const mw = rateLimit({ windowMs: 60000, max: 3, now: () => t });
  for (let i = 0; i < 3; i++) assert.ok(hit(mw).passed);
  const blocked = hit(mw);
  assert.ok(!blocked.passed);
  assert.strictEqual(blocked.res.code, 429);
  assert.strictEqual(blocked.res.body.success, false);
  assert.strictEqual(blocked.res.headers["Retry-After"], "60");
});
test("counts per key; a different IP is unaffected", () => {
  const mw = rateLimit({ windowMs: 60000, max: 1 });
  assert.ok(hit(mw, { ip: "a" }).passed);
  assert.ok(!hit(mw, { ip: "a" }).passed);
  assert.ok(hit(mw, { ip: "b" }).passed);
});
test("window resets after windowMs", () => {
  let t = 0;
  const mw = rateLimit({ windowMs: 1000, max: 1, now: () => t });
  assert.ok(hit(mw).passed);
  assert.ok(!hit(mw).passed);
  t = 1001;
  assert.ok(hit(mw).passed);
});
test("skipSuccessful: successes are given back, failures accumulate", () => {
  const mw = rateLimit({ windowMs: 60000, max: 2, skipSuccessful: true });
  for (let i = 0; i < 5; i++) assert.ok(hit(mw, undefined, 200).passed);   // never blocked by successes
  assert.ok(hit(mw, undefined, 401).passed);
  assert.ok(hit(mw, undefined, 401).passed);
  assert.ok(!hit(mw, undefined, 401).passed);                              // third failure blocked
});
test("custom key (e.g. email) and bad config", () => {
  const mw = rateLimit({ windowMs: 1000, max: 1, key: (r) => r.body.email });
  assert.ok(hit(mw, { ip: "a", body: { email: "x@y.z" } }).passed);
  assert.ok(!hit(mw, { ip: "b", body: { email: "x@y.z" } }).passed);
  assert.throws(() => rateLimit({ windowMs: 0, max: 1 }));
});
