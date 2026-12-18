import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase5-test-${Date.now()}.json`);

import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  createUserSchedule,
  generateOccurrencesForSchedule,
  ValidationError,
} from '../src/services/scheduleService.js';
import { processDueNotifications } from '../src/services/notificationService.js';
import {
  approveAlternative,
  confirmOccurrence,
  skipOccurrence,
} from '../src/services/confirmationService.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

test('Notification timing (30m before delivery) and duplicate notification prevention', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Lunch Timing Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21', // Monday
    daysAhead: 1,
  });
  assert.equal(occs.length, 1);

  // Idempotency: attempting to create another notification for same occurrence returns existing
  const dupNotif = await scheduleStore.createNotificationIdempotent({
    user_id: DEMO_USER_ID,
    scheduled_order_id: occs[0].id,
    notify_at: '2026-12-21T07:00:00.000Z',
    expires_at: '2026-12-21T07:20:00.000Z',
  });
  assert.equal(dupNotif.created, false);

  // Before 12:30 IST (06:55 UTC): notification stays pending
  await processDueNotifications({
    now: new Date('2026-12-21T06:55:00.000Z'),
    userId: DEMO_USER_ID,
  });
  let notifs = await scheduleStore.listNotifications({ userId: DEMO_USER_ID });
  assert.equal(notifs.length, 1);
  assert.equal(notifs[0].status, 'pending');

  // At 12:30 IST (07:00 UTC): notification transitions to sent
  await processDueNotifications({
    now: new Date('2026-12-21T07:00:00.000Z'),
    userId: DEMO_USER_ID,
  });
  notifs = await scheduleStore.listNotifications({ userId: DEMO_USER_ID });
  assert.equal(notifs[0].status, 'sent');
});

test('Confirming one occurrence does not modify future occurrences; Skip and Expire work', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Mon/Wed/Fri Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1, 3, 5],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21', // Mon, Wed, Fri
    daysAhead: 7,
  });
  assert.equal(occs.length, 3);

  // Confirm Monday before deadline
  const confRes = await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
    now: new Date('2026-12-21T07:05:00.000Z'),
  });
  assert.equal(confRes.status, 'confirmed');
  assert.equal(confRes.is_simulated, true);

  // Skip Wednesday
  const skipRes = await skipOccurrence(DEMO_USER_ID, occs[1].id);
  assert.equal(skipRes.status, 'skipped');

  // Friday remains untouched (pending_confirmation)
  const friday = await scheduleStore.getOccurrenceById(occs[2].id, DEMO_USER_ID);
  assert.equal(friday.status, 'pending_confirmation');

  // Expire Friday if no response past 12:50 IST (07:25 UTC on 2026-12-25)
  await processDueNotifications({
    now: new Date('2026-12-25T07:25:00.000Z'),
    userId: DEMO_USER_ID,
  });
  const fridayExpired = await scheduleStore.getOccurrenceById(occs[2].id, DEMO_USER_ID);
  assert.equal(fridayExpired.status, 'expired');

  const history = await scheduleStore.listOrderHistory(DEMO_USER_ID);
  assert.equal(history.length, 3);
  const fridayHist = history.find((h) => h.scheduled_order_id === occs[2].id);
  assert.equal(fridayHist.order_status, 'expired');
  assert.equal(fridayHist.total_amount, 0);
});

test('Unavailable item handling requires explicit alternative approval', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Unavailable Fallback Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const [occ] = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  // Make Paneer Rice Bowl unavailable after scheduling
  await scheduleStore.setFoodAvailability('20000000-0000-4000-8000-000000000001', false);

  const res = await confirmOccurrence(DEMO_USER_ID, occ.id, {
    now: new Date('2026-12-21T07:05:00.000Z'),
  });
  assert.equal(res.status, 'unavailable');
  assert.ok(res.alternative_food_item);
  assert.notEqual(res.alternative_food_item.id, '20000000-0000-4000-8000-000000000001');

  // Must NOT be confirmed until user explicitly approves alternative
  const stillUnconfirmed = await scheduleStore.getOccurrenceById(occ.id, DEMO_USER_ID);
  assert.equal(stillUnconfirmed.status, 'unavailable');

  const approved = await approveAlternative(DEMO_USER_ID, occ.id, {
    now: new Date('2026-12-21T07:06:00.000Z'),
  });
  assert.equal(approved.status, 'confirmed');
  assert.equal(approved.occurrence.food_item_id, res.alternative_food_item.id);
});

test('Budget validation rejects confirmation if item exceeds daily budget', async () => {
  resetDemoState(true);
  // Lower budget to ₹100 (Paneer Rice Bowl total is ₹135)
  await scheduleStore.upsertFoodPreferences(DEMO_USER_ID, {
    daily_budget: 100,
    dietary_type: 'veg',
    preferred_cuisines: ['North Indian'],
    disliked_items: [],
  });

  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Over Budget Confirm Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const [occ] = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  await assert.rejects(
    () =>
      confirmOccurrence(DEMO_USER_ID, occ.id, {
        now: new Date('2026-12-21T07:05:00.000Z'),
      }),
    /exceeds your daily budget/i
  );
});

test('Concurrent confirmation requests and duplicate execution prevention', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Concurrency Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const [occ] = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  const results = await Promise.allSettled([
    confirmOccurrence(DEMO_USER_ID, occ.id, { now: new Date('2026-12-21T07:05:00.000Z') }),
    confirmOccurrence(DEMO_USER_ID, occ.id, { now: new Date('2026-12-21T07:05:00.000Z') }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent confirmation should succeed');
  assert.equal(rejected.length, 1, 'Second concurrent confirmation must be rejected');

  // Subsequent duplicate confirm also rejected
  await assert.rejects(
    () =>
      confirmOccurrence(DEMO_USER_ID, occ.id, {
        now: new Date('2026-12-21T07:06:00.000Z'),
      }),
    /already confirmed/i
  );

  const history = await scheduleStore.listOrderHistory(DEMO_USER_ID);
  assert.equal(history.length, 1, 'Exactly one order_history record should exist');
});

test('Execution error is recorded and safe retry succeeds without duplicate order', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Retry Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const [occ] = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  await assert.rejects(
    () =>
      confirmOccurrence(DEMO_USER_ID, occ.id, {
        now: new Date('2026-12-21T07:05:00.000Z'),
        forceExecutionError: true,
      }),
    /Simulated order execution failure/
  );

  const afterFail = await scheduleStore.getOccurrenceById(occ.id, DEMO_USER_ID);
  assert.equal(afterFail.status, 'pending_confirmation');
  assert.ok(afterFail.execution_error);

  const retry = await confirmOccurrence(DEMO_USER_ID, occ.id, {
    now: new Date('2026-12-21T07:06:00.000Z'),
  });
  assert.equal(retry.status, 'confirmed');
  assert.equal(retry.occurrence.execution_error, null);
});

test('Server restart recovery processes pending notifications from persistent DB', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Restart Recovery Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21',
    daysAhead: 1,
  });

  // Simulate server restart by clearing in-memory cache and reloading from disk
  setDemoDbPath(tempDemoDb);

  const { sent } = await processDueNotifications({
    now: new Date('2026-12-21T07:05:00.000Z'),
    userId: DEMO_USER_ID,
  });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].status, 'sent');
});
