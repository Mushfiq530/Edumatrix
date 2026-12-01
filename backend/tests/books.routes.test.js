// Run: node --test backend/tests/books.routes.test.js  (bug #11: purchase is now transactional in the DB)
const test = require("node:test");
const assert = require("node:assert");
const { call, queries, state, denial, silent, rows } = require("./_harness")("../routes/books");

const student = { id: 9, role: "student" };

test("purchase: buyer is the token user - a body user_id is ignored - via the PurchaseBook procedure, not raw SQL", async () => {
  state.mysqlImpl = async () => rows({ purchase_id: 44, amount: "350.00" });
  const r = await call("POST /purchase", { user: student, body: { book_id: 7, user_id: 1 } });
  const q = queries.pop();
  assert.strictEqual(r.code, 201);
  assert.strictEqual(r.body.purchaseId, 44);
  assert.strictEqual(r.body.amount, 350);
  assert.match(q.sql, /^CALL PurchaseBook\(\?, \?\)$/);
  assert.deepStrictEqual(q.p, [9, 7]);
  assert.ok(!/INSERT|SELECT/i.test(q.sql));
  assert.strictEqual(q.user, "s_user");
});
test("purchase: bad book_id -> 400 and no DB call", async () => {
  queries.length = 0;
  for (const body of [{}, { book_id: "x" }, { book_id: 0.5 }, { book_id: [1] }, { book_id: "1 OR 1=1" }]) {
    assert.strictEqual((await call("POST /purchase", { user: student, body })).code, 400, JSON.stringify(body));
  }
  assert.strictEqual(queries.length, 0);
});
test("purchase: not found -> 404, out of stock -> 400, blocked -> 403", async () => {
  for (const [msg, code] of [["Book not found", 404], ["Book is out of stock", 400], ["Account is blocked", 403]]) {
    state.mysqlImpl = async () => { throw denial(msg); };
    const r = await call("POST /purchase", { user: student, body: { book_id: 7 } });
    assert.strictEqual(r.code, code, msg);
    assert.strictEqual(r.body.message, msg);
  }
});
test("purchase: unexpected DB error -> generic 500", async () => {
  state.mysqlImpl = async () => { throw new Error("deadlock detail"); };
  const r = await silent(() => call("POST /purchase", { user: student, body: { book_id: 7 } }));
  assert.strictEqual(r.code, 500);
  assert.ok(!JSON.stringify(r.body).includes("deadlock"));
});

// ---- catalog reads (procedures on the pre-auth student account; no raw SQL) ----
test("list: filters go to ListBooks as bound args; 'category' alias and 'all' still work", async () => {
  state.mysqlImpl = async () => rows({ id: 1, title: "SQL" });
  const r = await call("GET /", { query: { search: "sql", category_id: "3", sort: "price-low" } });
  const q = queries.pop();
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(r.body.data, [{ id: 1, title: "SQL" }]);
  assert.match(q.sql, /^CALL ListBooks\(\?, \?, \?\)$/);
  assert.deepStrictEqual(q.p, [3, "sql", "price-low"]);
  assert.strictEqual(q.user, "s_user");
  await call("GET /", { query: { category: "5" } });
  assert.deepStrictEqual(queries.pop().p, [5, null, null]);
  await call("GET /", { query: { category: "all" } });
  assert.deepStrictEqual(queries.pop().p, [null, null, null]);
  await call("GET /", { query: {} });
  assert.deepStrictEqual(queries.pop().p, [null, null, null]);
});
test("list: hostile category/sort/search -> 400, no DB call; long search is truncated", async () => {
  queries.length = 0;
  for (const query of [{ category_id: "1 OR 1=1" }, { category_id: ["1", "2"] }, { sort: "price; DROP TABLE books" }, { sort: ["newest"] }, { search: ["a", "b"] }, { search: { $ne: 1 } }]) {
    assert.strictEqual((await call("GET /", { query })).code, 400, JSON.stringify(query));
  }
  assert.strictEqual(queries.length, 0);
  state.mysqlImpl = async () => rows();
  await call("GET /", { query: { search: "x".repeat(500) } });
  assert.strictEqual(queries.pop().p[1].length, 100);
});
test("get one: found / 404 / bad id / DB error", async () => {
  state.mysqlImpl = async () => rows({ id: 7, title: "T" });
  const r = await call("GET /:id", { params: { id: "7" } });
  assert.deepStrictEqual(r.body.data, { id: 7, title: "T" });
  assert.deepStrictEqual(queries.pop().p, [7]);
  state.mysqlImpl = async () => rows();
  assert.strictEqual((await call("GET /:id", { params: { id: "99" } })).code, 404);
  queries.length = 0;
  assert.strictEqual((await call("GET /:id", { params: { id: "7 OR 1=1" } })).code, 400);
  assert.strictEqual(queries.length, 0);
  state.mysqlImpl = async () => { throw new Error("boom"); };
  assert.strictEqual((await silent(() => call("GET /:id", { params: { id: "7" } }))).code, 500);
});
