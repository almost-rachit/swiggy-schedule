import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase6-auto-test-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  getAutomationWorkerState,
  runAutomationTick,
  startAutomationWorker,
  stopAutomationWorker,
} from '../src/services/automationWorker.js';
import {
  dispatchNotification,
  isWithinQuietHoursIst,
} from '../src/services/notificationService.js';
import {
  createUserSchedule,
  generateOccurrencesForSchedule,
} from '../src/services/scheduleService.js';
import {
  confirmOccurrence,
  skipOccurrence,
} from '../src/services/confirmationService.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  stopAutomationWorker();
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

async function loginDemo(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
  const data = await res.json();
  return data.access_token;
}

test('Phase 06: runAutomationTick is idempotent (no duplicate occurrences or notifications)', async () => {
  resetDemoState(true);
  await scheduleStore.upsertNotificationPreferences(DEMO_USER_ID, {
    reminder_lead_minutes: 60,
    in_app_enabled: true,
    category_confirmations: true,
    category_holidays: true,
    category_price_alerts: true,
    quiet_hours_enabled: false,
  });

  const { schedule } = await createUserSchedule(
    DEMO_USER_ID,
    {
      title: 'Idempotent Tick Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [1, 2, 3, 4, 5],
      start_date: '2026-12-21',
      timezone: 'Asia/Kolkata',
    },
    { referenceDate: new Date('2026-12-21T05:00:00.000Z') }
  );

  // 11:45 IST (06:15 UTC) = 45m before 12:30 IST cutoff (inside 60m lead window)
  const tickNow = new Date('2026-12-21T06:15:00.000Z');
  await runAutomationTick({ now: tickNow, userId: DEMO_USER_ID, trigger: 'worker' });
  const occsAfterFirst = await scheduleStore.listUserOccurrences(DEMO_USER_ID);
  const notifsAfterFirst = await scheduleStore.listAppNotifications(DEMO_USER_ID);

  assert.ok(occsAfterFirst.length >= 1);
  assert.ok(notifsAfterFirst.length >= 1);
  assert.equal(schedule.id, occsAfterFirst[0].schedule_id);

  // Run second identical tick
  await runAutomationTick({ now: tickNow, userId: DEMO_USER_ID, trigger: 'worker' });
  const occsAfterSecond = await scheduleStore.listUserOccurrences(DEMO_USER_ID);
  const notifsAfterSecond = await scheduleStore.listAppNotifications(DEMO_USER_ID);

  assert.equal(occsAfterSecond.length, occsAfterFirst.length);
  assert.equal(notifsAfterSecond.length, notifsAfterFirst.length);
});

