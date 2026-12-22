import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase12-mcp-test-${Date.now()}.json`);

import { resetDemoState, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import app from '../src/app.js';
import { clearMcpTraces, swiggyMcpService } from '../src/services/swiggyMcpService.js';
import {
  createUserSchedule,
  generateOccurrencesForSchedule,
} from '../src/services/scheduleService.js';
import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from '../src/utils/timezone.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  clearMcpTraces();
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

function getNextWeekdayDateStr(targetWeekday, minDaysAhead = 1) {
  const base = addDaysToDateStr(getTodayIstDateStr(), minDaysAhead);
  const currentWd = getWeekdayFromDateStr(base);
  const delta = (targetWeekday - currentWd + 7) % 7;
  return addDaysToDateStr(base, delta);
}

async function loginDemo(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
  const data = await res.json();
  return data.access_token;
}

test('Phase 12: Swiggy MCP tools/list, sandbox filtering, live HTTP transport & graceful fallback', async () => {
  resetDemoState(true);
  clearMcpTraces();

  const listRes = await swiggyMcpService.listTools();
  assert.equal(listRes.mode, 'sandbox');
  assert.equal(listRes.tools.length, 6);
  assert.deepEqual(
    listRes.tools.map((t) => t.name),
    [
      'swiggy_get_saved_addresses',
      'swiggy_search_menu',
      'swiggy_verify_item',
      'swiggy_create_cart',
      'swiggy_report_demand_adjustment',
      'swiggy_track_order',
    ]
  );

  // Filter veg lunch items under ₹125
  const searchRes = await swiggyMcpService.searchRestaurantsAndMenu({
    userId: DEMO_USER_ID,
    vegOnly: true,
    mealType: 'lunch',
    maxPrice: 125,
  });
  assert.ok(searchRes.food_items.length >= 2);
  for (const item of searchRes.food_items) {
    assert.equal(item.dietary_type, 'veg');
  }

  // Simulate live HTTP JSON-RPC transport via fetchOverride
  let seenAuth = null;
  const liveRes = await swiggyMcpService.verifyItemAvailabilityAndPrice(
    {
      userId: DEMO_USER_ID,
      itemId: '20000000-0000-4000-8000-000000000001',
      campusBatch: true,
    },
    {
      fetchOverride: async (_url, init) => {
        seenAuth = init.headers?.Authorization || null;
        return {
          ok: true,
          async json() {
            return {
              jsonrpc: '2.0',
              id: 'live-1',
              result: {
                structuredContent: {
                  found: true,
                  available: true,
                  item: {
                    id: '20000000-0000-4000-8000-000000000001',
                    name: 'Paneer Rice Bowl',
                    restaurant_id: '10000000-0000-4000-8000-000000000001',
                    restaurant_name: 'Hostel Bowl Co.',
                    price: 115,
                    delivery_fee: 15,
                    availability_status: true,
                    restaurant_available: true,
                  },
                  pricing: {
                    item_price: 115,
                    delivery_fee: 0,
                    platform_fee: 5,
                    fees_total: 5,
                    campus_batch: true,
                    student_rewards_savings: 15,
                    total_payable: 120,
                  },
                },
                content: [{ type: 'text', text: 'Live MCP verified Paneer Rice Bowl at ₹120' }],
              },
            };
          },
        };
      },
    }
  );
  assert.equal(liveRes.mode, 'live');
  assert.equal(liveRes.transport, 'streamable-http');
  assert.equal(liveRes.pricing.total_payable, 120);
  assert.equal(seenAuth, null); // no token leaked when unset

  // Simulate remote MCP timeout/error -> deterministic sandbox fallback
  const fallbackRes = await swiggyMcpService.verifyItemAvailabilityAndPrice(
    {
      userId: DEMO_USER_ID,
      itemId: '20000000-0000-4000-8000-000000000001',
      campusBatch: true,
    },
    {
      fetchOverride: async () => {
        throw new Error('ECONNREFUSED');
      },
    }
  );
  assert.equal(fallbackRes.mode, 'sandbox');
  assert.equal(fallbackRes.transport, 'sandbox_fallback');
  assert.equal(fallbackRes.available, true);
  assert.equal(fallbackRes.pricing.total_payable, 120);
});

test('Phase 12: /api/mcp/* enforces 401 auth and strict per-user anti-IDOR trace scoping', async () => {
  resetDemoState(true);
  clearMcpTraces();

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const unauthStatus = await fetch(`${baseUrl}/api/mcp/status`);
    assert.equal(unauthStatus.status, 401);
    const unauthTraces = await fetch(`${baseUrl}/api/mcp/traces`);
    assert.equal(unauthTraces.status, 401);
    const unauthAddrs = await fetch(`${baseUrl}/api/mcp/addresses`);
    assert.equal(unauthAddrs.status, 401);

    const tokenA = await loginDemo(baseUrl);
    const regBRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Hostel Peer B',
        email: `peer-b-${Date.now()}@campus.edu`,
        password: 'Password123!',
      }),
    });
    const regB = await regBRes.json();
    const tokenB = regB.access_token;

    // User A performs MCP-backed actions
    const catRes = await fetch(`${baseUrl}/api/catalogue`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(catRes.status, 200);
    const catBody = await catRes.json();
    assert.equal(catBody.mcp_mode, 'sandbox');

    const aiRes = await fetch(`${baseUrl}/api/ai/recommend`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ meal_type: 'lunch' }),
    });
    assert.equal(aiRes.status, 200);

    const tracesARes = await fetch(`${baseUrl}/api/mcp/traces`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(tracesARes.status, 200);
    const tracesABody = await tracesARes.json();
    assert.ok(tracesABody.traces.length >= 2);
    assert.ok(tracesABody.traces.some((t) => t.tool_name === 'swiggy_search_menu'));

    // User B must never see User A's traces
    const tracesBRes = await fetch(`${baseUrl}/api/mcp/traces`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(tracesBRes.status, 200);
    const tracesBBody = await tracesBRes.json();
    assert.equal(tracesBBody.traces.length, 0);
  } finally {
    server.close();
  }
});

test('Phase 12: Campus Batch Delivery applies ₹0 delivery Student Rewards & MCP cart handoff end-to-end', async () => {
  resetDemoState(true);
  clearMcpTraces();

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const token = await loginDemo(baseUrl);
    const futureDate = getNextWeekdayDateStr(3, 2);
    const wd = getWeekdayFromDateStr(futureDate);

    // 1. Standard non-batch schedule preserves exact base ₹135 pricing
    const regularCreated = await createUserSchedule(DEMO_USER_ID, {
      title: 'Standard Paneer Lunch',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [wd],
      timezone: 'Asia/Kolkata',
      campus_batch: false,
    });
    assert.equal(regularCreated.schedule.saved_dish_price, 135);
    assert.equal(regularCreated.schedule.campus_batch, false);

    // 2. Campus Batch dinner schedule applies ₹0 delivery via Swiggy Student Rewards
    const batchCreated = await createUserSchedule(DEMO_USER_ID, {
      title: 'Campus Batch Study Dinner',
      meal_type: 'dinner',
      preferred_time: '21:15',
      selection_mode: 'fixed',
      fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
      weekdays: [wd],
      timezone: 'Asia/Kolkata',
      campus_batch: true,
    });
    assert.equal(batchCreated.schedule.campus_batch, true);
    assert.equal(batchCreated.schedule.saved_dish_price, 120);

    const batchOccs = await generateOccurrencesForSchedule(batchCreated.schedule, {
      startDateStr: futureDate,
      daysAhead: 2,
    });
    assert.ok(batchOccs.length >= 1);
    const targetOcc = batchOccs[0];
    assert.equal(targetOcc.total_amount, 120);
    assert.equal(targetOcc.campus_batch, true);

    // Confirm occurrence -> verifies live price via MCP, fetches campus hostel address, creates cart handoff
    const confirmRes = await fetch(`${baseUrl}/api/confirmations/${targetOcc.id}/confirm`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();

    assert.equal(confirmBody.pricing.delivery_fee, 0);
    assert.equal(confirmBody.pricing.student_rewards_savings, 15);
    assert.equal(confirmBody.pricing.total_payable, 120);
    assert.ok(confirmBody.mcp_cart?.cart_id?.startsWith('swg-cart-'));
    assert.equal(confirmBody.mcp_cart?.student_rewards_applied, true);
    assert.match(confirmBody.mcp_cart?.address_label || '', /Hostel|Campus|Library/i);

    // Order history records Student Rewards savings and MCP cart reference
    const histRes = await fetch(`${baseUrl}/api/orders/history`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.equal(histBody.order_history.length, 1);
    assert.equal(histBody.order_history[0].total_amount, 120);
    assert.equal(histBody.order_history[0].campus_batch, true);
    assert.equal(histBody.order_history[0].student_rewards_savings, 15);
    assert.equal(histBody.order_history[0].mcp_cart_id, confirmBody.mcp_cart.cart_id);

    // MCP traces show verify + address + cart creation for this user
    const tracesRes = await fetch(`${baseUrl}/api/mcp/traces`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const tracesBody = await tracesRes.json();
    const traceTools = new Set(tracesBody.traces.map((t) => t.tool_name));
    assert.ok(traceTools.has('swiggy_verify_item'));
    assert.ok(traceTools.has('swiggy_get_saved_addresses'));
    assert.ok(traceTools.has('swiggy_create_cart'));
  } finally {
    server.close();
  }
});
