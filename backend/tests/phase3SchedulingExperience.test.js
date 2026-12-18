import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase3-exp-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  createUserSchedule,
  listUserSchedules,
  setScheduleActiveState,
  skipScheduleDate,
  unskipScheduleDate,
  updateUserSchedule,
  ValidationError,
} from '../src/services/scheduleService.js';
import { confirmOccurrence } from '../src/services/confirmationService.js';
import { computeSchedulePreview } from '../../frontend/src/utils/schedulePreview.js';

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

test('Preview & cost estimator: bounded range, ongoing, zero-match, IST cutoff, skipped dates, and holidays', () => {
  // 14:00 IST on Monday 2027-01-04 -> 13:00 IST slot for Monday has already passed!
  const nowAfterLunchIst = new Date('2027-01-04T08:30:00.000Z'); // 14:00 IST

  // 1. Ongoing ("No end date") Mon-Fri at 13:00 IST
  const ongoing = computeSchedulePreview({
    startDate: '2027-01-04',
    endDate: null,
    noEndDate: true,
    weekdays: [1, 2, 3, 4, 5],
    preferredTime: '13:00',
    perMealPrice: 135,
    skippedDates: [],
    now: nowAfterLunchIst,
  });

  assert.equal(ongoing.isOngoing, true);
  assert.equal(ongoing.totalOccurrencesCount, null);
  assert.equal(ongoing.upcomingDates[0].dateStr, '2027-01-05', 'Today after cutoff must roll to Tuesday');
  assert.equal(ongoing.estimatedWeeklyCost, 5 * 135);
  assert.ok(Number.isFinite(ongoing.estimatedMonthlyCost) && ongoing.estimatedMonthlyCost > 0);

  // 2. Bounded 2-week range including Republic Day (2027-01-26, Tuesday)
  const bounded = computeSchedulePreview({
    startDate: '2027-01-18', // Monday
    endDate: '2027-01-31', // Sunday (2 weeks = 10 Mon-Fri meals)
    noEndDate: false,
    weekdays: [1, 2, 3, 4, 5],
    preferredTime: '13:00',
    perMealPrice: 135,
    skippedDates: ['2027-01-26'], // Skip Republic Day
    now: new Date('2027-01-18T05:00:00.000Z'), // 10:30 IST before cutoff
  });

  assert.equal(bounded.isOngoing, false);
  assert.equal(bounded.totalOccurrencesCount, 9, '10 weekdays minus 1 skipped holiday = 9');
  assert.equal(bounded.estimatedMonthlyCost, 9 * 135);
  assert.equal(bounded.holidaysInPreview.length, 1);
  assert.equal(bounded.holidaysInPreview[0].holiday.name, 'Republic Day');

  // 3. Zero-matching range (Tue..Wed with Saturday only)
  const zero = computeSchedulePreview({
    startDate: '2027-01-05',
    endDate: '2027-01-06',
    noEndDate: false,
    weekdays: [6],
    preferredTime: '13:00',
    perMealPrice: 135,
    now: nowAfterLunchIst,
  });
  assert.equal(zero.totalOccurrencesCount, 0);
  assert.equal(zero.upcomingDates.length, 0);
});

test('Conflict detection: same-time overlap, non-overlapping ranges, lunch/dinner proximity, and resume re-check', async () => {
  resetDemoState(true);

  // Create active Schedule A: Mon/Wed Lunch at 13:00 (Feb 1 - Feb 14, 2027)
  const { schedule: schedA } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Schedule A Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1, 3],
    start_date: '2027-02-01',
    end_date: '2027-02-14',
  });

  // 1. Same-time overlap on Wednesday at 13:30 -> rejected 409
  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        title: 'Conflicting Lunch',
        meal_type: 'lunch',
        preferred_time: '13:30',
        selection_mode: 'ai',
        weekdays: [3],
        start_date: '2027-02-01',
        end_date: '2027-02-14',
      }),
    (err) => err instanceof ValidationError && err.statusCode === 409 && err.code === 'SCHEDULE_CONFLICT'
  );

  // 2. Lunch/Dinner proximity conflict (< 2 hours apart on Monday: 14:30 dinner vs 13:00 lunch) -> rejected 409
  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        title: 'Too-Close Dinner',
        meal_type: 'dinner',
        preferred_time: '14:30',
        selection_mode: 'ai',
        weekdays: [1],
        start_date: '2027-02-01',
        end_date: '2027-02-14',
      }),
    (err) => err instanceof ValidationError && err.statusCode === 409 && err.code === 'SCHEDULE_CONFLICT'
  );

  // 3. Non-overlapping date range (Feb 15 - Feb 28, 2027) -> succeeds
  const { schedule: nonOverlapping } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Late Feb Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1, 3],
    start_date: '2027-02-15',
    end_date: '2027-02-28',
  });
  assert.ok(nonOverlapping.id);

  // 4. Zero matching occurrences in range (Tue-Wed with Sat) -> rejected 400
  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        title: 'Empty Range',
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'ai',
        weekdays: [6],
        start_date: '2027-02-02',
        end_date: '2027-02-03',
      }),
    (err) => err instanceof ValidationError && err.code === 'ZERO_MATCHING_OCCURRENCES'
  );

  // 5. Pause Schedule A, create Schedule B at same slot, then try to Resume Schedule A -> rejected 409!
  await setScheduleActiveState(DEMO_USER_ID, schedA.id, false);
  const { schedule: schedB } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Schedule B Replacement',
    meal_type: 'lunch',
    preferred_time: '13:15',
    selection_mode: 'ai',
    weekdays: [1],
    start_date: '2027-02-01',
    end_date: '2027-02-14',
  });
  assert.equal(schedB.active, true);

  await assert.rejects(
    () => setScheduleActiveState(DEMO_USER_ID, schedA.id, true),
    (err) => err instanceof ValidationError && err.statusCode === 409 && err.code === 'SCHEDULE_CONFLICT'
  );
});