test('Phase 06: Reminder lead time (30/60/90) and IST quiet hours suppression', async () => {
  resetDemoState(true);
  await scheduleStore.upsertNotificationPreferences(DEMO_USER_ID, {
    reminder_lead_minutes: 90,
    in_app_enabled: true,
    category_confirmations: true,
    category_price_alerts: true,
    quiet_hours_enabled: true,
    quiet_hours_start: '22:30',
    quiet_hours_end: '07:00',
  });

  // Verify overnight quiet hours logic in IST
  assert.equal(
    isWithinQuietHoursIst(new Date('2026-12-21T18:00:00.000Z'), {
      quiet_hours_enabled: true,
      quiet_hours_start: '22:30',
      quiet_hours_end: '07:00',
    }),
    true, // 23:30 IST
    '23:30 IST must be inside 22:30-07:00 quiet hours'
  );
  assert.equal(
    isWithinQuietHoursIst(new Date('2026-12-21T06:30:00.000Z'), {
      quiet_hours_enabled: true,
      quiet_hours_start: '22:30',
      quiet_hours_end: '07:00',
    }),
    false, // 12:00 IST
    '12:00 IST must be outside quiet hours'
  );

  // Non-critical price alert suppressed during quiet hours (23:30 IST = 18:00 UTC)
  const quietRes = await dispatchNotification({
    userId: DEMO_USER_ID,
    category: 'price_alert',
    title: 'Quiet Price Drift',
    message: 'Should be suppressed at 23:30 IST',
    dedupeKey: 'quiet-price-1',
    critical: false,
    now: new Date('2026-12-21T18:00:00.000Z'),
  });
  assert.equal(quietRes.dispatched, false);
  assert.equal(quietRes.reason, 'quiet_hours');

  // Critical confirmation alert bypasses quiet hours
  const criticalRes = await dispatchNotification({
    userId: DEMO_USER_ID,
    category: 'reminder',
    title: 'Urgent Cutoff',
    message: 'Must deliver even during quiet hours',
    dedupeKey: 'urgent-reminder-1',
    critical: true,
    now: new Date('2026-12-21T18:00:00.000Z'),
  });
  assert.equal(criticalRes.dispatched, true);

  // 90m lead time sends reminder at 11:10 IST (05:40 UTC) for 13:00 IST lunch (12:30 IST cutoff)
  const { schedule } = await createUserSchedule(
    DEMO_USER_ID,
    {
      title: 'Lead Time Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [1],
      start_date: '2026-12-21',
      timezone: 'Asia/Kolkata',
    },
    { referenceDate: new Date('2026-12-21T05:00:00.000Z') }
  );
  await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  // 90m before 12:50 IST cutoff = 11:20 IST (05:50 UTC).
  // At 11:10 IST (05:40 UTC, 100m out): must NOT send yet.
  await runAutomationTick({
    now: new Date('2026-12-21T05:40:00.000Z'),
    userId: DEMO_USER_ID,
  });
  let inbox = await scheduleStore.listAppNotifications(DEMO_USER_ID);
  assert.ok(!inbox.some((n) => n.category === 'reminder' && n.dedupe_key.includes(':90')));

  // At 11:25 IST (05:55 UTC, 85m out — inside 90m lead window): MUST send!
  await runAutomationTick({
    now: new Date('2026-12-21T05:55:00.000Z'),
    userId: DEMO_USER_ID,
  });
  inbox = await scheduleStore.listAppNotifications(DEMO_USER_ID);
  assert.ok(inbox.some((n) => n.category === 'reminder' && n.dedupe_key.includes(':90')));
});

test('Phase 06: Overdue occurrences expire while confirmed and skipped rows remain protected', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(
    DEMO_USER_ID,
    {
      title: 'Expiry Protection Schedule',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [1, 2, 3],
      start_date: '2026-12-21',
      timezone: 'Asia/Kolkata',
    },
    { referenceDate: new Date('2026-12-21T05:00:00.000Z') }
  );

  const occs = (await scheduleStore.listUserOccurrences(DEMO_USER_ID))
    .filter((o) => o.schedule_id === schedule.id)
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
    .slice(0, 3);
  assert.equal(occs.length, 3);

  // Confirm Mon, Skip Tue, leave Wed pending
  await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
    now: new Date('2026-12-21T06:50:00.000Z'),
  });
  await skipOccurrence(DEMO_USER_ID, occs[1].id, {
    now: new Date('2026-12-22T06:50:00.000Z'),
  });

  // Run automation tick past Wed deadline (2026-12-24 00:00 UTC)
  await runAutomationTick({
    now: new Date('2026-12-24T00:00:00.000Z'),
    userId: DEMO_USER_ID,
  });

  const mon = await scheduleStore.getOccurrenceById(occs[0].id, DEMO_USER_ID);
  const tue = await scheduleStore.getOccurrenceById(occs[1].id, DEMO_USER_ID);
  const wed = await scheduleStore.getOccurrenceById(occs[2].id, DEMO_USER_ID);

  assert.equal(mon.status, 'confirmed', 'Confirmed order must never expire');
  assert.equal(tue.status, 'skipped', 'Skipped meal must remain skipped');
  assert.equal(wed.status, 'expired', 'Overdue pending meal must expire');

  const inbox = await scheduleStore.listAppNotifications(DEMO_USER_ID);
  assert.ok(
    inbox.some((n) => n.category === 'missed' && n.occurrence_id === occs[2].id),
    'Missed notification must be emitted for expired occurrence'
  );
});

