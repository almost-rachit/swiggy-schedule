import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase6-e2e-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';

setDemoDbPath(tempDemoDb);

let server;
let baseUrl;
let authHeaders;

async function getDemoAuthHeaders() {
  const res = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' });
  const data = await res.json();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.access_token}`,
  };
}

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

test('E2E Fixed Food Mode journey: schedule -> confirm -> duplicate guard -> history', async () => {
  resetDemoState(true);
  authHeaders = await getDemoAuthHeaders();

  const health = await fetch(`${baseUrl}/health`).then((r) => r.json());
  assert.equal(health.status, 'ok');

  const catalogue = await fetch(`${baseUrl}/catalogue`).then((r) => r.json());
  assert.ok(catalogue.food_items.length > 0);

  // Create Fixed Food schedule for all 7 days so today/upcoming always has an occurrence
  const createRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'E2E Fixed Lunch',
      meal_type: 'lunch',
      preferred_time: '23:55',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.ok(created.generated_occurrences.length >= 1);

  const confList = await fetch(`${baseUrl}/confirmations`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  const firstOcc = confList.confirmations.find(
    (c) => c.schedule_id === created.schedule.id
  );
  assert.ok(firstOcc);
  assert.equal(firstOcc.status, 'pending_confirmation');
  assert.ok(firstOcc.pricing.total_payable > 0);

  // Confirm occurrence
  const confirmRes = await fetch(`${baseUrl}/confirmations/${firstOcc.id}/confirm`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(confirmRes.status, 200);
  const confirmJson = await confirmRes.json();
  assert.equal(confirmJson.status, 'confirmed');
  assert.equal(confirmJson.is_simulated, true);

  // Duplicate confirmation blocked with 409
  const dupRes = await fetch(`${baseUrl}/confirmations/${firstOcc.id}/confirm`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(dupRes.status, 409);

  // History shows confirmed simulated order
  const histJson = await fetch(`${baseUrl}/orders/history`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  assert.equal(histJson.order_history.length, 1);
  assert.equal(histJson.order_history[0].order_status, 'confirmed');
  assert.equal(histJson.order_history[0].is_simulated, true);
});

test('E2E AI Food Mode journey: preferences -> recommend -> schedule -> skip -> history', async () => {
  resetDemoState(true);
  authHeaders = await getDemoAuthHeaders();

  const prefRes = await fetch(`${baseUrl}/preferences`, {
    method: 'PUT',
    headers: authHeaders,
    body: JSON.stringify({
      daily_budget: 150,
      dietary_type: 'veg',
      preferred_cuisines: ['North Indian', 'South Indian'],
      disliked_items: ['Bitter Gourd'],
      meal_type: 'lunch',
      variety_preference: 'high_variety',
    }),
  });
  assert.equal(prefRes.status, 200);

  const recRes = await fetch(`${baseUrl}/ai/recommend`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ meal_type: 'lunch' }),
  });
  assert.equal(recRes.status, 200);
  const recJson = await recRes.json();
  assert.equal(recJson.recommended, true);
  assert.ok(recJson.pricing.total_payable <= 150);

  const schedRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'E2E AI Lunch',
      meal_type: 'lunch',
      preferred_time: '23:55',
      selection_mode: 'ai',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(schedRes.status, 201);
  const schedJson = await schedRes.json();
  const occId = schedJson.generated_occurrences[0].id;

  const skipRes = await fetch(`${baseUrl}/confirmations/${occId}/skip`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(skipRes.status, 200);
  const skipJson = await skipRes.json();
  assert.equal(skipJson.status, 'skipped');

  const histJson = await fetch(`${baseUrl}/orders/history`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  assert.equal(histJson.order_history[0].order_status, 'skipped');
  assert.equal(histJson.order_history[0].total_amount, 0);
});

test('E2E Error handling: invalid input, no eligible meals, unavailable item, and 404', async () => {
  resetDemoState(true);
  authHeaders = await getDemoAuthHeaders();

  // Invalid schedule input
  const badSched = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ meal_type: 'brunch', preferred_time: '13:00', selection_mode: 'ai', weekdays: [1] }),
  });
  assert.equal(badSched.status, 400);

  // No eligible meals safe fallback
  const tightRec = await fetch(`${baseUrl}/ai/recommend`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ daily_budget: 50, dietary_type: 'veg', meal_type: 'lunch' }),
  }).then((r) => r.json());
  assert.equal(tightRec.recommended, false);
  assert.equal(tightRec.fallback, true);

  // Unknown route -> 404
  const notFound = await fetch(`${baseUrl}/does-not-exist`);
  assert.equal(notFound.status, 404);

  // Unavailable item -> alternative approval
  const schedRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Unavailable E2E',
      meal_type: 'lunch',
      preferred_time: '23:55',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      timezone: 'Asia/Kolkata',
    }),
  }).then((r) => r.json());
  const occId = schedRes.generated_occurrences[0].id;

  await scheduleStore.setFoodAvailability('20000000-0000-4000-8000-000000000001', false);

  const unavailRes = await fetch(`${baseUrl}/confirmations/${occId}/confirm`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  }).then((r) => r.json());
  assert.equal(unavailRes.status, 'unavailable');
  assert.ok(unavailRes.alternative_food_item);

  const approveRes = await fetch(`${baseUrl}/confirmations/${occId}/approve-alternative`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  }).then((r) => r.json());
  assert.equal(approveRes.status, 'confirmed');
});

test('Customizable AI Food Budget: supports presets, custom values up to ₹10,000, rejects invalid inputs, and enforces total_payable', async () => {
  resetDemoState(true);
  const authHeaders = await getDemoAuthHeaders();

  const validBudgets = [100, 300, 375, 500, 1000, 1250, 2000, 10000];
  for (const budget of validBudgets) {
    const saveRes = await fetch(`${baseUrl}/preferences`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        daily_budget: budget,
        dietary_type: 'any',
        preferred_cuisines: ['North Indian', 'South Indian'],
        variety_preference: 'balanced',
      }),
    });
    assert.equal(saveRes.status, 200, `Budget ₹${budget} should save cleanly`);
    const saved = await saveRes.json();
    assert.equal(saved.preferences.daily_budget, budget);

    const recRes = await fetch(`${baseUrl}/ai/recommend`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ meal_type: 'lunch', daily_budget: budget }),
    });
    assert.equal(recRes.status, 200);
    const rec = await recRes.json();
    if (rec.recommended) {
      assert.ok(
        rec.pricing.total_payable <= budget,
        `total_payable ₹${rec.pricing.total_payable} must not exceed ₹${budget}`
      );
    }
  }

  const invalidBudgets = ['', null, 0, 49, -100, 'abc'];
  for (const bad of invalidBudgets) {
    const badPref = await fetch(`${baseUrl}/preferences`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        daily_budget: bad,
        dietary_type: 'veg',
      }),
    });
    assert.equal(badPref.status, 400, `Invalid preference budget ${JSON.stringify(bad)} must return 400`);

    const badRec = await fetch(`${baseUrl}/ai/recommend`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ meal_type: 'lunch', daily_budget: bad }),
    });
    assert.equal(badRec.status, 400, `Invalid AI recommend budget ${JSON.stringify(bad)} must return 400`);
  }
});
