// Test helper: the route files now register [validators..., validate, handler].
// Fake `express` stores that whole chain; runChain executes it like Express would.
async function runChain(chain, req, res) {
  for (const fn of chain) {
    let advanced = false;
    await fn(req, res, () => { advanced = true; });
    if (!advanced) return;
  }
}
module.exports = { runChain };