test('Phase 06: Notification CRUD, preferences API, automation status, and clean worker teardown', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const token = await loginDemo(baseUrl);
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    // 1. Update notification preferences
    const putPrefsRes = await fetch(`${baseUrl}/api/notifications/preferences`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        in_app_enabled: true,
        browser_push_enabled: false,
        reminder_lead_minutes: 60,
        category_confirmations: true,
        category_missed: true,
        category_price_alerts: false,
        category_holidays: true,
        quiet_hours_enabled: true,
        quiet_hours_start: '23:00',
        quiet_hours_end: '06:30',
      }),
    });
    assert.equal(putPrefsRes.status, 200);
    const putPrefsData = await putPrefsRes.json();
    assert.equal(putPrefsData.preferences.reminder_lead_minutes, 60);
    assert.equal(putPrefsData.preferences.category_price_alerts, false);

    // Invalid lead time rejected
    const badPrefsRes = await fetch(`${baseUrl}/api/notifications/preferences`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ reminder_lead_minutes: 45 }),
    });
    assert.equal(badPrefsRes.status, 400);

    // 2. Seed two notifications (daytime IST, outside quiet hours)
    const daytimeNow = new Date('2026-12-21T06:00:00.000Z');
    const n1 = await dispatchNotification({
      userId: DEMO_USER_ID,
      category: 'reminder',
      title: 'Test Reminder 1',
      message: 'First reminder',
      dedupeKey: 'crud-1',
      now: daytimeNow,
    });
    const n2 = await dispatchNotification({
      userId: DEMO_USER_ID,
      category: 'holiday',
      title: 'Test Holiday 2',
      message: 'Second notice',
      dedupeKey: 'crud-2',
      now: daytimeNow,
    });
    assert.equal(n1.dispatched, true);
    assert.equal(n2.dispatched, true);

    // List & unread count
    const listRes = await fetch(`${baseUrl}/api/notifications`, { headers });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.unread_count, 2);
    assert.equal(listData.notifications.length, 2);

    // Mark one read
    const readOneRes = await fetch(
      `${baseUrl}/api/notifications/${n1.notification.id}/read`,
      { method: 'POST', headers }
    );
    assert.equal(readOneRes.status, 200);
    const readOneData = await readOneRes.json();
    assert.equal(readOneData.unread_count, 1);

    // Mark all read
    const readAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
      method: 'POST',
      headers,
    });
    assert.equal(readAllRes.status, 200);
    const readAllData = await readAllRes.json();
    assert.equal(readAllData.unread_count, 0);

    // Dismiss one
    const delRes = await fetch(`${baseUrl}/api/notifications/${n1.notification.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delRes.status, 200);
    const afterDelList = await (await fetch(`${baseUrl}/api/notifications`, { headers })).json();
    assert.equal(afterDelList.notifications.length, 1);

    // 3. Automation run-now & status telemetry
    const runRes = await fetch(`${baseUrl}/api/automation/run-now`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    assert.equal(runRes.status, 200);
    const runData = await runRes.json();
    assert.equal(runData.result.trigger, 'manual');

    const statusRes = await fetch(`${baseUrl}/api/automation/status`, { headers });
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.ok(statusData.worker.last_run_at);
    assert.ok(Array.isArray(statusData.recent_logs) && statusData.recent_logs.length >= 1);

    // 4. Worker start / stop leaves no open timer
    startAutomationWorker(60000);
    assert.equal(getAutomationWorkerState().running, true);
    stopAutomationWorker();
    assert.equal(getAutomationWorkerState().running, false);
  } finally {
    stopAutomationWorker();
    server.close();
  }
});
