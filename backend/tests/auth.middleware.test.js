// Run: JWT_SECRET=test-secret-please-change node --test backend/tests/
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-please-change';
const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { verifyToken, requireRole } = require('../middleware/auth');

const S = process.env.JWT_SECRET;
function run(mw, headers = {}, user) {
  return new Promise((resolve) => {
    const req = { headers, user };
    const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b, req }); } };
    mw(req, res, () => resolve({ code: 200, next: true, req }));
  });
}
const bearer = (t) => ({ authorization: `Bearer ${t}` });

test('no header -> 401', async () => assert.strictEqual((await run(verifyToken)).code, 401));
test('wrong scheme -> 401', async () => assert.strictEqual((await run(verifyToken, { authorization: `Basic abc` })).code, 401));
test('garbage token -> 401', async () => assert.strictEqual((await run(verifyToken, bearer('x.y.z'))).code, 401));
test('wrong secret -> 401', async () =>
  assert.strictEqual((await run(verifyToken, bearer(jwt.sign({ id: 1, role: 'admin' }, 'other')))).code, 401));
test('expired -> 401', async () => {
  const r = await run(verifyToken, bearer(jwt.sign({ id: 1, role: 'student' }, S, { expiresIn: -10 })));
  assert.strictEqual(r.code, 401); assert.match(r.body.message, /expired/i);
});
test('alg none -> 401', async () => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const t = `${b({ alg: 'none', typ: 'JWT' })}.${b({ id: 1, role: 'admin' })}.`;
  assert.strictEqual((await run(verifyToken, bearer(t))).code, 401);
});
test('refresh token not accepted as access', async () =>
  assert.strictEqual((await run(verifyToken, bearer(jwt.sign({ id: 1, role: 'student', type: 'refresh' }, S)))).code, 401));
test('unknown role / bad id -> 401', async () => {
  assert.strictEqual((await run(verifyToken, bearer(jwt.sign({ id: 1, role: 'root' }, S)))).code, 401);
  assert.strictEqual((await run(verifyToken, bearer(jwt.sign({ id: 'abc', role: 'admin' }, S)))).code, 401);
});
test('valid token sets req.user from token only', async () => {
  const r = await run(verifyToken, bearer(jwt.sign({ id: 7, role: 'teacher', email: 'a@b.c' }, S, { expiresIn: 60 })));
  assert.ok(r.next); assert.deepStrictEqual(r.req.user, { id: 7, role: 'teacher' });
});
test('requireRole: allow / 403 / 401 / bad config', async () => {
  assert.ok((await run(requireRole('admin'), {}, { id: 1, role: 'admin' })).next);
  assert.strictEqual((await run(requireRole('admin'), {}, { id: 1, role: 'student' })).code, 403);
  assert.strictEqual((await run(requireRole('admin'))).code, 401);
  assert.throws(() => requireRole('superuser'));
  assert.throws(() => requireRole());
});
test('module refuses to load without JWT_SECRET (bug #5)', () => {
  const p = require.resolve('../middleware/auth'); const saved = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET; delete require.cache[p];
  assert.throws(() => require('../middleware/auth'), /JWT_SECRET/);
  process.env.JWT_SECRET = saved; delete require.cache[p];
});

// ---- guard() ----
const { guard } = require("../middleware/auth");
const tok = (role) => bearer(jwt.sign({ id: 3, role }, S, { expiresIn: 60 }));
const via = (mw, method, headers) => new Promise((resolve) => {
  const r = { method, headers: headers || {} };
  const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code, body: b }); } };
  mw(r, res, () => resolve({ code: 200, next: true, req: r }));
});

test("guard(): default requires a token for every method", async () => {
  const g = guard();
  assert.strictEqual((await via(g, "GET")).code, 401);
  assert.strictEqual((await via(g, "POST")).code, 401);
  assert.ok((await via(g, "GET", tok("student"))).next);
});
test("guard({publicRead}): GET open, writes need a token + writeRoles", async () => {
  const g = guard({ publicRead: true, writeRoles: ["teacher", "admin"] });
  assert.ok((await via(g, "GET")).next);
  assert.strictEqual((await via(g, "POST")).code, 401);
  assert.strictEqual((await via(g, "POST", tok("student"))).code, 403);
  assert.ok((await via(g, "POST", tok("teacher"))).next);
  assert.strictEqual((await via(g, "DELETE", tok("student"))).code, 403);
});
test("guard({roles:[admin]}): reads too are admin-only", async () => {
  const g = guard({ roles: ["admin"] });
  assert.strictEqual((await via(g, "GET")).code, 401);
  assert.strictEqual((await via(g, "GET", tok("teacher"))).code, 403);
  assert.ok((await via(g, "GET", tok("admin"))).next);
});
test("guard({writeRoles}) without publicRead: GET needs any valid token", async () => {
  const g = guard({ writeRoles: ["teacher", "admin"] });
  assert.strictEqual((await via(g, "GET")).code, 401);
  assert.ok((await via(g, "GET", tok("student"))).next);
  assert.strictEqual((await via(g, "POST", tok("student"))).code, 403);
});

// ---- server.js policy: no route file may be mounted without a guard (bug #1) ----
test("server.js mounts every /api route file behind a guard, except /api/auth", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "server.js"), "utf8");
  const mounts = [...src.matchAll(/app\.use\(\x27(\/api\/[a-z-]+)\x27,\s*(\w+Routes)\)/g)];
  assert.ok(mounts.length >= 10);
  for (const [, prefix] of mounts) {
    if (prefix === "/api/auth") continue;
    assert.match(src, new RegExp("app\\.use\\(\x27" + prefix.replace("/", "\\/") + "\x27,\\s*guard\\("), prefix + " has no guard()");
    assert.ok(src.indexOf("app.use(\x27" + prefix + "\x27, guard(") < src.indexOf(mounts.find((m) => m[1] === prefix)[0]), prefix + ": guard must be mounted BEFORE the router");
  }
});

test("guard({publicRead}): token on a public GET is verified and sets req.user; a bad one -> 401", async () => {
  const g = guard({ publicRead: true });
  const ok = await via(g, "GET", tok("teacher"));
  assert.ok(ok.next); assert.deepStrictEqual(ok.req.user, { id: 3, role: "teacher" });
  assert.strictEqual((await via(g, "GET", bearer("garbage"))).code, 401);
  assert.ok((await via(g, "GET")).next);
});

test("server.js: unknown /api paths get a JSON 404 mounted after every route and before the frontend catch-all", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "server.js"), "utf8");
  const fallback = src.indexOf("app.use('/api', (req, res)");
  const catchAll = src.indexOf("app.get('*'");
  const lastMount = Math.max(...[...src.matchAll(/app\.use\('\/api\/[a-z-]+', \w+Routes\)/g)].map((m) => m.index));
  assert.ok(fallback > 0, "no /api 404 fallback");
  assert.ok(fallback > lastMount, "fallback must come after every /api route mount");
  assert.ok(fallback < catchAll, "fallback must come before the frontend catch-all");
  assert.ok(src.indexOf("app.get('/api/health'") < fallback, "health check must precede the fallback");
});
