import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-availability-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { scheduleStore } = await import('../src/db/scheduleStore.js');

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

test('GET/POST/DELETE /api/availability enforces 401, pauses date ranges, restores on delete & logs MCP demand signal', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const unauth = await fetch(`${baseUrl}/api/availability`);
    assert.equal(unauth.status, 401);

    const { token, user } = await loginDemo(baseUrl);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // Generate upcoming occurrences
    const scheds = await (await fetch(`${baseUrl}/api/schedules`, { headers })).json();
    for (const s of scheds.schedules) {
      await fetch(`${baseUrl}/api/schedules/${s.id}/generate`, { method: 'POST', headers });
    }

    const occs = await scheduleStore.listUserOccurrences(user.id);
    const sortedPending = occs
      .filter((o) => o.status === 'pending_confirmation')
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    assert.ok(sortedPending.length >= 2);
    const targetDate = sortedPending[0].scheduled_date;

    // 1. Pause date range covering targetDate
    const pauseRes = await fetch(`${baseUrl}/api/availability/pause-period`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        startDate: targetDate,
        endDate: targetDate,
        reason: 'travel',
        label: 'Weekend trip home',
      }),
    });
    assert.equal(pauseRes.status, 201);
    const pauseBody = await pauseRes.json();
    assert.ok(pauseBody.skippedCount >= 1);
    assert.equal(pauseBody.estimatedFoodSavedGrams, pauseBody.skippedCount * 350);

    // Verify MCP demand adjustment trace logged
    const mcpRes = await fetch(`${baseUrl}/api/mcp/traces`, { headers });
    const mcpBody = await mcpRes.json();
    const demandTrace = (mcpBody.traces || []).find(
      (t) => t.tool_name === 'swiggy_report_demand_adjustment'
    );
    assert.ok(demandTrace, 'Expected swiggy_report_demand_adjustment trace');

    // 2. Delete pause window -> restores future eligible occurrences
    const delRes = await fetch(`${baseUrl}/api/availability/${pauseBody.period.id}`, {
      method: 'DELETE',
      headers,
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.ok(delBody.restoredCount >= 1);
  } finally {
    server.close();
  }
});
