import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase8-sec-test-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import {
  createRateLimiter,
  resetRateLimiters,
} from '../src/middleware/rateLimit.js';
import { dispatchNotification } from '../src/services/notificationService.js';
import {
  maskPaymentIdentifier,
  redactSensitiveKeys,
  sanitizeText,
} from '../src/utils/sanitize.js';
import { verifyMigrationsDir } from '../scripts/verifyMigrations.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  resetRateLimiters();
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

async function registerUser(baseUrl, name, email, password = 'password123') {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  const data = await res.json();
  return { user: data.user, token: data.access_token };
}

test('Phase 08: Security headers present and x-powered-by disabled', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(
      res.headers.get('permissions-policy'),
      'camera=(), microphone=(), geolocation=()'
    );
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-site');
  } finally {
    server.close();
  }
});

test('Phase 08: CORS allows configured origin and blocks untrusted origin with 403', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const allowedRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'http://localhost:5173'
    );

    const blockedRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedRes.status, 403);
    const body = await blockedRes.json();
    assert.equal(body.code, 'CORS_FORBIDDEN');
    assert.equal(body.error.code, 'CORS_FORBIDDEN');
  } finally {
    server.close();
  }
});

test('Phase 08: Rate limiter returns 429 RATE_LIMIT_EXCEEDED with Retry-After', async () => {
  resetRateLimiters();
  const miniApp = express();
  miniApp.use(
    createRateLimiter({
      name: 'phase8-test',
      windowMs: 10_000,
      maxRequests: 2,
      keyGenerator: () => 'client-a',
    })
  );
  miniApp.get('/ping', (_req, res) => res.json({ ok: true }));

  const server = miniApp.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const r1 = await fetch(`${baseUrl}/ping`);
    const r2 = await fetch(`${baseUrl}/ping`);
    const r3 = await fetch(`${baseUrl}/ping`);

    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('x-ratelimit-remaining'), '1');
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get('x-ratelimit-remaining'), '0');
    assert.equal(r3.status, 429);
    assert.ok(Number(r3.headers.get('retry-after')) >= 1);
    const body = await r3.json();
    assert.equal(body.code, 'RATE_LIMIT_EXCEEDED');
    assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
  } finally {
    resetRateLimiters();
    server.close();
  }
});

test('Phase 08: Anti-IDOR blocks User B from accessing or mutating User A resources', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const userA = await registerUser(baseUrl, 'User A', 'usera@sec.local');
    const userB = await registerUser(baseUrl, 'User B', 'userb@sec.local');

    const headersA = {
      Authorization: `Bearer ${userA.token}`,
      'Content-Type': 'application/json',
    };
    const headersB = {
      Authorization: `Bearer ${userB.token}`,
      'Content-Type': 'application/json',
    };

    // User A creates an AI schedule and receives a notification
    const createRes = await fetch(`${baseUrl}/api/schedules`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        title: 'User A Private Lunch',
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'ai',
        weekdays: [1, 2, 3, 4, 5],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    const schedId = created.schedule.id;
    const occId = created.generated_occurrences[0].id;

    const notif = await dispatchNotification({
      userId: userA.user.id,
      category: 'reminder',
      title: 'Private Reminder',
      message: 'Only for User A',
      dedupeKey: 'usera-private-1',
    });
    assert.equal(notif.dispatched, true);

    // User B tries every IDOR vector against User A's schedule, occurrence, and notification
    const attempts = await Promise.all([
      fetch(`${baseUrl}/api/schedules/${schedId}/occurrences`, { headers: headersB }),
      fetch(`${baseUrl}/api/schedules/${schedId}`, {
        method: 'PUT',
        headers: headersB,
        body: JSON.stringify({ title: 'Hacked Title' }),
      }),
      fetch(`${baseUrl}/api/schedules/${schedId}/pause`, {
        method: 'PATCH',
        headers: headersB,
      }),
      fetch(`${baseUrl}/api/schedules/${schedId}/skip-date`, {
        method: 'POST',
        headers: headersB,
        body: JSON.stringify({ date: '2026-12-21' }),
      }),
      fetch(`${baseUrl}/api/schedules/${schedId}`, {
        method: 'DELETE',
        headers: headersB,
      }),
      fetch(`${baseUrl}/api/confirmations/${occId}/confirm`, {
        method: 'POST',
        headers: headersB,
        body: JSON.stringify({}),
      }),
      fetch(`${baseUrl}/api/confirmations/${occId}/regenerate`, {
        method: 'POST',
        headers: headersB,
      }),
      fetch(`${baseUrl}/api/notifications/${notif.notification.id}/read`, {
        method: 'POST',
        headers: headersB,
      }),
      fetch(`${baseUrl}/api/notifications/${notif.notification.id}`, {
        method: 'DELETE',
        headers: headersB,
      }),
    ]);

    for (const res of attempts) {
      assert.ok(
        res.status === 403 || res.status === 404,
        `Expected 403/404 for IDOR attempt, got ${res.status} on ${res.url}`
      );
    }

    // Verify User A's schedule and notification remain untouched
    const schedA = await scheduleStore.getScheduleById(schedId, userA.user.id);
    assert.equal(schedA.title, 'User A Private Lunch');
    assert.equal(schedA.active, true);
    const notifsA = await scheduleStore.listAppNotifications(userA.user.id);
    assert.equal(notifsA.length, 1);
    assert.equal(notifsA[0].is_read, false);
  } finally {
    server.close();
  }
});

