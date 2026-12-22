import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-hardening-test-${Date.now()}.json`);

import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { clearMcpTraces, swiggyMcpService } from '../src/services/swiggyMcpService.js';
import { recommendMealForUser } from '../src/services/aiRecommendationService.js';
import { issueDemoToken } from '../src/middleware/authMiddleware.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  clearMcpTraces();
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

test('Hardening: all 6 Swiggy MCP tools return sandbox metadata, validate input, and handle timeout/unknown tool', async () => {
  resetDemoState(true);
  clearMcpTraces();

  const status = swiggyMcpService.getStatus();
  assert.equal(status.mode, 'sandbox');
  assert.equal(status.mode_label, 'SANDBOX');
  assert.equal(status.simulated, true);
  assert.ok(status.disclaimer && status.disclaimer.includes('Simulated Swiggy MCP sandbox'));

  const validCalls = [
    ['swiggy_get_saved_addresses', { userId: DEMO_USER_ID }],
    ['swiggy_search_menu', { vegOnly: true, maxPrice: 150 }],
    ['swiggy_verify_item', { itemId: '20000000-0000-4000-8000-000000000001', campusBatch: true }],
    ['swiggy_create_cart', { userId: DEMO_USER_ID, itemId: '20000000-0000-4000-8000-000000000001' }],
    ['swiggy_report_demand_adjustment', { skippedCount: 2, dateRange: '2026-12-23..2026-12-24', reason: 'travel' }],
    ['swiggy_track_order', { orderId: 'ord-test-1', addressLabel: 'Hostel Block B' }],
  ];

  for (const [toolName, args] of validCalls) {
    const res = await swiggyMcpService.callTool(toolName, args, { userId: DEMO_USER_ID });
    assert.equal(res.ok, true, `${toolName} should succeed`);
    assert.equal(res.mode, 'sandbox', `${toolName} should stay in sandbox mode`);
    assert.equal(res.mode_label, 'SANDBOX');
    assert.equal(res.simulated, true);
    assert.ok(res.disclaimer);
  }

  // Invalid input -> 400 MCP_VALIDATION_ERROR
  await assert.rejects(
    () => swiggyMcpService.callTool('swiggy_verify_item', {}),
    (err) => err.code === 'MCP_VALIDATION_ERROR' && err.status === 400
  );
  await assert.rejects(
    () => swiggyMcpService.callTool('swiggy_report_demand_adjustment', { skippedCount: -1, dateRange: 'today' }),
    (err) => err.code === 'MCP_VALIDATION_ERROR' && err.status === 400
  );
  await assert.rejects(
    () => swiggyMcpService.callTool('swiggy_track_order', { orderId: '' }),
    (err) => err.code === 'MCP_VALIDATION_ERROR' && err.status === 400
  );

  // Unknown tool -> 404 MCP_TOOL_NOT_FOUND
  await assert.rejects(
    () => swiggyMcpService.callTool('swiggy_nonexistent_tool', {}),
    (err) => err.code === 'MCP_TOOL_NOT_FOUND' && err.status === 404
  );

  // Live transport timeout -> graceful sandbox fallback
  const timeoutRes = await swiggyMcpService.callTool(
    'swiggy_track_order',
    { orderId: 'ord-timeout' },
    {
      userId: DEMO_USER_ID,
      timeoutMs: 30,
      fetchOverride: () => new Promise(() => {}),
    }
  );
  assert.equal(timeoutRes.ok, true);
  assert.equal(timeoutRes.mode, 'sandbox');
  assert.equal(timeoutRes.transport, 'sandbox_fallback');
  assert.equal(timeoutRes.trace.metadata.fallback_reason, 'MCP_TIMEOUT');

  // HTTP /api/mcp/call validation & auth check
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const token = issueDemoToken({ id: DEMO_USER_ID, name: 'Rachit (Guest)', email: 'guest@swiggy-schedule.local', is_guest: true });
    const badRes = await fetch(`${baseUrl}/api/mcp/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'swiggy_verify_item', arguments: {} }),
    });
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.equal(badBody.code, 'MCP_VALIDATION_ERROR');

    const unknownRes = await fetch(`${baseUrl}/api/mcp/call`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'swiggy_does_not_exist', arguments: {} }),
    });
    assert.equal(unknownRes.status, 404);
    const unknownBody = await unknownRes.json();
    assert.equal(unknownBody.code, 'MCP_TOOL_NOT_FOUND');
  } finally {
    server.close();
  }
});

