import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

// Ensure test suite uses isolated temporary demo DB and does not mutate user's data/demo-db.json
const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase3-test-${Date.now()}.json`);

import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  createUserSchedule,
  deleteUserSchedule,
  generateOccurrencesForSchedule,
  listScheduleOccurrences,
  setScheduleActiveState,
  updateUserSchedule,
  ValidationError,
} from '../src/services/scheduleService.js';
import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from '../src/utils/timezone.js';

function getFutureMondayBeyondWindow() {
  const base = addDaysToDateStr(getTodayIstDateStr(), 14);
  const wd = getWeekdayFromDateStr(base);
  const deltaToMonday = (1 - wd + 7) % 7;
  return addDaysToDateStr(base, deltaToMonday);
}

setDemoDbPath(tempDemoDb);

test.after(() => {
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

test('Monday-to-Friday scheduling generates exactly 5 occurrences in 7 days', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Weekday Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1, 2, 3, 4, 5],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: getFutureMondayBeyondWindow(),
    daysAhead: 7,
  });

  assert.equal(occs.length, 5);
  for (const occ of occs) {
    const wd = getWeekdayFromDateStr(occ.scheduled_date);
    assert.ok(wd >= 1 && wd <= 5, `Expected Mon-Fri, got weekday ${wd}`);
    assert.equal(occ.status, 'pending_confirmation');
  }
});

test('Tuesday & Thursday scheduling generates only Tue and Thu occurrences', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Tue & Thu Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [2, 4],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: getFutureMondayBeyondWindow(),
    daysAhead: 7,
  });

  assert.equal(occs.length, 2);
  assert.deepEqual(
    occs.map((o) => getWeekdayFromDateStr(o.scheduled_date)),
    [2, 4]
  );
});

test('Single-day scheduling and AI mode keep occurrence pending_confirmation', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Wednesday AI Dinner',
    meal_type: 'dinner',
    preferred_time: '20:00',
    selection_mode: 'ai',
    weekdays: [3],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: getFutureMondayBeyondWindow(),
    daysAhead: 7,
  });

  assert.equal(occs.length, 1);
  assert.equal(getWeekdayFromDateStr(occs[0].scheduled_date), 3);
  assert.equal(occs[0].status, 'pending_confirmation');
  assert.ok(occs[0].food_item_id, 'Phase 4 AI mode should attach a validated food_item_id');
});

test('Pausing prevents occurrence generation and resuming re-enables it', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Pause Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1, 2, 3, 4, 5],
  });

  const paused = await setScheduleActiveState(DEMO_USER_ID, schedule.id, false);
  assert.equal(paused.schedule.active, false);

  const whilePaused = await generateOccurrencesForSchedule(paused.schedule, {
    startDateStr: '2026-12-14',
    daysAhead: 7,
  });
  assert.equal(whilePaused.length, 0, 'Paused schedule must not generate occurrences');

  const resumed = await setScheduleActiveState(DEMO_USER_ID, schedule.id, true);
  assert.equal(resumed.schedule.active, true);

  const afterResume = await generateOccurrencesForSchedule(resumed.schedule, {
    startDateStr: '2026-12-14',
    daysAhead: 7,
  });
  assert.equal(afterResume.length, 5);
});

test('Editing and deleting schedules', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Initial Title',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1],
  });

  const updated = await updateUserSchedule(DEMO_USER_ID, schedule.id, {
    title: 'Updated Dinner Plan',
    meal_type: 'dinner',
    preferred_time: '20:30',
    weekdays: [5, 6],
  });
  assert.equal(updated.title, 'Updated Dinner Plan');
  assert.equal(updated.meal_type, 'dinner');
  assert.equal(updated.preferred_time, '20:30');
  assert.deepEqual(updated.weekdays, [5, 6]);

  const del = await deleteUserSchedule(DEMO_USER_ID, schedule.id);
  assert.equal(del.deleted, true);

  const remaining = await scheduleStore.listSchedules(DEMO_USER_ID);
  assert.equal(remaining.length, 0);
});

test('Duplicate prevention ensures idempotency for same schedule and date', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Idempotency Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [2, 4],
  });

  const first = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2026-12-14',
    daysAhead: 7,
  });
  const second = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2026-12-14',
    daysAhead: 7,
  });

  assert.equal(first.length, 2);
  assert.equal(second.length, 0, 'Duplicate occurrences must not be created');

  const all = await listScheduleOccurrences(DEMO_USER_ID, schedule.id);
  const dates = all.map((o) => o.scheduled_date);
  assert.equal(new Set(dates).size, dates.length);
});

test('Timezone boundary: 2026-12-01T20:00:00Z is Tue in UTC but Wed in Asia/Kolkata', async () => {
  resetDemoState(true);
  // 2026-12-01T20:00:00Z == 2026-12-02T01:30:00+05:30 (Wednesday in IST, Tuesday in UTC)
  const boundaryInstant = new Date('2026-12-01T20:00:00Z');

  const istSched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'IST Schedule',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [3], // Wednesday only
    timezone: 'Asia/Kolkata',
  });

  const utcSched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'UTC Schedule',
    meal_type: 'lunch',
    preferred_time: '23:00',
    selection_mode: 'ai',
    weekdays: [2], // Tuesday only
    timezone: 'UTC',
  });

  const istOccs = await generateOccurrencesForSchedule(istSched, {
    referenceDate: boundaryInstant,
    daysAhead: 1,
  });
  const utcOccs = await generateOccurrencesForSchedule(utcSched, {
    referenceDate: boundaryInstant,
    daysAhead: 1,
  });

  assert.equal(istOccs.length, 1);
  assert.equal(istOccs[0].scheduled_date, '2026-12-02');

  assert.equal(utcOccs.length, 1);
  assert.equal(utcOccs[0].scheduled_date, '2026-12-01');
});

test('Invalid scheduling inputs and invalid dates throw ValidationError', async () => {
  resetDemoState(true);

  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        meal_type: 'brunch',
        preferred_time: '13:00',
        selection_mode: 'ai',
        weekdays: [1],
      }),
    ValidationError
  );

  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        meal_type: 'lunch',
        preferred_time: '25:99',
        selection_mode: 'ai',
        weekdays: [1],
      }),
    ValidationError
  );

  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'ai',
        weekdays: [],
      }),
    ValidationError
  );

  await assert.rejects(
    () =>
      createUserSchedule(DEMO_USER_ID, {
        meal_type: 'lunch',
        preferred_time: '13:00',
        selection_mode: 'ai',
        weekdays: [1],
        timezone: 'Mars/Olympus',
      }),
    ValidationError
  );

  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1],
  });

  await assert.rejects(
    () =>
      generateOccurrencesForSchedule(schedule, {
        startDateStr: '2026-02-30', // Invalid calendar date
        daysAhead: 7,
      }),
    ValidationError
  );
});

test('Demo-mode persistence writes and reloads state from JSON file', async () => {
  resetDemoState(true);
  await createUserSchedule(DEMO_USER_ID, {
    title: 'Persisted Plan',
    meal_type: 'dinner',
    preferred_time: '20:00',
    selection_mode: 'ai',
    weekdays: [5],
  });

  assert.ok(fs.existsSync(tempDemoDb), 'demo-db.json should exist on disk');
  // Force reload from disk by re-pointing path
  setDemoDbPath(tempDemoDb);
  const reloaded = await scheduleStore.listSchedules(DEMO_USER_ID);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].title, 'Persisted Plan');
});

test('Concurrent occurrence generation prevents duplicates under Promise.all', async () => {
  resetDemoState(true);
  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Concurrent Test',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1, 3, 5],
    timezone: 'Asia/Kolkata',
  });

  const [res1, res2, res3] = await Promise.all([
    generateOccurrencesForSchedule(schedule, { startDateStr: getFutureMondayBeyondWindow(), daysAhead: 7 }),
    generateOccurrencesForSchedule(schedule, { startDateStr: getFutureMondayBeyondWindow(), daysAhead: 7 }),
    generateOccurrencesForSchedule(schedule, { startDateStr: getFutureMondayBeyondWindow(), daysAhead: 7 }),
  ]);

  const totalCreated = res1.length + res2.length + res3.length;
  assert.equal(totalCreated, 3, 'Only 3 unique occurrences should be created across 3 concurrent runs');

  const all = await listScheduleOccurrences(DEMO_USER_ID, schedule.id);
  const dates = all.map((o) => o.scheduled_date);
  assert.equal(new Set(dates).size, dates.length);
});

test('confirmation_deadline is 30 minutes before preferred_time in schedule timezone', async () => {
  resetDemoState(true);
  const sched = await scheduleStore.createSchedule(DEMO_USER_ID, {
    title: 'IST Deadline Check',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(sched, {
    startDateStr: '2026-12-21', // Monday
    daysAhead: 1,
  });

  assert.equal(occs.length, 1);
  // 13:00 IST (UTC+05:30) minus 10 mins = 12:50 IST = 07:20 UTC
  assert.equal(occs[0].confirmation_deadline, '2026-12-21T07:20:00.000Z');
  assert.equal(occs[0].preferred_delivery_at, '2026-12-21T07:30:00.000Z');
  assert.equal(occs[0].status, 'pending_confirmation');
  assert.notEqual(occs[0].status, 'confirmed');
});
