import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase8-test-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { runAutomationCycle } from '../src/services/automationWorker.js';
import { approveAlternative, confirmOccurrence, skipOccurrence } from '../src/services/confirmationService.js';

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

async function loginDemo() {
  const res = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' }).then((r) => r.json());
  return {
    user: res.user,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${res.access_token}`,
    },
  };
}

test('Phase 8: Full autonomous lifecycle (prepare -60m -> push -30m -> confirm -> simulated order) & 410 push cleanup', async () => {
  resetDemoState(true);
  const { user, headers } = await loginDemo();

  // Register two push subscriptions (one valid, one returning 410 Gone)
  const subValid = {
    endpoint: 'https://push.example.test/valid-device',
    keys: { p256dh: 'test-p256dh-1', auth: 'test-auth-1' },
  };
  const subGone = {
    endpoint: 'https://push.example.test/gone-device',
    keys: { p256dh: 'test-p256dh-2', auth: 'test-auth-2' },
  };

  const s1 = await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify(subValid),
  });
  assert.equal(s1.status, 201);
  const s2 = await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify(subGone),
  });
  assert.equal(s2.status, 201);

  // Create AI lunch schedule for Tuesday (weekday 2) at 13:00 IST
  // 2026-12-01 is Tuesday. 13:00 IST = 07:30 UTC
  // prepare_at = 12:00 IST (06:30 UTC), notify_at = 12:30 IST (07:00 UTC), deadline = 12:50 IST (07:20 UTC)
  const createRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Tuesday AI Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'ai',
      payment_method: 'upi',
      weekdays: [2],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(createRes.status, 201);

  const deliveredEvents = [];
  const mockWebPush = {
    async sendNotification(sub, payloadStr) {
      if (sub.endpoint === subGone.endpoint) {
        const err = new Error('Gone');
        err.statusCode = 410;
        throw err;
      }
      deliveredEvents.push(JSON.parse(payloadStr));
    },
  };

  // 1. At 12:05 IST (06:35 UTC): prepare_at passed -> CART_PREPARED + recommendation_ready push
  const tPrepare = new Date('2026-12-01T06:35:00.000Z');
  const cycle1 = await runAutomationCycle({
    now: tPrepare,
    userId: user.id,
    webPushOverride: mockWebPush,
  });
  assert.equal(cycle1.skipped, false);
  assert.ok(cycle1.prepared >= 1);
  assert.ok(deliveredEvents.some((e) => e.event === 'recommendation_ready'));

  // 410 Gone subscription should have been automatically deactivated
  const activeSubs = await scheduleStore.listUserPushSubscriptions(user.id, { activeOnly: true });
  assert.equal(activeSubs.length, 1);
  assert.equal(activeSubs[0].endpoint, subValid.endpoint);

  const occsAfterPrep = await scheduleStore.listUserOccurrences(user.id);
  const tuesdayOcc = occsAfterPrep.find((o) => o.scheduled_date === '2026-12-01');
  assert.ok(tuesdayOcc);
  assert.equal(tuesdayOcc.lifecycle_stage, 'CART_PREPARED');
  assert.ok(tuesdayOcc.cart_snapshot);
  assert.equal(tuesdayOcc.cart_snapshot.is_simulated, true);

  // 2. At 12:36 IST (07:06 UTC): notify_at passed AND within 15m of 12:50 cutoff -> PENDING_CONFIRMATION + confirmation_required + deadline_approaching
  const tNotify = new Date('2026-12-01T07:06:00.000Z');
  const cycle2 = await runAutomationCycle({
    now: tNotify,
    userId: user.id,
    webPushOverride: mockWebPush,
  });
  assert.ok(cycle2.notifications.push_sent >= 1);
  assert.ok(cycle2.notifications.reminder_sent >= 1);
  assert.ok(deliveredEvents.some((e) => e.event === 'confirmation_required'));
  assert.ok(deliveredEvents.some((e) => e.event === 'deadline_approaching'));

  // 3. Explicit user confirmation -> simulated order completed
  const confirmedRes = await confirmOccurrence(user.id, tuesdayOcc.id, { now: tNotify });
  assert.equal(confirmedRes.status, 'confirmed');
  assert.equal(confirmedRes.is_simulated, true);

  const occFinal = await scheduleStore.getOccurrenceById(tuesdayOcc.id, user.id);
  assert.equal(occFinal.lifecycle_stage, 'SIMULATED_COMPLETED');

  // Check automation status API
  const statusRes = await fetch(`${baseUrl}/automation/status`, { headers });
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.push.active_subscriptions, 1);
  assert.ok(statusJson.recent_jobs.length >= 1);
});

test('Phase 8: Missing confirmation expires occurrence (NEVER auto-purchases), Skip & Unavailable alternative flows', async () => {
  resetDemoState(true);
  const { user, headers } = await loginDemo();

  const catRes = await fetch(`${baseUrl}/catalogue`, { headers }).then((r) => r.json());
  const firstItem = catRes.food_items[0];
  assert.ok(firstItem);

  // Create Fixed schedule for Wednesday (weekday 3: 2026-12-02) at 13:00 IST
  const schedRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Wed Fixed Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: firstItem.id,
      payment_method: 'cod',
      weekdays: [3],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(schedRes.status, 201);

  // Generate & prepare before 12:50 IST cutoff (2026-12-02T06:40:00Z = 12:10 IST)
  await runAutomationCycle({
    now: new Date('2026-12-02T06:40:00.000Z'),
    userId: user.id,
  });

  // Advance past 12:50 IST cutoff (07:25 UTC = 12:55 IST) WITHOUT user confirmation
  const deliveredEvents = [];
  const mockWebPush = {
    async sendNotification(_sub, payloadStr) {
      deliveredEvents.push(JSON.parse(payloadStr));
    },
  };
  await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      endpoint: 'https://push.example.test/expiry-check',
      keys: { p256dh: 'k1', auth: 'a1' },
    }),
  });

  const cycleExpired = await runAutomationCycle({
    now: new Date('2026-12-02T07:25:00.000Z'),
    userId: user.id,
    webPushOverride: mockWebPush,
  });
  assert.ok(cycleExpired.expired >= 1);
  assert.ok(deliveredEvents.some((e) => e.event === 'order_expired'));

  const occs = await scheduleStore.listUserOccurrences(user.id);
  const wedOcc = occs.find((o) => o.scheduled_date === '2026-12-02');
  assert.equal(wedOcc.status, 'expired');
  assert.equal(wedOcc.lifecycle_stage, 'EXPIRED');

  // Ensure order history recorded expired with 0 amount, NEVER confirmed
  const history = await scheduleStore.listOrderHistory(user.id);
  const wedHist = history.find((h) => h.scheduled_order_id === wedOcc.id);
  assert.equal(wedHist.order_status, 'expired');
  assert.equal(wedHist.total_amount, 0);
});

test('Phase 8: Unavailable food triggers alternative_required push; explicit approval completes simulated order', async () => {
  resetDemoState(true);
  const { user, headers } = await loginDemo();
  const catRes = await fetch(`${baseUrl}/catalogue`, { headers }).then((r) => r.json());
  const firstItem = catRes.food_items[0];

  await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Thu Fixed Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: firstItem.id,
      weekdays: [4],
      timezone: 'Asia/Kolkata',
    }),
  });

  // 2026-12-03 is Thursday. Generate at 11:00 IST (05:30 UTC), then make item unavailable before prepare_at (12:00 IST)
  await runAutomationCycle({
    now: new Date('2026-12-03T05:30:00.000Z'),
    userId: user.id,
  });
  await scheduleStore.setFoodAvailability(firstItem.id, false);

  await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      endpoint: 'https://push.example.test/alt-check',
      keys: { p256dh: 'k1', auth: 'a1' },
    }),
  });
  const events = [];
  const mockWebPush = {
    async sendNotification(_sub, payloadStr) {
      events.push(JSON.parse(payloadStr));
    },
  };

  await runAutomationCycle({
    now: new Date('2026-12-03T06:35:00.000Z'),
    userId: user.id,
    webPushOverride: mockWebPush,
  });

  const occs = await scheduleStore.listUserOccurrences(user.id);
  const thuOcc = occs.find((o) => o.scheduled_date === '2026-12-03');
  assert.equal(thuOcc.status, 'unavailable');
  assert.equal(thuOcc.lifecycle_stage, 'UNAVAILABLE');
  assert.ok(thuOcc.alternative_food_item_id);
  assert.ok(events.some((e) => e.event === 'alternative_required'));

  const approved = await approveAlternative(user.id, thuOcc.id, {
    now: new Date('2026-12-03T06:40:00.000Z'),
  });
  assert.equal(approved.status, 'confirmed');
  assert.equal(approved.is_simulated, true);
});

test('Phase 8: Concurrent worker calls, restart recovery, bounded retries, skip terminal state, & user isolation', async () => {
  resetDemoState(true);
  const { user, headers } = await loginDemo();
  const catRes = await fetch(`${baseUrl}/catalogue`, { headers }).then((r) => r.json());
  const firstItem = catRes.food_items[0];

  await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Fri Fixed Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: firstItem.id,
      weekdays: [5],
      timezone: 'Asia/Kolkata',
    }),
  });

  // Concurrent cycles at 2026-12-04T06:35:00Z (Friday 12:05 IST)
  const [r1, r2] = await Promise.all([
    runAutomationCycle({ now: new Date('2026-12-04T06:35:00.000Z'), userId: user.id }),
    runAutomationCycle({ now: new Date('2026-12-04T06:35:00.000Z'), userId: user.id }),
  ]);
  // One runs, the second is safely skipped by cycleInFlight lock
  assert.equal(r1.skipped !== r2.skipped, true);

  const occs = await scheduleStore.listUserOccurrences(user.id);
  const friOcc = occs.find((o) => o.scheduled_date === '2026-12-04');
  assert.ok(friOcc);

  // Simulate confirmed order failing execution then recovering on restart
  await scheduleStore.updateOccurrence(friOcc.id, {
    status: 'confirmed',
    lifecycle_stage: 'CONFIRMED',
    confirmed_at: '2026-12-04T06:40:00.000Z',
  });

  const failCycle = await runAutomationCycle({
    now: new Date('2026-12-04T07:22:00.000Z'),
    userId: user.id,
    forceExecutionError: true,
  });
  assert.equal(failCycle.execution_failed, 1);

  const failedOcc = await scheduleStore.getOccurrenceById(friOcc.id, user.id);
  assert.equal(failedOcc.lifecycle_stage, 'EXECUTION_FAILED');
  assert.equal(failedOcc.execution_attempts, 1);

  // Simulate process restart by reloading demo-db from disk
  setDemoDbPath(tempDemoDb);

  // After backoff (>30s), retry succeeds
  const recoverCycle = await runAutomationCycle({
    now: new Date('2026-12-04T07:23:00.000Z'),
    userId: user.id,
    forceExecutionError: false,
  });
  assert.equal(recoverCycle.executed, 1);

  const recoveredOcc = await scheduleStore.getOccurrenceById(friOcc.id, user.id);
  assert.equal(recoveredOcc.lifecycle_stage, 'SIMULATED_COMPLETED');

  // Verify user isolation: User B cannot see User A's push subscriptions or automation jobs
  const regB = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'User B',
      email: `userb-${Date.now()}@example.com`,
      password: 'Password123!',
    }),
  }).then((r) => r.json());
  const headersB = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${regB.access_token}`,
  };

  await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      endpoint: 'https://push.example.test/user-a-only',
      keys: { p256dh: 'p1', auth: 'a1' },
    }),
  });

  const subsB = await fetch(`${baseUrl}/push/subscriptions`, { headers: headersB }).then((r) =>
    r.json()
  );
  assert.equal(subsB.subscriptions.length, 0);

  const jobsB = await fetch(`${baseUrl}/automation/jobs`, { headers: headersB }).then((r) =>
    r.json()
  );
  assert.equal(jobsB.jobs.length, 0);

  // Verify skip is terminal
  const skipRes = await skipOccurrence(user.id, friOcc.id).catch((e) => e);
  assert.ok(skipRes instanceof Error);
});

