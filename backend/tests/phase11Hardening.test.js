import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';
const TMP_DB = path.join(os.tmpdir(), `swiggy-phase11-test-${Date.now()}.json`);
process.env.DEMO_DB_PATH = TMP_DB;

const { scheduleStore } = await import('../src/db/scheduleStore.js');
const { createUserSchedule, setAllSchedulesActiveState } = await import(
  '../src/services/scheduleService.js'
);
const { createRateLimiter, createMemoryRateLimitStore } = await import(
  '../src/middleware/rateLimit.js'
);
const { setLockAdapter } = await import('../src/services/confirmationService.js');
const { logger } = await import('../src/utils/logger.js');

test.after(() => {
  try {
    fs.unlinkSync(TMP_DB);
  } catch {
    // Ignore cleanup errors
  }
});

test('Phase 11: atomic setAllSchedulesActiveState pauses and resumes all schedules cleanly', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  const existing = await scheduleStore.listSchedules(userId);
  assert.ok(existing.length >= 1, 'Expected seeded demo schedules');

  const paused = await setAllSchedulesActiveState(userId, false);
  assert.equal(paused.active, false);
  assert.ok(paused.schedules.every((s) => s.active === false));

  const resumed = await setAllSchedulesActiveState(userId, true);
  assert.equal(resumed.active, true);
  assert.ok(resumed.schedules.every((s) => s.active === true));

  // Rejects non-boolean active input
  await assert.rejects(() => setAllSchedulesActiveState(userId, 'yes'), /boolean/);
});

test('Phase 11: setAllSchedulesActiveState rejects conflicting bulk resume without partial writes', async () => {
  const testUser = '22222222-2222-4222-8222-222222222222';

  await createUserSchedule(testUser, {
    title: 'Bulk Test A',
    meal_type: 'lunch',
    preferred_time: '13:00',
    weekdays: [1, 2],
    selection_mode: 'ai',
  });
  await setAllSchedulesActiveState(testUser, false);

  // Inject a conflicting paused schedule directly to simulate legacy data collision
  const state = await scheduleStore.listSchedules(testUser);
  assert.equal(state.length, 1);
  await scheduleStore.createSchedule(testUser, {
    title: 'Bulk Test B',
    meal_type: 'lunch',
    preferred_time: '13:00',
    weekdays: [1, 2],
    selection_mode: 'ai',
    active: false,
  });

  await assert.rejects(
    () => setAllSchedulesActiveState(testUser, true),
    (err) => err.statusCode === 409 && err.code === 'SCHEDULE_CONFLICT'
  );

  // Verify neither schedule was partially resumed
  const after = await scheduleStore.listSchedules(testUser);
  assert.ok(after.every((s) => s.active === false));
});

test('Phase 11: createRateLimiter accepts a pluggable store adapter', () => {
  const customStore = createMemoryRateLimitStore();
  const limiter = createRateLimiter({
    name: 'custom-test',
    windowMs: 60_000,
    maxRequests: 2,
    store: customStore,
  });

  const makeReq = () => ({ ip: '10.0.0.1', id: 'req-1' });
  const makeRes = () => {
    const headers = {};
    let statusCode = 200;
    let body = null;
    return {
      setHeader: (k, v) => {
        headers[k] = v;
      },
      status: (code) => {
        statusCode = code;
        return {
          json: (payload) => {
            body = payload;
            return { statusCode, body, headers };
          },
        };
      },
      getStatus: () => statusCode,
      getBody: () => body,
      getHeaders: () => headers,
    };
  };

  let nextCalls = 0;
  limiter(makeReq(), makeRes(), () => {
    nextCalls += 1;
  });
  limiter(makeReq(), makeRes(), () => {
    nextCalls += 1;
  });
  const thirdRes = makeRes();
  limiter(makeReq(), thirdRes, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 2);
  assert.equal(thirdRes.getStatus(), 429);
  assert.equal(thirdRes.getBody().code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(customStore.size, 1);
});

test('Phase 11: logger emits redacted structured JSON for errors and suppresses info in test env', () => {
  const errors = [];
  const origError = console.error;
  console.error = (line) => errors.push(line);
  try {
    logger.info('ignored_in_test', { foo: 'bar' });
    logger.error('sample_error', { token: 'secret-value', apiKey: 'sk-123', ok: true });
  } finally {
    console.error = origError;
  }

  assert.equal(errors.length, 1);
  const parsed = JSON.parse(errors[0]);
  assert.equal(parsed.level, 'error');
  assert.equal(parsed.event, 'sample_error');
  assert.equal(parsed.ok, true);
  assert.notEqual(parsed.token, 'secret-value');
  assert.notEqual(parsed.apiKey, 'sk-123');

  // Smoke-check setLockAdapter accepts valid custom adapter cleanly
  assert.doesNotThrow(() =>
    setLockAdapter({
      acquire: () => true,
      release: () => {},
    })
  );
});
