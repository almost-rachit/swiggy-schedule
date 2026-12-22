import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-smart-recs-'));
process.env.DEMO_MODE = 'true';
process.env.DEMO_DB_PATH = path.join(tmpDir, 'demo-db.json');
process.env.NODE_ENV = 'test';

const { default: app } = await import('../src/app.js');
const { scoreDish } = await import('../src/services/recommendationService.js');

async function startTestServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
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

test('Smart Recommendations: unauthenticated requests return 401', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const r1 = await fetch(`${baseUrl}/api/recommendations/personalized`);
    assert.equal(r1.status, 401);
    const r2 = await fetch(
      `${baseUrl}/api/recommendations/alternatives?dishId=20000000-0000-4000-8000-000000000009`
    );
    assert.equal(r2.status, 401);
  } finally {
    server.close();
  }
});

test('Smart Recommendations: veg guard, preferences persistence, nutrition & spice ranking', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const { token } = await loginDemo(baseUrl);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // Update preferences with high_protein + medium spice + pure veg
    const putRes = await fetch(`${baseUrl}/api/preferences`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        dietary_type: 'veg',
        spice_level: 'medium',
        nutrition_focus: 'high_protein',
        preferred_cuisines: ['North Indian'],
        daily_budget: 150,
      }),
    });
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json();
    assert.equal(putBody.preferences.nutrition_focus, 'high_protein');
    assert.equal(putBody.preferences.spice_level, 'medium');

    // Fetch personalized picks
    const recRes = await fetch(
      `${baseUrl}/api/recommendations/personalized?mealType=lunch&limit=6`,
      { headers }
    );
    assert.equal(recRes.status, 200);
    const recBody = await recRes.json();
    assert.ok(recBody.recommendations.length > 0);

    // Every dish must be veg and available
    for (const dish of recBody.recommendations) {
      assert.equal(dish.dietary_type, 'veg', `${dish.name} must be veg`);
      assert.equal(dish.available, true, `${dish.name} must be available`);
      assert.ok(dish.reason_tags.length >= 1 && dish.reason_tags.length <= 2);
      assert.ok(
        dish.reason_tags.every((t) => !t.includes('—')),
        'reason tags must not contain em-dashes'
      );
    }

    // Paneer Rice Bowl (veg, medium, high_protein 22g, North Indian) should rank #1
    assert.equal(recBody.recommendations[0].name, 'Paneer Rice Bowl');

    // Check egg alias works on PUT /api/preferences
    const eggRes = await fetch(`${baseUrl}/api/preferences`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        dietary_preference: 'egg',
        spice_level: 'spicy',
        nutrition_focus: 'high_protein',
        daily_budget: 160,
      }),
    });
    assert.equal(eggRes.status, 200);
    const eggBody = await eggRes.json();
    assert.equal(eggBody.preferences.dietary_type, 'eggetarian');

    // Restore veg default for subsequent tests
    await fetch(`${baseUrl}/api/preferences`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        dietary_type: 'veg',
        spice_level: 'medium',
        nutrition_focus: 'balanced',
        preferred_cuisines: ['North Indian', 'South Indian'],
        daily_budget: 150,
      }),
    });
  } finally {
    server.close();
  }
});

test('Smart Recommendations: unavailable dish alternatives return top 3 available substitutes', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const { token } = await loginDemo(baseUrl);
    const headers = { Authorization: `Bearer ${token}` };
    const unavailableId = '20000000-0000-4000-8000-000000000009';

    const res = await fetch(
      `${baseUrl}/api/recommendations/alternatives?dishId=${unavailableId}&mealType=lunch`,
      { headers }
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.found, true);
    assert.equal(body.target.name, 'Palak Paneer Combo');
    assert.equal(body.target.available, false);
    assert.equal(body.alternatives.length, 3);

    for (const alt of body.alternatives) {
      assert.equal(alt.available, true);
      assert.equal(alt.dietary_type, 'veg');
      assert.notEqual(alt.id, unavailableId);
      assert.ok(alt.reason_tags.length >= 1);
    }
    // Same-cuisine veg dish should be top alternative
    assert.equal(body.alternatives[0].cuisine, 'North Indian');

    // Unknown dish returns 404
    const missing = await fetch(
      `${baseUrl}/api/recommendations/alternatives?dishId=00000000-0000-4000-8000-999999999999`,
      { headers }
    );
    assert.equal(missing.status, 404);
  } finally {
    server.close();
  }
});

test('Smart Recommendations: scoreDish boosts past orders and down-ranks last-24h repeats', () => {
  const item = {
    id: 'dish-a',
    restaurant_id: 'rest-1',
    restaurant_name: 'Hostel Bowl Co.',
    name: 'Rajma Chawal Bowl',
    cuisine: 'North Indian',
    spice_level: 'mild',
    nutrition_tags: ['balanced'],
    approx_protein_grams: 16,
    restaurant_rating: 4.5,
    price: 95,
  };
  const pricing = { total_payable: 115 };
  const preferences = {
    dietary_type: 'veg',
    spice_level: 'mild',
    nutrition_focus: 'balanced',
    preferred_cuisines: ['North Indian'],
    daily_budget: 150,
    liked_food_ids: [],
  };

  const baseline = scoreDish({ item, pricing, preferences, orderSignals: null });

  const withOlderOrder = scoreDish({
    item,
    pricing,
    preferences,
    orderSignals: {
      cuisineCounts: new Map([['north indian', 2]]),
      restaurantCounts: new Map([['rest-1', 2]]),
      dishCounts: new Map([['dish-a', 1]]),
      recent24hDishIds: new Set(),
      avgOrderPrice: 120,
    },
  });

  const withRecent24hOrder = scoreDish({
    item,
    pricing,
    preferences,
    orderSignals: {
      cuisineCounts: new Map([['north indian', 2]]),
      restaurantCounts: new Map([['rest-1', 2]]),
      dishCounts: new Map([['dish-a', 1]]),
      recent24hDishIds: new Set(['dish-a']),
      avgOrderPrice: 120,
    },
  });

  assert.ok(withOlderOrder.score >= baseline.score, 'older order should boost score');
  assert.ok(
    withOlderOrder.reason_tags.includes('Ordered before'),
    'should include Ordered before reason tag'
  );
  assert.ok(
    withRecent24hOrder.score < withOlderOrder.score,
    'recent 24h order should be down-ranked for freshness'
  );
});

test('Dynamic Meal Substitution: Paneer Rice Bowl returns 3 veg substitutes including Rajma/Dal Rice Bowl', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const { token } = await loginDemo(baseUrl);
    const headers = { Authorization: `Bearer ${token}` };
    const paneerId = '20000000-0000-4000-8000-000000000001';

    const res = await fetch(
      `${baseUrl}/api/recommendations/alternatives?dishId=${paneerId}&mealType=lunch&limit=3`,
      { headers }
    );
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.alternatives.length, 3);
    const names = body.alternatives.map((a) => a.name);
    assert.ok(
      names.includes('Rajma Chawal Bowl') || names.includes('Dal Rice Bowl'),
      `Expected Rajma Chawal Bowl or Dal Rice Bowl in substitutes, got: ${names.join(', ')}`
    );
    for (const alt of body.alternatives) {
      assert.equal(alt.dietary_type, 'veg');
      assert.equal(alt.available, true);
      assert.ok(Math.abs(alt.total_payable - body.target.total_payable) <= 30);
    }
  } finally {
    server.close();
  }
});