test('Phase 8.2: Rich confirmation push payload includes meal details, Confirm/Skip actions, and duplicate/expired action guards', async () => {
  resetDemoState(true);
  const { user, headers } = await loginDemo();
  const catRes = await fetch(`${baseUrl}/catalogue`, { headers }).then((r) => r.json());
  const firstItem = catRes.food_items[0];

  await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Tue Interactive Push Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: firstItem.id,
      payment_method: 'upi',
      weekdays: [2],
      timezone: 'Asia/Kolkata',
    }),
  });

  await fetch(`${baseUrl}/push/subscribe`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      endpoint: 'https://push.example.test/interactive-actions',
      keys: { p256dh: 'p1', auth: 'a1' },
    }),
  });

  const delivered = [];
  const mockWebPush = {
    async sendNotification(_sub, payloadStr) {
      delivered.push(JSON.parse(payloadStr));
    },
  };

  // At 12:35 IST on Tuesday 2026-12-01 (07:05 UTC)
  await runAutomationCycle({
    now: new Date('2026-12-01T07:05:00.000Z'),
    userId: user.id,
    webPushOverride: mockWebPush,
  });

  const confirmPush = delivered.find((p) => p.event === 'confirmation_required');
  assert.ok(confirmPush, 'confirmation_required push must be sent');
  assert.equal(confirmPush.title, 'Swiggy Scheduled Meals');
  assert.ok(confirmPush.body.includes('Your meal is waiting for confirmation!'));
  assert.ok(confirmPush.body.includes(firstItem.name));
  assert.ok(confirmPush.body.includes(firstItem.restaurant_name));
  assert.ok(confirmPush.body.includes('2026-12-01'));
  assert.ok(confirmPush.body.includes('13:00'));
  assert.deepEqual(confirmPush.actions, [
    { action: 'confirm', title: 'Confirm' },
    { action: 'skip', title: 'Skip' },
  ]);
  assert.equal(confirmPush.url, `/confirmations?occurrenceId=${confirmPush.occurrence_id}`);

  // Confirm via HTTP API on a future occurrence + duplicate confirm guard (409)
  const scheds = await scheduleStore.listSchedules(user.id);
  const occFuture = await scheduleStore.createOccurrenceIdempotent({
    schedule_id: scheds[0].id,
    scheduled_date: '2099-01-07',
    food_item_id: firstItem.id,
    confirmation_deadline: '2099-01-07T07:20:00.000Z',
    preferred_delivery_at: '2099-01-07T07:30:00.000Z',
    prepare_at: '2099-01-07T06:30:00.000Z',
    order_processing_at: '2099-01-07T07:20:00.000Z',
  });
  const c1 = await fetch(`${baseUrl}/confirmations/${occFuture.occurrence.id}/confirm`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(c1.status, 200);
  const c2 = await fetch(`${baseUrl}/confirmations/${occFuture.occurrence.id}/confirm`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(c2.status, 409);

  // Create a second occurrence to test Skip + duplicate Skip (409)
  const occSkip = await scheduleStore.createOccurrenceIdempotent({
    schedule_id: scheds[0].id,
    scheduled_date: '2099-01-05',
    food_item_id: firstItem.id,
    confirmation_deadline: '2099-01-05T07:20:00.000Z',
    preferred_delivery_at: '2099-01-05T07:30:00.000Z',
    prepare_at: '2099-01-05T06:30:00.000Z',
    order_processing_at: '2099-01-05T07:20:00.000Z',
  });
  const s1 = await fetch(`${baseUrl}/confirmations/${occSkip.occurrence.id}/skip`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(s1.status, 200);
  const s2 = await fetch(`${baseUrl}/confirmations/${occSkip.occurrence.id}/skip`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(s2.status, 409);

  // Create an expired occurrence and verify Skip is rejected (400)
  const occExp = await scheduleStore.createOccurrenceIdempotent({
    schedule_id: scheds[0].id,
    scheduled_date: '2020-01-05',
    food_item_id: firstItem.id,
    confirmation_deadline: '2020-01-05T07:20:00.000Z',
    preferred_delivery_at: '2020-01-05T07:30:00.000Z',
    prepare_at: '2020-01-05T06:30:00.000Z',
    order_processing_at: '2020-01-05T07:20:00.000Z',
  });
  const sExp = await fetch(`${baseUrl}/confirmations/${occExp.occurrence.id}/skip`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  assert.equal(sExp.status, 400);
});

test('Phase 9.2: Push subscription upsert/deactivation and all Migration 008 job types + retrying status', async () => {
  resetDemoState(true);
  const { user } = await loginDemo();

  // 1. Create subscription, upsert same (user_id, endpoint), deactivate, and re-upsert
  const endpoint = 'https://push.example.test/upsert-conflict-check';
  const created = await scheduleStore.savePushSubscription(user.id, {
    endpoint,
    keys: { p256dh: 'key-v1', auth: 'auth-v1' },
  });
  assert.equal(created.is_active, true);
  assert.equal(created.active, true);

  const deactivated = await scheduleStore.deactivatePushSubscription(user.id, endpoint);
  assert.equal(deactivated.is_active, false);
  assert.equal(deactivated.active, false);

  const reactivated = await scheduleStore.savePushSubscription(user.id, {
    endpoint,
    keys: { p256dh: 'key-v2', auth: 'auth-v2' },
  });
  assert.equal(reactivated.is_active, true);
  assert.equal(reactivated.active, true);
  assert.equal(reactivated.p256dh, 'key-v2');

  const allActive = await scheduleStore.listUserPushSubscriptions(user.id, { activeOnly: true });
  assert.equal(allActive.filter((s) => s.endpoint === endpoint).length, 1);

  // 2. Verify all supported Migration 008 job_types and retrying status + idempotency
  const supportedJobTypes = [
    'generate_occurrence',
    'generate_occurrences',
    'prepare_cart',
    'send_notification',
    'notify_confirmation',
    'deadline_approaching',
    'expire_occurrence',
    'execute_simulated_order',
  ];

  for (const jt of supportedJobTypes) {
    const key = `compat:${jt}:${user.id}`;
    const res1 = await scheduleStore.upsertAutomationJobIdempotent({
      user_id: user.id,
      job_type: jt,
      idempotency_key: key,
      status: jt === 'execute_simulated_order' ? 'retrying' : 'completed',
    });
    assert.equal(res1.created, true);
    assert.equal(res1.job.job_type, jt);

    const res2 = await scheduleStore.upsertAutomationJobIdempotent({
      user_id: user.id,
      job_type: jt,
      idempotency_key: key,
      status: 'completed',
    });
    assert.equal(res2.created, false);
    assert.equal(res2.job.id, res1.job.id);
  }
});