test('Hardening: ALLOW_GUEST_LOGIN=false blocks guest login & tokens when DEMO_MODE=false', async () => {
  const prevDemoMode = env.isDemoMode;
  const prevAllowGuest = process.env.ALLOW_GUEST_LOGIN;
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    env.isDemoMode = false;
    process.env.ALLOW_GUEST_LOGIN = 'false';

    const guestLoginRes = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
    assert.equal(guestLoginRes.status, 403);
    const loginBody = await guestLoginRes.json();
    assert.equal(loginBody.code, 'GUEST_LOGIN_DISABLED');

    const token = issueDemoToken({
      id: DEMO_USER_ID,
      email: 'guest@swiggy-schedule.local',
      name: 'Rachit (Guest)',
      is_guest: true,
    });
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 401);
    const meBody = await meRes.json();
    assert.equal(meBody.code, 'GUEST_LOGIN_DISABLED');

    // Re-enable -> guest login works again
    delete process.env.ALLOW_GUEST_LOGIN;
    const okLoginRes = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
    assert.equal(okLoginRes.status, 200);
  } finally {
    env.isDemoMode = prevDemoMode;
    if (prevAllowGuest === undefined) {
      delete process.env.ALLOW_GUEST_LOGIN;
    } else {
      process.env.ALLOW_GUEST_LOGIN = prevAllowGuest;
    }
    server.close();
  }
});

test('Hardening: automation job idempotency prevents duplicate claim', async () => {
  resetDemoState(true);
  const key = `prepare:occ-idem-${Date.now()}`;
  const first = await scheduleStore.upsertAutomationJobIdempotent({
    user_id: DEMO_USER_ID,
    job_type: 'prepare_cart',
    idempotency_key: key,
    status: 'running',
  });
  const second = await scheduleStore.upsertAutomationJobIdempotent({
    user_id: DEMO_USER_ID,
    job_type: 'prepare_cart',
    idempotency_key: key,
    status: 'running',
  });
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(first.job.id, second.job.id);
});

test('Hardening: Gemini fenced JSON grounding and hallucinated dish fallback', async () => {
  resetDemoState(true);
  const catalogue = await scheduleStore.listCatalogue();
  const validItem = catalogue.food_items.find((f) => f.dietary_type === 'veg' && f.availability_status);
  assert.ok(validItem);

  const preferences = {
    dietary_type: 'veg',
    spice_level: 'medium',
    daily_budget: 250,
    preferred_cuisines: [],
    disliked_items: [],
    disliked_food_ids: [],
    liked_food_ids: [],
    variety_preference: 'balanced',
  };

  // Code-fenced valid JSON -> grounded Gemini response
  const fencedClient = {
    interactions: {
      create: async () => ({
        output_text: `\`\`\`json\n{"food_item_id":"${validItem.id}","restaurant_name":"${validItem.restaurant_name}","total_payable":9999,"explanation":"Great veg lunch pick."}\n\`\`\``,
      }),
    },
  };
  const grounded = await recommendMealForUser({
    catalogue: catalogue.food_items,
    preferences,
    mealType: 'lunch',
    geminiClientOverride: fencedClient,
  });
  assert.equal(grounded.recommended, true);
  assert.equal(grounded.catalogue_verified, true);
  // price must always come from server catalogue (not hallucinated 9999)
  assert.notEqual(grounded.pricing.total_payable, 9999);

  // Hallucinated dish ID -> deterministic catalogue fallback
  const hallucinatedClient = {
    interactions: {
      create: async () => ({
        output_text: '{"food_item_id":"fake-dish-id-999","restaurant_name":"Fake Kitchen","total_payable":10,"explanation":"Invented dish"}',
      }),
    },
  };
  const fallback = await recommendMealForUser({
    catalogue: catalogue.food_items,
    preferences,
    mealType: 'lunch',
    geminiClientOverride: hallucinatedClient,
  });
  assert.equal(fallback.recommended, true);
  assert.equal(fallback.source, 'deterministic_fallback');
  assert.equal(fallback.ai_grounding, 'catalogue_fallback');
  assert.equal(fallback.catalogue_verified, true);

  // Malformed JSON -> deterministic catalogue fallback without throwing
  const brokenClient = {
    interactions: {
      create: async () => ({ output_text: '{not valid json!!!' }),
    },
  };
  const brokenFallback = await recommendMealForUser({
    catalogue: catalogue.food_items,
    preferences,
    mealType: 'lunch',
    geminiClientOverride: brokenClient,
  });
  assert.equal(brokenFallback.recommended, true);
  assert.equal(brokenFallback.source, 'deterministic_fallback');
  assert.equal(brokenFallback.ai_grounding, 'catalogue_fallback');
});

