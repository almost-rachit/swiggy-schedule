import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-payment-test-${Date.now()}.json`);

import app from '../src/app.js';
import { resetDemoState, setDemoDbPath } from '../src/db/scheduleStore.js';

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

test('Create Fixed Food schedule with UPI and AI Food schedule with COD, edit, reload, and confirm', async () => {
  resetDemoState(true);
  const loginRes = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' }).then((r) =>
    r.json()
  );
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginRes.access_token}`,
  };

  // 1. Create Fixed Food schedule with UPI
  const upiRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'UPI Fixed Lunch',
      meal_type: 'lunch',
      preferred_time: '23:55',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      payment_method: 'upi',
      weekdays: [0, 1, 2],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(upiRes.status, 201);
  const upiJson = await upiRes.json();
  assert.equal(upiJson.schedule.payment_method, 'upi');

  // 2. Create AI Food schedule with COD
  const codRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'COD AI Dinner',
      meal_type: 'dinner',
      preferred_time: '23:55',
      selection_mode: 'ai',
      payment_method: 'cod',
      weekdays: [3, 4, 5, 6],
      timezone: 'Asia/Kolkata',
    }),
  });
  assert.equal(codRes.status, 201);
  const codJson = await codRes.json();
  assert.equal(codJson.schedule.payment_method, 'cod');

  // 3. Edit UPI schedule to COD
  const editRes = await fetch(`${baseUrl}/schedules/${upiJson.schedule.id}`, {
    method: 'PUT',
    headers: authHeaders,
    body: JSON.stringify({ payment_method: 'cod' }),
  });
  assert.equal(editRes.status, 200);
  const editJson = await editRes.json();
  assert.equal(editJson.schedule.payment_method, 'cod');

  // 4. Refresh / reload persistence check
  setDemoDbPath(tempDemoDb);
  const listJson = await fetch(`${baseUrl}/schedules`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  const reloaded = listJson.schedules.find((s) => s.id === upiJson.schedule.id);
  assert.equal(reloaded.payment_method, 'cod');

  // 5. Confirm COD AI occurrence and verify payment_method in confirmation & order_history
  const confList = await fetch(`${baseUrl}/confirmations`, { headers: authHeaders }).then((r) =>
    r.json()
  );
  const codOcc = confList.confirmations.find((c) => c.schedule_id === codJson.schedule.id);
  assert.equal(codOcc.payment_method, 'cod');

  const confirmRes = await fetch(`${baseUrl}/confirmations/${codOcc.id}/confirm`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  }).then((r) => r.json());
  assert.equal(confirmRes.status, 'confirmed');
  assert.equal(confirmRes.is_simulated, true);
  assert.equal(confirmRes.history.payment_method, 'cod');
});

test('Schedules without payment_method default safely to upi and invalid payment_method is rejected', async () => {
  resetDemoState(true);
  const loginRes = await fetch(`${baseUrl}/auth/demo-login`, { method: 'POST' }).then((r) =>
    r.json()
  );
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${loginRes.access_token}`,
  };

  const defaultRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Default Payment Plan',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'ai',
      weekdays: [1],
    }),
  });
  assert.equal(defaultRes.status, 201);
  const defaultJson = await defaultRes.json();
  assert.equal(defaultJson.schedule.payment_method, 'upi');

  const badRes = await fetch(`${baseUrl}/schedules`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Invalid Payment Plan',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'ai',
      payment_method: 'card_cvv',
      weekdays: [1],
    }),
  });
  assert.equal(badRes.status, 400);
});
