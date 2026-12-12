import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const port = Number(process.env.CINEVIEW_BROWSER_PORT || 5197);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535);
const origin = `http://localhost:${port}`;
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = origin;
const { pool } = requireBackend('./src/config/db');
const runId = randomUUID();
const modules = ['module1', '', 'module3', 'module4', 'module5', 'module6'];
let temporary, backend, frontend, verified;

function runBrowserTest(file, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file], { cwd: root, env, windowsHide: true });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    }
    child.on('error', reject);
    child.on('close', (code) => {
      for (const line of output.split(/\r?\n/)) {
        if (/(?:Total:|^(?:FAIL|PASS) - |TimeoutError|ProtocolError|Failed to launch|Error:|ERR_ASSERTION|browser test error)/.test(line)) {
          console.log(line.replace(/\/verify-ticket\/[A-Za-z0-9_-]+/g, '/verify-ticket/[redacted]'));
        }
      }
      resolve(code ?? 1);
    });
  });
}

async function cleanup() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      "SELECT id FROM users WHERE email LIKE $1", [`browser\\_m%-${runId}@example.com`]
    );
    const ids = rows.map((user) => user.id);
    await client.query('DELETE FROM payments WHERE user_id = ANY($1::int[])', [ids]);
    await client.query('DELETE FROM bookings WHERE user_id = ANY($1::int[])', [ids]);
    await client.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
    await client.query('COMMIT');
    console.log(`Removed ${ids.length} isolated browser accounts and their fixtures.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

try {
  const { rows: [database] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(database.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(database.host));
  verified = true;
  console.log('Verified local cineview_test before starting browser tests.');
  temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'cineview-customer-browser-'));
  process.env.CINEVIEW_UPLOADS_DIR = path.join(temporary, 'uploads');
  const app = requireBackend('./src/app');
  backend = await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.once('error', reject);
  });
  const target = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({
    root: path.join(root, 'frontend'), logLevel: 'silent',
    preview: { host: 'localhost', port, strictPort: true, proxy: { '/api': target, '/uploads': target } },
  });
  const env = { ...process.env, CINEVIEW_TEST_ORIGIN: origin, CINEVIEW_TEST_ARTIFACTS: temporary, CINEVIEW_TEST_RUN_ID: runId };
  for (const [index, name] of modules.entries()) {
    const filename = name ? `${name}.browser.test.js` : 'browser.test.js';
    const code = await runBrowserTest(path.join(root, 'frontend', 'tests', filename), env);
    console.log(`Module ${index + 1} exit: ${code}`);
    if (code) process.exitCode = 1;
  }
} catch (error) {
  console.error('Browser test runner failed:', error.code || error.name, error.message.split('\n')[0]);
  process.exitCode = 1;
} finally {
  try {
    if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
    if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
    if (verified) await cleanup();
  } finally {
    await pool.end();
    if (temporary && path.dirname(temporary) === fs.realpathSync(os.tmpdir())) {
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}