test('Hardening: POST /api/schedules as Rachit (Guest) returns 201 even when DEMO_MODE=false', async () => {
  resetDemoState(true);
  const prevDemoMode = env.isDemoMode;
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    env.isDemoMode = false;
    const guestLoginRes = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
    assert.equal(guestLoginRes.status, 200);
    const { access_token: token } = await guestLoginRes.json();

    // Check guest login idempotency: second login does not duplicate schedules or groups
    const schedRes1 = await fetch(`${baseUrl}/api/schedules`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const schedBody1 = await schedRes1.json();
    const initialSchedCount = (schedBody1.schedules || []).length;
    assert.ok(initialSchedCount >= 1, `expected seeded guest schedules, got ${initialSchedCount}`);

    const login2 = await (await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' })).json();
    const schedRes2 = await fetch(`${baseUrl}/api/schedules`, {
      headers: { Authorization: `Bearer ${login2.access_token}` },
    });
    const schedBody2 = await schedRes2.json();
    assert.equal((schedBody2.schedules || []).length, initialSchedCount);

    const groupsRes = await fetch(`${baseUrl}/api/groups`, {
      headers: { Authorization: `Bearer ${login2.access_token}` },
    });
    assert.equal(groupsRes.status, 200);
    const groupsBody = await groupsRes.json();
    assert.ok((groupsBody.groups || []).length >= 1, 'expected at least 1 seeded guest group');

    const createRes = await fetch(`${baseUrl}/api/schedules`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: 'Guest Lunch Plan',
        meal_type: 'lunch',
        preferred_time: '15:30',
        selection_mode: 'fixed',
        fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
        weekdays: [1, 2, 3, 4, 5],
        timezone: 'Asia/Kolkata',
        campus_batch: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const body = await createRes.json();
    assert.equal(body.schedule?.title, 'Guest Lunch Plan');

    // Confirm and Skip guest occurrences work cleanly when DEMO_MODE=false
    const occs = body.generated_occurrences || [];
    assert.ok(occs.length >= 2, 'expected at least 2 generated occurrences');

    const confirmRes = await fetch(`${baseUrl}/api/confirmations/${occs[0].id}/confirm`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.equal(confirmBody.occurrence?.status, 'confirmed');

    // Cancel an already confirmed order and verify status + ₹0 restored history total
    const cancelRes = await fetch(`${baseUrl}/api/confirmations/${occs[0].id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(cancelRes.status, 200);
    const cancelBody = await cancelRes.json();
    assert.equal(cancelBody.occurrence?.status, 'cancelled');
    assert.equal(cancelBody.history?.total_amount, 0);

    const skipRes = await fetch(`${baseUrl}/api/confirmations/${occs[1].id}/skip`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(skipRes.status, 200);
    const skipBody = await skipRes.json();
    assert.equal(skipBody.occurrence?.status, 'skipped');

    // Verify deterministic guest occurrence ID stays identical across fresh creation
    const freshA = await scheduleStore.createOccurrenceIdempotent({
      user_id: DEMO_USER_ID,
      schedule_id: 'sched-deterministic-check',
      scheduled_date: '2026-12-28',
      confirmation_deadline: '2026-12-28T07:00:00.000Z',
    });
    resetDemoState(true);
    const freshB = await scheduleStore.createOccurrenceIdempotent({
      user_id: DEMO_USER_ID,
      schedule_id: 'sched-deterministic-check',
      scheduled_date: '2026-12-28',
      confirmation_deadline: '2026-12-28T07:00:00.000Z',
    });
    assert.equal(freshA.occurrence.id, freshB.occurrence.id);
  } finally {
    env.isDemoMode = prevDemoMode;
    server.close();
  }
});
