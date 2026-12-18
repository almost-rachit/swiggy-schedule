import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase7-auth-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, setDemoDbPath } from '../src/db/scheduleStore.js';
import { issueDemoToken } from '../src/middleware/authMiddleware.js';

setDemoDbPath(tempDemoDb);

let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

test('Missing, invalid, tampered, and expired tokens are rejected with HTTP 401; x-user-id is ignored', async () => {
  resetDemoState(true);

  const noToken = await fetch(`${baseUrl}/schedules`);
  assert.equal(noToken.status, 401);

  const spoofHeaderOnly = await fetch(`${baseUrl}/schedules`, {
    headers: { 'x-user-id': '11111111-1111-4111-8111-111111111111' },
  });
  assert.equal(spoofHeaderOnly.status, 401);

  const invalidToken = await fetch(`${baseUrl}/schedules`, {
    headers: { Authorization: 'Bearer not-a-valid-jwt' },
  });
  assert.equal(invalidToken.status, 401);

  const expiredToken = issueDemoToken(
    { id: '11111111-1111-4111-8111-111111111111', email: 'demo@swiggy-scheduled.local', name: 'Demo' },
    -10
  );
  const expiredRes = await fetch(`${baseUrl}/schedules`, {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);
});

test('Registration, login, /auth/me, and strict cross-user isolation between User A and User B', async () => {
  resetDemoState(true);

  // Register User A
  const regA = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'User Alpha',
      email: 'alpha@hostel.edu',
      password: 'passwordA123',
    }),
  });
  assert.equal(regA.status, 201);
  const userA = await regA.json();
  assert.ok(userA.access_token);

  // Register User B
  const regB = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'User Beta',
      email: 'beta@hostel.edu',
      password: 'passwordB123',
    }),
  });
  assert.equal(regB.status, 201);
  const userB = await regB.json();
  assert.ok(userB.access_token);

  // Login User A
  const loginA = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'alpha@hostel.edu',
      password: 'passwordA123',
    }),
  });
  assert.equal(loginA.status, 200);
  const loginAJson = await loginA.json();
  const tokenA = loginAJson.access_token;
  const tokenB = userB.access_token;

  // /auth/me verifies session
  const meA = await fetch(`${baseUrl}/auth/me`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  }).then((r) => r.json());
  assert.equal(meA.user.email, 'alpha@hostel.edu');

  // User A creates a schedule
  const schedA = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({
      title: 'Alpha Private Lunch',
      meal_type: 'lunch',
      preferred_time: '23:55',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      timezone: 'Asia/Kolkata',
    }),
  }).then((r) => r.json());
  assert.ok(schedA.schedule?.id);
  const occAId = schedA.generated_occurrences[0].id;

  // User B cannot see User A's schedules (even if spoofing x-user-id!)
  const listB = await fetch(`${baseUrl}/schedules`, {
    headers: {
      Authorization: `Bearer ${tokenB}`,
      'x-user-id': userA.user.id,
    },
  }).then((r) => r.json());
  assert.equal(listB.schedules.length, 0);

  // User B cannot modify or delete User A's schedule
  const editB = await fetch(`${baseUrl}/schedules/${schedA.schedule.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({ title: 'Hacked Title' }),
  });
  assert.equal(editB.status, 404);

  const deleteB = await fetch(`${baseUrl}/schedules/${schedA.schedule.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(deleteB.status, 404);

  // User B cannot see or confirm User A's occurrences
  const confB = await fetch(`${baseUrl}/confirmations`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  }).then((r) => r.json());
  assert.equal(confB.confirmations.length, 0);

  const confirmAttemptB = await fetch(`${baseUrl}/confirmations/${occAId}/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({}),
  });
  assert.equal(confirmAttemptB.status, 404);

  // User A can still confirm their own occurrence
  const confirmA = await fetch(`${baseUrl}/confirmations/${occAId}/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({}),
  });
  assert.equal(confirmA.status, 200);
});
