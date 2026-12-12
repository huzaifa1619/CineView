/**
 * CineView Module 1 — Backend Auth Tests
 * Uses Node.js built-in test runner against cineview_test database.
 * Never modifies the development database.
 */

process.env.NODE_ENV = 'test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const { pool } = require('../src/config/db');
const app    = require('../src/app');

let server;
let serverAddress;

// ── Test helpers ─────────────────────────────────────────────────────────────

function makeRequest(method, path, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const options = {
      hostname: '127.0.0.1',
      port: serverAddress.port,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Origin: 'http://localhost:5173',
        ...(cookie ? { Cookie: cookie } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, body: json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  if (!setCookie) return null;
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  for (const c of arr) {
    if (c.startsWith('cineview_token=')) return c.split(';')[0];
  }
  return null;
}

const testUser = {
  fullName: 'Test User',
  email: `test_${Date.now()}@example.com`,
  password: 'SecurePass123!',
  confirmPassword: 'SecurePass123!',
};
const roleTestEmail = `admin_${Date.now()}@example.com`;

// ── Lifecycle ─────────────────────────────────────────────────────────────────

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();
});

after(async () => {
  await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [[testUser.email, roleTestEmail]]);
  await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  await pool.end();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Health endpoint', () => {
  test('GET /api/health returns 200 with database:connected', async () => {
    const res = await makeRequest('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'connected');
  });
});

