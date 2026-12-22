import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-reschedule-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { scheduleStore } = await import('../src/db/scheduleStore.js');

async function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function login(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return { token: data.access_token || data.token, user: data.user };
}

test('PATCH /api/occurrences/:id/reschedule enforces 401 and anti-IDOR', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const unauth = await fetch(
      `${baseUrl}/api/occurrences/00000000-0000-4000-8000-000000000001/reschedule`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: '2026-12-25', time: '14:00' }),
      }
    );
    assert.equal(unauth.status, 401);

    // Register a second user and verify they cannot reschedule Demo Student's occurrence
    const { token: demoToken } = await login(baseUrl, 'demo@swiggy-scheduled.local', 'demo1234');
    const demoHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${demoToken}` };
    const scheds = await (await fetch(`${baseUrl}/api/schedules`, { headers: demoHeaders })).json();
    for (const s of scheds.schedules) {
      await fetch(`${baseUrl}/api/schedules/${s.id}/generate`, { method: 'POST', headers: demoHeaders });
    }
    const confs = await (await fetch(`${baseUrl}/api/confirmations`, { headers: demoHeaders })).json();
    const target = confs.confirmations[0];
    assert.ok(target);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Other Student',
        email: 'other-reschedule@example.com',
        password: 'password123',
      }),
    });
    assert.equal(regRes.status, 201);
    const otherData = await regRes.json();
    const otherToken = otherData.access_token || otherData.token;

    const idorRes = await fetch(`${baseUrl}/api/occurrences/${target.id}/reschedule`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherToken}`,
      },
      body: JSON.stringify({ date: target.scheduled_date, time: '14:30' }),
    });
    assert.equal(idorRes.status, 404);
  } finally {
    server.close();
  }
});

test('PATCH /api/occurrences/:id/reschedule moves meal, checks 60m conflicts, and blocks past dates', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const { token, user } = await login(baseUrl, 'demo@swiggy-scheduled.local', 'demo1234');
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const confs = await (await fetch(`${baseUrl}/api/confirmations`, { headers })).json();
    const sorted = confs.confirmations
      .filter((c) => c.status === 'pending_confirmation')
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    assert.ok(sorted.length >= 2);

    const first = sorted[0];
    const second = sorted[1];

    // Past date rejected cleanly
    const pastRes = await fetch(`${baseUrl}/api/occurrences/${first.id}/reschedule`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ date: '2025-01-01', time: '13:00' }),
    });
    assert.equal(pastRes.status, 400);

    // Conflict check: moving `first` onto `second`'s date & exact time returns 409 + suggestedFreeTime
    const secondTime = String(second.preferred_time || '13:00').slice(0, 5);
    const conflictRes = await fetch(`${baseUrl}/api/occurrences/${first.id}/reschedule`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        date: second.scheduled_date,
        time: secondTime,
        meal_type: second.meal_type,
      }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = await conflictRes.json();
    assert.ok(conflictBody.details?.suggestedFreeTime, 'Expected suggestedFreeTime in 409 response');

    // Valid reschedule to the suggested free time succeeds and persists
    const moveRes = await fetch(`${baseUrl}/api/occurrences/${first.id}/reschedule`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        date: second.scheduled_date,
        time: conflictBody.details.suggestedFreeTime,
        meal_type: second.meal_type,
      }),
    });
    assert.equal(moveRes.status, 200);
    const moveBody = await moveRes.json();
    assert.equal(moveBody.occurrence.scheduled_date, second.scheduled_date);
    assert.equal(
      String(moveBody.occurrence.preferred_time).slice(0, 5),
      conflictBody.details.suggestedFreeTime
    );
    assert.equal(moveBody.occurrence.is_rescheduled, true);

    // Expired/missed occurrence cannot be rescheduled
    await scheduleStore.updateOccurrence(first.id, { status: 'expired' });
    const expRes = await fetch(`${baseUrl}/api/occurrences/${first.id}/reschedule`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ date: second.scheduled_date, time: '15:00' }),
    });
    assert.equal(expRes.status, 400);
    const persisted = await scheduleStore.getOccurrenceById(first.id, user.id);
    assert.equal(persisted.status, 'expired');
  } finally {
    server.close();
  }
});
