// Shared test harness for route files: the REAL config/db.js and the REAL route module,
// with only `express` (records handlers) and `mysql2/promise` (records queries) faked.
const Module = require("module");
const { runChain } = require("./_chain");

module.exports = function harness(routeFile) {
  const routes = {};
  const queries = [];
  const state = { mysqlImpl: async () => [[]] };
  const orig = Module._load;
  Module._load = function (req, ...rest) {
    if (req === "express") {
      const mk = (m) => (p, ...h) => { routes[m + " " + p] = h.flat(); };
      return { Router: () => ({ get: mk("GET"), post: mk("POST"), put: mk("PUT"), delete: mk("DELETE") }) };
    }
    if (req === "mysql2/promise") {
      return { createPool: (o) => ({ query: async (sql, p) => { queries.push({ user: o.user, sql, p }); return state.mysqlImpl(sql, p); } }) };
    }
    return orig.call(this, req, ...rest);
  };
  Object.assign(process.env, {
    DB_HOST: "h", DB_NAME: "e",
    DB_STUDENT_USER: "s_user", DB_STUDENT_PASSWORD: "x",
    DB_TEACHER_USER: "t_user", DB_TEACHER_PASSWORD: "x",
    DB_ADMIN_USER: "a_user", DB_ADMIN_PASSWORD: "x",
  });
  require(routeFile);

  const call = (key, { user, body, params, query } = {}) => new Promise((resolve) => {
    const res = { status(c) { this.code = c; return this; }, json(b) { resolve({ code: this.code || 200, body: b }); },
      setHeader(k, v) { (this.headers = this.headers || {})[k] = v; }, end(b) { resolve({ code: this.code || 200, body: b, headers: this.headers }); } };
    runChain(routes[key], { user, body: body || {}, params: params || {}, query: query || {} }, res);
  });
  const denial = (msg) => Object.assign(new Error(msg), { sqlState: "45000", sqlMessage: msg });
  const silent = async (fn) => { const e = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = e; } };
  // A CALL result as mysql2 returns it: [[rows], header]
  const rows = (...r) => [[r, {}]];
  return { call, queries, state, denial, silent, rows };
};