test('Lifecycle: pause/resume (no retroactive meals), skip/unskip date, confirmed skip guard, and price drift flag', async () => {
  resetDemoState(true);
  const loginRes = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' }).then((r) =>
    r.json()
  );
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginRes.access_token}`,
  };

  // Create ongoing AI dinner with custom ai_budget & fixed lunch
  const aiRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Ongoing AI Dinner',
      meal_type: 'dinner',
      preferred_time: '23:55',
      selection_mode: 'ai',
      ai_budget: 140,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      end_date: null,
    }),
  });
  assert.equal(aiRes.status, 201);
  const aiJson = await aiRes.json();
  assert.equal(aiJson.schedule.ai_budget, 140);
  assert.equal(aiJson.schedule.end_date, null);
  assert.ok(aiJson.generated_occurrences.length >= 1);

  const firstOcc = aiJson.generated_occurrences[0];

  // Skip future occurrence via /schedules/:id/skip-date and Unskip via /schedules/:id/unskip-date
  const skipDateRes = await fetch(`${baseUrl}/schedules/${aiJson.schedule.id}/skip-date`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ date: firstOcc.scheduled_date }),
  });
  assert.equal(skipDateRes.status, 200);

  const unskipDateRes = await fetch(`${baseUrl}/schedules/${aiJson.schedule.id}/unskip-date`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ date: firstOcc.scheduled_date }),
  });
  assert.equal(unskipDateRes.status, 200);

  // Confirm firstOcc, then verify skipping a confirmed occurrence is blocked (409)
  await confirmOccurrence(DEMO_USER_ID, firstOcc.id, {
    now: new Date(new Date(firstOcc.confirmation_deadline).getTime() - 60000),
  });
  await assert.rejects(
    () => skipScheduleDate(DEMO_USER_ID, aiJson.schedule.id, firstOcc.scheduled_date),
    (err) => err instanceof ValidationError && err.statusCode === 409
  );

  // Also test skipping & unskipping an un-materialized date 3 weeks out (holiday)
  const holidaySkip = await skipScheduleDate(DEMO_USER_ID, aiJson.schedule.id, '2027-01-26');
  assert.ok(holidaySkip.schedule.skipped_dates.includes('2027-01-26'));
  const holidayUnskip = await unskipScheduleDate(DEMO_USER_ID, aiJson.schedule.id, '2027-01-26');
  assert.ok(!holidayUnskip.schedule.skipped_dates.includes('2027-01-26'));

  // Pause and resume from a later referenceDate: must NOT generate retroactive dates from paused window
  await setScheduleActiveState(DEMO_USER_ID, aiJson.schedule.id, false);
  const pausedList = await listUserSchedules(DEMO_USER_ID);
  const pausedSched = pausedList.find((s) => s.id === aiJson.schedule.id);
  assert.equal(pausedSched.active, false);
  assert.equal(pausedSched.upcoming_occurrences_count, 0);

  const resumed = await setScheduleActiveState(DEMO_USER_ID, aiJson.schedule.id, true, {
    referenceDate: new Date('2027-02-10T06:00:00.000Z'),
  });
  assert.ok(
    resumed.generated_occurrences.every((o) => o.scheduled_date >= '2027-02-10'),
    'Resuming must never retroactively generate missed occurrences'
  );

  // Price drift detection on listUserSchedules
  const { schedule: fixedSched } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Price Drift Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
  });
  assert.equal(fixedSched.saved_dish_price, 135);

  const rawDb = JSON.parse(fs.readFileSync(tempDemoDb, 'utf-8'));
  const item = rawDb.food_items.find((f) => f.id === '20000000-0000-4000-8000-000000000001');
  item.price = 140; // total 135 -> 160
  fs.writeFileSync(tempDemoDb, JSON.stringify(rawDb, null, 2), 'utf-8');
  setDemoDbPath(tempDemoDb);

  const allSchedules = await listUserSchedules(DEMO_USER_ID);
  const drifted = allSchedules.find((s) => s.id === fixedSched.id);
  assert.equal(drifted.price_changed, true);
  assert.equal(drifted.saved_dish_price, 135);
  assert.equal(drifted.current_dish_price, 160);

  // Edit schedule to update saved_dish_price snapshot cleanly
  const edited = await updateUserSchedule(DEMO_USER_ID, fixedSched.id, {
    title: 'Price Drift Lunch Updated',
  });
  assert.equal(edited.saved_dish_price, 160);
});