describe('Registration', () => {
  let authCookie;

  test('valid registration creates user and sets HttpOnly cookie', async () => {
    const res = await makeRequest('POST', '/api/auth/register', { body: testUser });
    assert.equal(res.status, 201);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.body.success, true);
    assert.ok(res.body.user.id);
    assert.equal(res.body.user.role, 'user');
    assert.ok(!res.body.user.passwordHash, 'password_hash must not be in response');
    authCookie = extractCookie(res.headers);
    assert.ok(authCookie, 'HttpOnly cookie must be set');
    const setCookieHeader = res.headers['set-cookie']?.[0] || '';
    assert.ok(setCookieHeader.toLowerCase().includes('httponly'), 'cookie must be HttpOnly');
  });

  test('password is hashed in DB (not stored plaintext)', async () => {
    const result = await pool.query('SELECT password_hash FROM users WHERE LOWER(email) = LOWER($1)', [testUser.email]);
    assert.ok(result.rows.length === 1);
    assert.ok(result.rows[0].password_hash.startsWith('$2b$'), 'password must be bcrypt hash');
    assert.notEqual(result.rows[0].password_hash, testUser.password);
  });

  test('duplicate email is rejected with 409', async () => {
    const res = await makeRequest('POST', '/api/auth/register', { body: testUser });
    assert.equal(res.status, 409);
  });

  test('invalid email is rejected with 400', async () => {
    const res = await makeRequest('POST', '/api/auth/register', {
      body: { ...testUser, email: 'not-an-email', confirmPassword: testUser.password },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors?.email);
  });

  test('short password is rejected with 400', async () => {
    const res = await makeRequest('POST', '/api/auth/register', {
      body: { ...testUser, email: `short_${Date.now()}@example.com`, password: 'abc', confirmPassword: 'abc' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors?.password);
  });

  test('mismatched confirm password is rejected with 400', async () => {
    const res = await makeRequest('POST', '/api/auth/register', {
      body: { ...testUser, email: `mismatch_${Date.now()}@example.com`, confirmPassword: 'WrongPass!' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors?.confirmPassword);
  });

  test('oversized password (>72 bytes) is rejected with 400', async () => {
    const bigPass = 'A'.repeat(73);
    const res = await makeRequest('POST', '/api/auth/register', {
      body: { ...testUser, email: `big_${Date.now()}@example.com`, password: bigPass, confirmPassword: bigPass },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors?.password);
  });

  test('client cannot self-assign admin role', async () => {
    const res = await makeRequest('POST', '/api/auth/register', {
      body: { ...testUser, email: roleTestEmail, role: 'admin', confirmPassword: testUser.password },
    });
    // Either succeeds as 'user' or fails; never creates an admin
    if (res.status === 201) {
      assert.equal(res.body.user.role, 'user');
    }
  });
});

test('registration and login reject overlong emails', async () => {
  const email = `${'a'.repeat(256)}@example.test`;
  for (const endpoint of ['/api/auth/register', '/api/auth/login']) {
    const response = await makeRequest('POST', endpoint, { body: { ...testUser, email } });
    assert.equal(response.status, 400);
    assert.ok(response.body.errors.email);
  }
});

describe('Login', () => {
  let authCookie;

  test('valid credentials return 200 and set cookie', async () => {
    const res = await makeRequest('POST', '/api/auth/login', {
      body: { email: testUser.email, password: testUser.password },
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.user.id);
    authCookie = extractCookie(res.headers);
    assert.ok(authCookie);
  });

  test('wrong password returns 401 with generic message', async () => {
    const res = await makeRequest('POST', '/api/auth/login', {
      body: { email: testUser.email, password: 'wrongpassword' },
    });
    assert.equal(res.status, 401);
    // Must not reveal which field was wrong
    assert.ok(res.body.message.toLowerCase().includes('invalid'));
  });

  test('unknown email returns 401 with generic message', async () => {
    const res = await makeRequest('POST', '/api/auth/login', {
      body: { email: 'nobody@example.com', password: 'whatever' },
    });
    assert.equal(res.status, 401);
    assert.ok(res.body.message.toLowerCase().includes('invalid'));
  });

  test('GET /api/auth/me with valid cookie returns user (no password_hash)', async () => {
    const res = await makeRequest('GET', '/api/auth/me', { cookie: authCookie });
    assert.equal(res.status, 200);
    assert.ok(res.body.user.id);
    assert.ok(!res.body.user.passwordHash);
    assert.ok(!res.body.user.password_hash);
  });

  test('GET /api/auth/me without cookie returns 401', async () => {
    const res = await makeRequest('GET', '/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.headers['cache-control'], 'no-store');
  });

  test('GET /api/auth/me with invalid JWT returns 401', async () => {
    const res = await makeRequest('GET', '/api/auth/me', { cookie: 'cineview_token=totally.invalid.jwt' });
    assert.equal(res.status, 401);
  });
});

describe('Logout', () => {
  test('POST /api/auth/logout clears cookie', async () => {
    const res = await makeRequest('POST', '/api/auth/logout');
    assert.equal(res.status, 200);
    const setCookie = res.headers['set-cookie']?.[0] || '';
    // Cookie should be cleared (Max-Age=0 or Expires in past)
    assert.ok(
      setCookie.includes('Max-Age=0') || setCookie.includes('Expires=Thu, 01 Jan 1970'),
      'logout must clear the cookie'
    );
  });
});

describe('RBAC', () => {
  let userCookie;

  before(async () => {
    const res = await makeRequest('POST', '/api/auth/login', {
      body: { email: testUser.email, password: testUser.password },
    });
    userCookie = extractCookie(res.headers);
  });

  test('user role cannot access admin endpoint (403)', async () => {
    const res = await makeRequest('GET', '/api/admin/verify', { cookie: userCookie });
    assert.equal(res.status, 403);
  });

  test('unauthenticated request to admin endpoint returns 401', async () => {
    const res = await makeRequest('GET', '/api/admin/verify');
    assert.equal(res.status, 401);
  });
});

describe('CSRF Protection', () => {
  test('POST without X-Requested-With header is rejected (403)', async () => {
    const payload = JSON.stringify({ email: testUser.email, password: testUser.password });
    const res = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: serverAddress.port,
        path: '/api/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          'Content-Length': Buffer.byteLength(payload),
          // X-Requested-With intentionally omitted
        },
      }, (r) => {
        let d = '';
        r.on('data', (c) => { d += c; });
        r.on('end', () => resolve({ status: r.statusCode, body: JSON.parse(d) }));
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
    assert.equal(res.status, 403);
  });

  test('POST with invalid Origin header is rejected (403)', async () => {
    const payload = JSON.stringify({ email: testUser.email, password: testUser.password });
    const res = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1',
        port: serverAddress.port,
        path: '/api/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          Origin: 'https://evil.example.com',
          'Content-Length': Buffer.byteLength(payload),
        },
      }, (r) => {
        let d = '';
        r.on('data', (c) => { d += c; });
        r.on('end', () => resolve({ status: r.statusCode, body: JSON.parse(d) }));
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
    assert.equal(res.status, 403);
    assert.ok(res.body.message.toLowerCase().includes('origin'));
  });
});

describe('Login Rate Limiting', () => {
  test('exceeding 10 login requests triggers 429 Too Many Requests', async () => {
    let lastStatus = 200;
    for (let i = 0; i < 12; i++) {
      const res = await makeRequest('POST', '/api/auth/login', {
        body: { email: testUser.email, password: 'WrongPassword!' },
      });
      lastStatus = res.status;
      if (lastStatus === 429) break;
    }
    assert.equal(lastStatus, 429);
  });
});

test('registration is throttled independently of login', async () => {
  for (let attempt = 0; attempt <= 15; attempt++) {
    const response = await makeRequest('POST', '/api/auth/register', { body: {} });
    if (response.status === 429) {
      assert.match(response.body.message, /registration attempts/);
      return;
    }
    assert.equal(response.status, 400);
  }
  assert.fail('Expected a registration rate-limit response.');
});
