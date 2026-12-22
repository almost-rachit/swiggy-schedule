import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-budget-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { normalizeMealAllocation } = await import('../src/services/budgetService.js');

async function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function loginDemo(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@swiggy-scheduled.local', password: 'demo1234' }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return { token: data.access_token || data.token, user: data.user };
}

test('normalizeMealAllocation always sums cleanly to 100%', () => {
  const a = normalizeMealAllocation({ breakfast: 2, lunch: 3, snacks: 1, dinner: 4 });
  assert.equal(a.breakfast + a.lunch + a.snacks + a.dinner, 100);
  assert.equal(a.lunch, 30);

  const fallback = normalizeMealAllocation({ breakfast: 0, lunch: 0, snacks: 0, dinner: 0 });
  assert.equal(fallback.breakfast + fallback.lunch + fallback.snacks + fallback.dinner, 100);
});

test('GET/PUT /api/budget enforces 401, persists settings, computes slots & triggers over-budget alert', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const unauth = await fetch(`${baseUrl}/api/budget`);
    assert.equal(unauth.status, 401);

    const { token } = await loginDemo(baseUrl);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // Generate occurrences so planned spend > 0
    const scheds = await (await fetch(`${baseUrl}/api/schedules`, { headers })).json();
    for (const s of scheds.schedules) {
      await fetch(`${baseUrl}/api/schedules/${s.id}/generate`, { method: 'POST', headers });
    }

    // Read default monthly ₹3,000 budget
    const getRes = await fetch(`${baseUrl}/api/budget`, { headers });
    assert.equal(getRes.status, 200);
    const initial = await getRes.json();
    assert.equal(initial.period, 'monthly');
    assert.equal(initial.limit, 3000);
    assert.equal(initial.slots.length, 4);
    const slotCapSum = initial.slots.reduce((s, slot) => s + slot.allocatedCap, 0);
    assert.equal(slotCapSum, 3000, '4-slot caps must sum exactly to limit');
    assert.ok(initial.planned > 0, 'Expected planned spend from generated occurrences');

    // Lower budget below current planned spend to trigger over-budget state + notification
    const tightLimit = Math.max(50, initial.planned - 150);
    const putRes = await fetch(`${baseUrl}/api/budget`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        budget_period: 'weekly',
        budget_amount: tightLimit,
        meal_allocation: { breakfast: 10, lunch: 40, snacks: 10, dinner: 40 },
        budget_alerts_enabled: true,
      }),
    });
    assert.equal(putRes.status, 200);
    const updated = await putRes.json();
    assert.equal(updated.period, 'weekly');
    assert.equal(updated.limit, tightLimit);
    assert.equal(updated.isOverBudget, true);
    assert.ok(updated.overBudgetBy > 0);

    // Recommendations reflect live remaining budget
    const recRes = await fetch(`${baseUrl}/api/recommendations/personalized?limit=4`, { headers });
    assert.equal(recRes.status, 200);
    const recBody = await recRes.json();
    assert.equal(typeof recBody.remaining_budget, 'number');

    // Over-budget notification emitted with zero em-dashes
    const notifRes = await fetch(`${baseUrl}/api/notifications`, { headers });
    const notifBody = await notifRes.json();
    const budgetAlert = (notifBody.notifications || []).find((n) => n.category === 'budget');
    assert.ok(budgetAlert, 'Expected over-budget notification');
    assert.ok(!budgetAlert.message.includes('—'));

    // Restore ₹3,000 monthly default
    await fetch(`${baseUrl}/api/budget`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        budget_period: 'monthly',
        budget_amount: 3000,
        meal_allocation: { breakfast: 15, lunch: 35, snacks: 15, dinner: 35 },
        budget_alerts_enabled: true,
      }),
    });
  } finally {
    server.close();
  }
});
