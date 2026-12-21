import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase7-rel-test-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  createUserSchedule,
  listUserSchedules,
} from '../src/services/scheduleService.js';
import { recommendMealForUser } from '../src/services/aiRecommendationService.js';
import { verifyMigrationsDir } from '../scripts/verifyMigrations.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
  const dir = path.dirname(tempDemoDb);
  const base = path.basename(tempDemoDb);
  for (const f of fs.readdirSync(dir)) {
    if (f.startsWith(`${base}.corrupt-`) || f.startsWith(`${base}.`)) {
      try {
        fs.unlinkSync(path.join(dir, f));
      } catch {
        // Ignore cleanup errors
      }
    }
  }
});

test('Phase 07: Health & readiness endpoints return accurate telemetry', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const liveRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(liveRes.status, 200);
    const live = await liveRes.json();
    assert.equal(live.status, 'ok');
    assert.equal(typeof live.uptime_seconds, 'number');
    assert.match(live.timestamp_ist, /IST$/);
    assert.ok(liveRes.headers.get('x-request-id'));

    const readyRes = await fetch(`${baseUrl}/api/health/ready`);
    assert.equal(readyRes.status, 200);
    const ready = await readyRes.json();
    assert.equal(ready.status, 'ready');
    assert.equal(ready.ready, true);
    assert.equal(ready.storage.ok, true);
    assert.equal(ready.mode, 'demo');
    assert.ok(ready.migrations.count >= 13);
    assert.equal(typeof ready.worker.running, 'boolean');
  } finally {
    server.close();
  }
});

test('Phase 07: X-Request-Id propagation, invalid JSON 400, and unknown route JSON 404', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // 1. Incoming X-Request-Id is echoed back
    const customId = 'req-phase7-test-123';
    const okRes = await fetch(`${baseUrl}/api/health`, {
      headers: { 'X-Request-Id': customId },
    });
    assert.equal(okRes.headers.get('x-request-id'), customId);

    // 2. Malformed JSON returns 400 INVALID_JSON with requestId
    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-bad-json' },
      body: '{invalid-json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.code, 'INVALID_JSON');
    assert.equal(badJsonBody.error.code, 'INVALID_JSON');
    assert.equal(badJsonBody.requestId, 'req-bad-json');

    // 3. Unknown API route returns JSON 404 ROUTE_NOT_FOUND
    const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFoundRes.status, 404);
    const notFoundBody = await notFoundRes.json();
    assert.equal(notFoundBody.code, 'ROUTE_NOT_FOUND');
    assert.equal(notFoundBody.error.code, 'ROUTE_NOT_FOUND');
    assert.ok(notFoundBody.requestId);
  } finally {
    server.close();
  }
});

test('Phase 07: listUserSchedules uses batched occurrence lookup (zero N+1)', async () => {
  resetDemoState(true);
  await createUserSchedule(DEMO_USER_ID, {
    title: 'Lunch Mon',
    meal_type: 'lunch',
    preferred_time: '12:00',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
    weekdays: [1],
  });
  await createUserSchedule(DEMO_USER_ID, {
    title: 'Lunch Tue',
    meal_type: 'lunch',
    preferred_time: '13:30',
    selection_mode: 'fixed',
    fixed_food_item_id: '20000000-0000-4000-8000-000000000002',
    weekdays: [2],
  });
  await createUserSchedule(DEMO_USER_ID, {
    title: 'Dinner Wed',
    meal_type: 'dinner',
    preferred_time: '20:00',
    selection_mode: 'ai',
    weekdays: [3],
  });

  const origSingle = scheduleStore.listScheduledOrdersForSchedule;
  const origBatch = scheduleStore.listScheduledOrdersForSchedules;
  let singleCalls = 0;
  let batchCalls = 0;

  scheduleStore.listScheduledOrdersForSchedule = async (...args) => {
    singleCalls += 1;
    return origSingle.apply(scheduleStore, args);
  };
  scheduleStore.listScheduledOrdersForSchedules = async (...args) => {
    batchCalls += 1;
    return origBatch.apply(scheduleStore, args);
  };

  try {
    const schedules = await listUserSchedules(DEMO_USER_ID);
    assert.equal(schedules.length, 3);
    assert.equal(singleCalls, 0, 'Must not query occurrences per schedule (N+1)');
    assert.equal(batchCalls, 1, 'Must fetch occurrences in a single batched query');
  } finally {
    scheduleStore.listScheduledOrdersForSchedule = origSingle;
    scheduleStore.listScheduledOrdersForSchedules = origBatch;
  }
});

test('Phase 07: Atomic Demo Mode persistence & corrupt JSON recovery', async () => {
  resetDemoState(true);

  // Concurrent write burst
  await Promise.all(
    Array.from({ length: 12 }, (_, idx) =>
      scheduleStore.addAutomationLog({
        user_id: DEMO_USER_ID,
        event_type: 'automation_tick',
        status: 'ok',
        summary: `Concurrent log ${idx}`,
      })
    )
  );

  // Disk file must remain valid JSON with all 12 records and zero leftover .tmp files
  const raw = fs.readFileSync(tempDemoDb, 'utf-8');
  const parsed = JSON.parse(raw);
  assert.ok(Array.isArray(parsed.automation_logs));
  assert.equal(parsed.automation_logs.length, 12);

  const dir = path.dirname(tempDemoDb);
  const base = path.basename(tempDemoDb);
  const leftoverTmp = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(`${base}.`) && f.endsWith('.tmp'));
  assert.equal(leftoverTmp.length, 0, 'Atomic rename must leave no temp files behind');

  // Corrupt JSON recovery backs up bad file and re-seeds cleanly
  fs.writeFileSync(tempDemoDb, '{truncated-corrupt-json', 'utf-8');
  setDemoDbPath(tempDemoDb);
  const { food_items } = await scheduleStore.listCatalogue();
  assert.ok(food_items.length >= 6, 'Corrupt DB must recover cleanly with seed data');
  const backups = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(`${base}.corrupt-`) && f.endsWith('.bak'));
  assert.ok(backups.length >= 1, 'Corrupt DB file must be backed up');
});

test('Phase 07: Gemini API timeout falls back cleanly to deterministic engine', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const hangingGemini = {
    interactions: {
      create({ signal }) {
        return new Promise((_resolve, reject) => {
          if (signal) {
            signal.addEventListener('abort', () => reject(new Error('Aborted')));
          }
          // Intentionally hangs longer than timeout
        });
      },
    },
  };

  const res = await recommendMealForUser({
    catalogue,
    preferences: {
      daily_budget: 180,
      dietary_type: 'veg',
      spice_level: 'medium',
      preferred_cuisines: ['North Indian'],
    },
    mealType: 'lunch',
    geminiClientOverride: hangingGemini,
    geminiTimeoutMs: 40,
  });

  assert.equal(res.recommended, true);
  assert.equal(res.source, 'deterministic_fallback');
  assert.ok(res.food_item);
});

test('Phase 07: SQL migrations 001–013 pass structural and idempotency verification', () => {
  const result = verifyMigrationsDir();
  assert.equal(result.ok, true, result.issues.join('; '));
  assert.ok(result.count >= 13);
});
