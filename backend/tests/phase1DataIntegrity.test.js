import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase1-integrity-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  computeConfirmationDeadlineIso,
  getIstDateParts,
  getTodayIstDateStr,
} from '../src/utils/timezone.js';
import { getTodayIstDateStr as getFrontendTodayIstDateStr } from '../../frontend/src/utils/istDate.js';
import {
  confirmOccurrence,
  listConfirmationsForUser,
} from '../src/services/confirmationService.js';
import {
  createUserSchedule,
  deleteUserSchedule,
  generateOccurrencesForSchedule,
  updateUserSchedule,
  ValidationError,
} from '../src/services/scheduleService.js';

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

test('IST midnight & UTC rollover boundaries (23:55, 00:05, 05:25, 05:35 IST) resolve identically under TZ=UTC', () => {
  // 2026-12-20 23:55 IST = 2026-12-20 18:25 UTC
  const ist2355 = new Date('2026-12-20T18:25:00.000Z');
  assert.equal(getTodayIstDateStr(ist2355), '2026-12-20');
  assert.equal(getFrontendTodayIstDateStr(ist2355), '2026-12-20');
  assert.equal(getIstDateParts(ist2355).hour, 23);

  // 2026-12-21 00:05 IST = 2026-12-20 18:35 UTC (still Dec 20 in UTC, Dec 21 in IST!)
  const ist0005 = new Date('2026-12-20T18:35:00.000Z');
  assert.equal(getTodayIstDateStr(ist0005), '2026-12-21');
  assert.equal(getFrontendTodayIstDateStr(ist0005), '2026-12-21');
  assert.equal(getIstDateParts(ist0005).hour, 0);
  assert.equal(getIstDateParts(ist0005).minute, 5);

  // 2026-12-21 05:25 IST = 2026-12-20 23:55 UTC (still Dec 20 in UTC, Dec 21 in IST!)
  const ist0525 = new Date('2026-12-20T23:55:00.000Z');
  assert.equal(getTodayIstDateStr(ist0525), '2026-12-21');
  assert.equal(getFrontendTodayIstDateStr(ist0525), '2026-12-21');
  assert.equal(getIstDateParts(ist0525).hour, 5);

  // 2026-12-21 05:35 IST = 2026-12-21 00:05 UTC
  const ist0535 = new Date('2026-12-21T00:05:00.000Z');
  assert.equal(getTodayIstDateStr(ist0535), '2026-12-21');
  assert.equal(getFrontendTodayIstDateStr(ist0535), '2026-12-21');
  assert.equal(getIstDateParts(ist0535).hour, 5);
});

test('Confirmation deadline checks: before, exactly at, and after deadline', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Deadline Boundary Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  // 13:00 IST on 2027-01-04 => confirmation_deadline is 12:50 IST = 2027-01-04T07:20:00.000Z
  const deadlineIso = computeConfirmationDeadlineIso('2027-01-04', '13:00', 'Asia/Kolkata');
  assert.equal(deadlineIso, '2027-01-04T07:20:00.000Z');

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2027-01-04',
    daysAhead: 1,
  });
  assert.equal(occs.length, 1);

  // After deadline (12:50:01 IST) => expires & rejects
  const occ2 = await scheduleStore.createOccurrenceIdempotent({
    user_id: DEMO_USER_ID,
    schedule_id: schedule.id,
    scheduled_date: '2027-01-11',
    food_item_id: '20000000-0000-4000-8000-000000000001',
    confirmation_deadline: computeConfirmationDeadlineIso('2027-01-11', '13:00', 'Asia/Kolkata'),
    total_amount: 135,
  });
  await assert.rejects(
    () =>
      confirmOccurrence(DEMO_USER_ID, occ2.occurrence.id, {
        now: new Date('2027-01-11T07:20:01.000Z'),
      }),
    ValidationError
  );

  // Exactly at deadline (now <= deadlineMs) => allowed
  const occ3 = await scheduleStore.createOccurrenceIdempotent({
    user_id: DEMO_USER_ID,
    schedule_id: schedule.id,
    scheduled_date: '2027-01-18',
    food_item_id: '20000000-0000-4000-8000-000000000001',
    confirmation_deadline: computeConfirmationDeadlineIso('2027-01-18', '13:00', 'Asia/Kolkata'),
    total_amount: 135,
  });
  const atDeadline = await confirmOccurrence(DEMO_USER_ID, occ3.occurrence.id, {
    now: new Date('2027-01-18T07:20:00.000Z'),
  });
  assert.equal(atDeadline.status, 'confirmed');

  // Before deadline => allowed
  const beforeRes = await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
    now: new Date('2027-01-04T07:10:00.000Z'),
  });
  assert.equal(beforeRes.status, 'confirmed');
});