test('Phase 08: Mass assignment blocked, server-authoritative pricing & duplicate-confirm guard', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const userA = await registerUser(baseUrl, 'Price Test User', 'price@sec.local');
    const headers = {
      Authorization: `Bearer ${userA.token}`,
      'Content-Type': 'application/json',
    };

    // Attempt mass-assignment (forged user_id, saved_dish_price, control chars in title)
    const createRes = await fetch(`${baseUrl}/api/schedules`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: '99999999-9999-4999-8999-999999999999',
        title: 'Clean\u0000\u0007 Lunch',
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'fixed',
        fixed_food_item_id: '20000000-0000-4000-8000-000000000001', // Paneer Rice Bowl: 115 + 15 + 5 = 135
        saved_dish_price: 1,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.schedule.user_id, userA.user.id);
    assert.equal(created.schedule.title, 'Clean Lunch');
    assert.equal(created.schedule.saved_dish_price, 135);

    const occId = created.generated_occurrences[0].id;

    // Attempt confirming with forged ₹1 total_payable
    const confirmRes = await fetch(`${baseUrl}/api/confirmations/${occId}/confirm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ total_payable: 1, price: 1, status: 'confirmed' }),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.equal(confirmBody.pricing.total_payable, 135, 'Server must compute authoritative price');
    assert.equal(confirmBody.history.total_amount, 135);

    // Repeat confirmation must be rejected with 409 and never duplicate order_history
    const dupRes = await fetch(`${baseUrl}/api/confirmations/${occId}/confirm`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    assert.equal(dupRes.status, 409);

    const history = await scheduleStore.listOrderHistory(userA.user.id);
    assert.equal(history.length, 1);
  } finally {
    server.close();
  }
});

test('Phase 08: Secret redaction, payment masking, sanitize helpers, and migrations 001–014', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const readyRes = await fetch(`${baseUrl}/api/health/ready`);
    const readyText = await readyRes.text();
    assert.equal(readyRes.status, 200);
    assert.ok(!readyText.includes('demo-db.json'), 'Must not leak host filesystem path');
    assert.ok(!readyText.includes('GEMINI_API_KEY'));
    assert.ok(!readyText.includes('stack'));

    assert.equal(maskPaymentIdentifier('4111-2222-3333-4444'), '****4444');
    assert.equal(sanitizeText('Hello\u0000\u001FWorld'), 'HelloWorld');
    const redacted = redactSensitiveKeys({
      authorization: 'Bearer secret',
      api_key: 'abc',
      nested: { password_hash: 'xyz', ok: true },
    });
    assert.equal(redacted.authorization, '[REDACTED]');
    assert.equal(redacted.api_key, '[REDACTED]');
    assert.equal(redacted.nested.password_hash, '[REDACTED]');
    assert.equal(redacted.nested.ok, true);

    const migResult = verifyMigrationsDir();
    assert.equal(migResult.ok, true, migResult.issues.join('; '));
    assert.ok(migResult.count >= 14);
  } finally {
    server.close();
  }
});
