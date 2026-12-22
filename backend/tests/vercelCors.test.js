import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import app from '../src/app.js';

const VERCEL_ORIGIN = 'https://swiggy-schedule-frontend.vercel.app';

test('Vercel CORS: OPTIONS preflight and POST /api/auth/demo-login succeed from live frontend origin', async () => {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const preflight = await fetch(`${baseUrl}/api/auth/demo-login`, {
      method: 'OPTIONS',
      headers: {
        Origin: VERCEL_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type,Authorization',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), VERCEL_ORIGIN);
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    assert.ok(preflight.headers.get('access-control-allow-methods')?.includes('POST'));

    const loginRes = await fetch(`${baseUrl}/api/auth/demo-login`, {
      method: 'POST',
      headers: {
        Origin: VERCEL_ORIGIN,
        'Content-Type': 'application/json',
      },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get('access-control-allow-origin'), VERCEL_ORIGIN);
    const body = await loginRes.json();
    assert.ok(body.access_token, 'Expected access_token in demo-login response');

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        Origin: VERCEL_ORIGIN,
        Authorization: `Bearer ${body.access_token}`,
      },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.ok(meBody.user?.id, 'Expected user object from /api/auth/me with guest token');

    // simulate read-only serverless filesystem (EROFS) on /api/availability
    const originalWrite = fs.writeFileSync;
    fs.writeFileSync = () => {
      const err = new Error('EROFS: read-only file system');
      err.code = 'EROFS';
      throw err;
    };
    try {
      const availRes = await fetch(`${baseUrl}/api/availability`, {
        headers: {
          Origin: VERCEL_ORIGIN,
          Authorization: `Bearer ${body.access_token}`,
        },
      });
      assert.equal(availRes.status, 200);
      const availBody = await availRes.json();
      assert.ok(Array.isArray(availBody.periods), 'Expected periods array from /api/availability');
    } finally {
      fs.writeFileSync = originalWrite;
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
