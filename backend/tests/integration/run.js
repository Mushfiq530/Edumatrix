// Cross-platform launcher for the integration tests (works in cmd.exe, PowerShell and bash).
// Sets the opt-in flag, then runs node's test runner on this folder's *.db.test.js files.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const dir = __dirname;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.db.test.js')).map((f) => path.join(dir, f));
const r = spawnSync(process.execPath, ['--test', ...files], {
  stdio: 'inherit',
  env: { ...process.env, EDUMATRIX_INTEGRATION: '1' },
});
process.exit(r.status === null ? 1 : r.status);
