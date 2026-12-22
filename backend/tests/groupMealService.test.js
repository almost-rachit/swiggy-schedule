import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-groups-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { computeGroupBillSplit } = await import('../src/services/groupMealService.js');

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

test('computeGroupBillSplit sums exact rupees across active members and ignores skipped', () => {
  const group = { campus_batch: false };
  const members = [
    { id: 'm1', user_id: 'u1', display_name: 'A', selected_dish_price: 115, is_skipped: false },
    { id: 'm2', user_id: null, display_name: 'B', selected_dish_price: 95, is_skipped: false },
    { id: 'm3', user_id: null, display_name: 'C', selected_dish_price: 110, is_skipped: false },
    { id: 'm4', user_id: null, display_name: 'D', selected_dish_price: 120, is_skipped: true },
  ];
  const split = computeGroupBillSplit(group, members, 'u1');
  assert.equal(split.activeCount, 3);
  const sum = split.members.reduce((s, m) => s + m.payableTotal, 0);
  assert.equal(sum, split.grandTotal, 'Individual splits must sum exactly to grandTotal');
  assert.equal(split.members[3].payableTotal, 0, 'Skipped member pays 0');
  assert.equal(split.currentUserShare, split.members[0].payableTotal);
  assert.equal(split.totalDeliverySavings, 80); // 3 * 40 - 40
});

test('GET/POST/PATCH /api/groups enforces 401, single-restaurant rule, MCP confirm & personal budget sync', async () => {
  const { server, baseUrl } = await startServer();
  try {
    const unauth = await fetch(`${baseUrl}/api/groups`);
    assert.equal(unauth.status, 401);

    const { token } = await loginDemo(baseUrl);
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // 1. Seeded demo group loads with 3 members and exact split
    const listRes = await fetch(`${baseUrl}/api/groups`, { headers });
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.ok(listBody.groups.length >= 1);
    const group = listBody.groups[0];
    assert.equal(group.restaurant_name, 'Hostel Bowl Co.');
    assert.equal(group.members.length, 3);

    // 2. Single-restaurant guard rejects dish from a different restaurant (Dakshin Express)
    const kabir = group.members.find((m) => m.display_name === 'Kabir');
    const badDishRes = await fetch(`${baseUrl}/api/groups/${group.id}/members/${kabir.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ selected_dish_id: '20000000-0000-4000-8000-000000000003' }),
    });
    assert.equal(badDishRes.status, 400);

    // 3. Valid update from same restaurant updates dish, spice & custom_note
    const goodUpdateRes = await fetch(`${baseUrl}/api/groups/${group.id}/members/${kabir.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        selected_dish_id: '20000000-0000-4000-8000-000000000010',
        spice_level: 'spicy',
        custom_note: 'Extra lemon',
      }),
    });
    assert.equal(goodUpdateRes.status, 200);
    const updatedBody = await goodUpdateRes.json();
    const updatedKabir = updatedBody.group.members.find((m) => m.id === kabir.id);
    assert.equal(updatedKabir.selected_dish_name, 'Chole Masala Rice Bowl');
    assert.equal(updatedKabir.spice_level, 'spicy');
    assert.equal(updatedKabir.custom_note, 'Extra lemon');

    // 4. Confirm group order -> single MCP cart, counts ONLY Demo Student's personal share in budget
    const confirmRes = await fetch(`${baseUrl}/api/groups/${group.id}/confirm`, {
      method: 'POST',
      headers,
    });
    assert.equal(confirmRes.status, 200);
    const confirmBody = await confirmRes.json();
    assert.ok(confirmBody.receipt.cart_id, 'Expected MCP cart_id');
    assert.ok(
      confirmBody.receipt.your_share < confirmBody.receipt.grand_total,
      'Personal share must be less than combined group total'
    );
    assert.equal(confirmBody.budget_summary.spent, confirmBody.receipt.your_share);

    // 5. Create new group with 2 roommates
    const createRes = await fetch(`${baseUrl}/api/groups`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Exam Night Crew',
        restaurant_id: '10000000-0000-4000-8000-000000000002',
        meal_type: 'dinner',
        days_of_week: [2, 4],
        scheduled_time: '21:00',
        member_names: ['Arjun', 'Dev'],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = await createRes.json();
    assert.equal(createdBody.group.name, 'Exam Night Crew');
    assert.equal(createdBody.group.members.length, 3);
  } finally {
    server.close();
  }
});
