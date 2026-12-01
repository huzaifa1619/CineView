/**
 * Starts CineView backend + frontend dev servers, waits until both respond,
 * runs Module 1 browser regression tests AND Module 2 browser tests,
 * and tears down both servers cleanly.
 */

import { spawn } from 'child_process';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function checkHttp(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUrl(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkHttp(url)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function runScript(scriptPath) {
  return new Promise((resolve) => {
    const proc = spawn('node', [scriptPath], { cwd: ROOT, stdio: 'inherit' });
    proc.on('close', (code) => resolve(code ?? 1));
  });
}

async function main() {
  const children = [];

  try {
    const backendUp = await checkHttp('http://127.0.0.1:5000/api/health');
    if (!backendUp) {
      const be = spawn('node', ['backend/src/server.js'], { cwd: ROOT, stdio: 'ignore' });
      children.push(be);
      const ok = await waitForUrl('http://127.0.0.1:5000/api/health');
      if (!ok) throw new Error('Backend did not start on port 5000');
    }

    const frontendUp = await checkHttp('http://localhost:5173');
    if (!frontendUp) {
      const fe = spawn('cmd.exe', ['/c', 'npm', '--prefix', 'frontend', 'run', 'dev'], {
        cwd: ROOT,
        stdio: 'ignore',
      });
      children.push(fe);
      const ok = await waitForUrl('http://localhost:5173', 25000);
      if (!ok) throw new Error('Frontend did not start on port 5173');
    }

    const m1Code = await runScript('frontend/tests/module1.browser.test.js');
    const m2Code = await runScript('frontend/tests/browser.test.js');
    const m3Code = await runScript('frontend/tests/module3.browser.test.js');
    const m4Code = await runScript('frontend/tests/module4.browser.test.js');
    const m5Code = await runScript('frontend/tests/module5.browser.test.js');
    const m6Code = await runScript('frontend/tests/module6.browser.test.js');

    process.exitCode =
      m1Code === 0 && m2Code === 0 && m3Code === 0 && m4Code === 0 && m5Code === 0 && m6Code === 0
        ? 0
        : 1;
  } finally {
    for (const child of children) {
      if (child && !child.killed) {
        try {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
          } else {
            child.kill('SIGTERM');
          }
        } catch {
          // ignore cleanup errors
        }
      }
    }
  }
}

main().catch((err) => {
  console.error('E2E runner failed:', err.message);
  process.exit(1);
});