test('Catalogue validation: rejects missing (404) & unavailable (409) dishes and preserves historical confirmed price on drift', async () => {
  resetDemoState(true);

  // 1. Missing dish ID -> 404
  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        title: 'Missing Dish',
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'fixed',
        fixed_food_item_id: '99999999-9999-4999-8999-999999999999',
        weekdays: [1],
      }),
    (err) => err instanceof ValidationError && err.statusCode === 404
  );

  // 2. Unavailable dish -> 409
  await scheduleStore.setFoodAvailability('20000000-0000-4000-8000-000000000002', false);
  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        title: 'Unavailable Dish',
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'fixed',
        fixed_food_item_id: '20000000-0000-4000-8000-000000000002',
        weekdays: [1],
      }),
    (err) => err instanceof ValidationError && err.statusCode === 409
  );
  await scheduleStore.setFoodAvailability('20000000-0000-4000-8000-000000000002', true);

  // 3. Price drift: confirmed occurrence keeps ₹135 while pending occurrence reflects updated ₹150
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Price Drift Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
  });

  const occPast = (
    await generateOccurrencesForSchedule(schedule, {
      startDateStr: '2027-01-04',
      daysAhead: 1,
    })
  )[0];
  const occFuture = (
    await generateOccurrencesForSchedule(schedule, {
      startDateStr: '2027-01-11',
      daysAhead: 1,
    })
  )[0];

  await confirmOccurrence(DEMO_USER_ID, occPast.id, {
    now: new Date('2027-01-04T07:00:00.000Z'),
  });

  // Mutate live catalogue price in demo DB (115 -> 130 => total 135 -> 150)
  const rawDb = JSON.parse(fs.readFileSync(tempDemoDb, 'utf-8'));
  const targetItem = rawDb.food_items.find(
    (f) => f.id === '20000000-0000-4000-8000-000000000001'
  );
  targetItem.price = 130;
  fs.writeFileSync(tempDemoDb, JSON.stringify(rawDb, null, 2), 'utf-8');
  setDemoDbPath(tempDemoDb);

  const list = await listConfirmationsForUser(DEMO_USER_ID, {
    now: new Date('2027-01-04T07:00:00.000Z'),
  });
  const confirmedView = list.find((c) => c.id === occPast.id);
  const pendingView = list.find((c) => c.id === occFuture.id);

  assert.equal(confirmedView.pricing.total_payable, 135, 'Confirmed order price must stay 135');
  assert.equal(pendingView.pricing.total_payable, 150, 'Pending meal must show new live price 150');
  assert.equal(pendingView.price_changed, true);

  const history = await scheduleStore.listOrderHistory(DEMO_USER_ID);
  const confirmedHist = history.find((h) => h.scheduled_order_id === occPast.id);
  assert.ok(confirmedHist, 'Confirmed order history entry should exist');
  assert.equal(confirmedHist.total_amount, 135, 'Historical order_history amount must stay 135');
});

test('Deleting & editing a schedule preserves 100% of confirmed orders while removing/syncing unconfirmed ones', async () => {
  resetDemoState(true);
  const schedule = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'Mixed History Plan',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1, 3],
    timezone: 'Asia/Kolkata',
  });

  // Generate 2 weeks out so we have 4 occurrences
  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2027-01-04',
    daysAhead: 14,
  });
  assert.equal(occs.length, 4);

  // Confirm first 2 occurrences
  await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
    now: new Date('2027-01-04T07:00:00.000Z'),
  });
  await confirmOccurrence(DEMO_USER_ID, occs[1].id, {
    now: new Date('2027-01-06T07:00:00.000Z'),
  });

  // Edit schedule: switch to Tuesday (2) & Rajma Chawal Bowl -> confirmed stay intact, unconfirmed sync
  await updateUserSchedule(DEMO_USER_ID, schedule.id, {
    title: 'Updated Mixed Plan',
    weekdays: [2],
    fixed_food_item_id: '20000000-0000-4000-8000-000000000002',
  });

  const afterEditList = await listConfirmationsForUser(DEMO_USER_ID, {
    now: new Date('2027-01-01T00:00:00.000Z'),
  });
  const confirmedAfterEdit = afterEditList.filter((c) => c.status === 'confirmed');
  assert.equal(confirmedAfterEdit.length, 2);
  assert.equal(confirmedAfterEdit[0].food_item_id, '20000000-0000-4000-8000-000000000001');

  // Now delete the schedule via HTTP API and verify confirmed occurrences + order_history remain intact
  const loginRes = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' }).then((r) =>
    r.json()
  );
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginRes.access_token}`,
  };

  const delRes = await fetch(`${baseUrl}/schedules/${schedule.id}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  assert.equal(delRes.status, 200);

  const histRes = await fetch(`${baseUrl}/orders/history`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  const confirmedHistory = histRes.order_history.filter((h) => h.order_status === 'confirmed');
  assert.equal(confirmedHistory.length, 2);

  const confAfterDel = await fetch(`${baseUrl}/confirmations`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  assert.equal(
    confAfterDel.confirmations.filter((c) => c.status === 'confirmed').length,
    2,
    'Confirmed occurrences must remain preserved after schedule deletion'
  );
  assert.equal(
    confAfterDel.confirmations.filter((c) => c.status === 'pending_confirmation').length,
    0,
    'Future unconfirmed occurrences must be removed on schedule deletion'
  );
});
