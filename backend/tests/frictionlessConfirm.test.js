import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-confirm-all-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { scheduleStore } = await import('../src/db/scheduleStore.js');
const { formatDeadlineMeta } = await import('../src/services/confirmationService.js');
const { runAutomationTick } = await import('../src/services/automationWorker.js');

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

test('formatDeadlineMeta classifies normal, soon, and urgent accurately', () => {
  const now = new Date('2026-12-22T06:00:00Z'); // 11:30 AM IST

  const normal = formatDeadlineMeta('2026-12-22T08:00:00Z', 'pending_confirmation', now);
  assert.equal(normal.deadline_urgency, 'normal');
  assert.equal(normal.minutes_until_deadline, 120);
  assert.ok(normal.confirm_by_ist.includes('1:30'));

  const soon = formatDeadlineMeta('2026-12-22T06:45:00Z', 'pending_confirmation', now);
  assert.equal(soon.deadline_urgency, 'soon');
  assert.equal(soon.minutes_until_deadline, 45);

  const urgent = formatDeadlineMeta('2026-12-22T06:10:00Z', 'pending_confirmation', now);
  assert.equal(urgent.deadline_urgency, 'urgent');
  assert.equal(urgent.minutes_until_deadline, 10);

  const resolved = formatDeadlineMeta('2026-12-22T06:10:00Z', 'confirmed', now);
  assert.equal(resolved.deadline_urgency, 'normal');
  assert.equal(resolved.minutes_until_deadline, null);
});

test('POST /api/confirmations/confirm-all confirms valid meals, enforces anti-IDOR, skips bad items', async () => {
  const { server, baseUrl } = await startServer();
  try {
    // Unauthenticated returns 401
    const unauth = await fetch(`${baseUrl}/api/confirmations/confirm-all`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const { token, user } = await login(baseUrl, 'demo@swiggy-scheduled.local', 'demo1234');
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // Generate occurrences for seeded schedules (demo-db starts with empty scheduled_orders)
    const schedsInitRes = await fetch(`${baseUrl}/api/schedules`, { headers });
    const schedsInitBody = await schedsInitRes.json();
    for (const s of schedsInitBody.schedules) {
      await fetch(`${baseUrl}/api/schedules/${s.id}/generate`, { method: 'POST', headers });
    }

    // Confirm we have seeded pending occurrences with deadline metadata
    const listRes = await fetch(`${baseUrl}/api/confirmations`, { headers });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    const pending = listBody.confirmations.filter((c) => c.status === 'pending_confirmation');
    assert.ok(pending.length >= 2, 'Expected at least 2 pending occurrences');
    assert.ok(pending[0].confirm_by_ist, 'Expected confirm_by_ist');
    assert.ok(['normal', 'soon', 'urgent'].includes(pending[0].deadline_urgency));

    // Request confirming first 2 valid IDs + 1 fake/foreign ID
    const targetIds = [pending[0].id, pending[1].id, '00000000-0000-4000-8000-999999999999'];
    const bulkRes = await fetch(`${baseUrl}/api/confirmations/confirm-all`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ occurrenceIds: targetIds }),
    });
    assert.equal(bulkRes.status, 200);
    const bulkBody = await bulkRes.json();
    assert.equal(bulkBody.confirmedCount, 2);
    assert.equal(bulkBody.confirmedIds.length, 2);
    assert.equal(bulkBody.skipped.length, 1);
    assert.equal(bulkBody.skipped[0].id, '00000000-0000-4000-8000-999999999999');

    // Verify confirmed_via persisted as 'bulk' and total_amount is server-authoritative
    const occ0 = await scheduleStore.getOccurrenceById(pending[0].id, user.id);
    assert.equal(occ0.status, 'confirmed');
    assert.equal(occ0.confirmed_via, 'bulk');
    assert.ok(Number(occ0.total_amount) > 0);
  } finally {
    server.close();
  }
});

test('Opt-in auto_confirm toggles via PATCH and auto-confirms valid meal inside window', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const { token, user } = await login(baseUrl, 'demo@swiggy-scheduled.local', 'demo1234');
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const schedsRes = await fetch(`${baseUrl}/api/schedules`, { headers });
    const schedsBody = await schedsRes.json();
    const firstSched = schedsBody.schedules[0];
    assert.ok(firstSched);
    assert.equal(firstSched.auto_confirm, false, 'auto_confirm must default to false');

    // Enable auto_confirm via PATCH endpoint
    const patchRes = await fetch(`${baseUrl}/api/schedules/${firstSched.id}/auto-confirm`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ auto_confirm: true }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody = await patchRes.json();
    const updatedSched = patchBody.schedule || patchBody;
    assert.equal(updatedSched.auto_confirm, true);

    // Find a pending occurrence belonging to this schedule
    const occs = await scheduleStore.listUserOccurrences(user.id);
    const targetOcc = occs.find(
      (o) => o.schedule_id === firstSched.id && o.status === 'pending_confirmation'
    );
    assert.ok(targetOcc, 'Expected a pending occurrence on first schedule');

    // Run automation tick 15 minutes before its deadline
    const deadlineMs = new Date(targetOcc.confirmation_deadline).getTime();
    const withinWindowNow = new Date(deadlineMs - 15 * 60 * 1000);
    await runAutomationTick({ now: withinWindowNow, userId: user.id });

    const refreshed = await scheduleStore.getOccurrenceById(targetOcc.id, user.id);
    assert.equal(refreshed.status, 'confirmed', 'Should auto-confirm valid meal inside window');
    assert.equal(refreshed.confirmed_via, 'auto');

    // Verify notification emitted with zero em-dashes
    const notifs = await scheduleStore.listAppNotifications(user.id);
    const autoNotif = notifs.find((n) => n.title === 'Auto-confirmed');
    assert.ok(autoNotif, 'Expected Auto-confirmed notification');
    assert.ok(!autoNotif.message.includes('—'));
  } finally {
    server.close();
  }
});
