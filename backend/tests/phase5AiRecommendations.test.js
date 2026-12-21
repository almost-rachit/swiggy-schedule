import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase5-ai-test-${Date.now()}.json`);

import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import app from '../src/app.js';
import {
  filterEligibleCatalogue,
  recommendMealForUser,
} from '../src/services/aiRecommendationService.js';
import {
  createUserSchedule,
  generateOccurrencesForSchedule,
  refreshPendingAiOccurrencesForUser,
  setScheduleActiveState,
} from '../src/services/scheduleService.js';
import {
  confirmOccurrence,
  regenerateAiOccurrence,
  skipOccurrence,
} from '../src/services/confirmationService.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

function makeMockGemini(outputOrErr) {
  return {
    interactions: {
      async create() {
        if (outputOrErr instanceof Error) throw outputOrErr;
        return { output_text: outputOrErr };
      },
    },
  };
}

async function loginDemo(baseUrl) {
  const res = await fetch(`${baseUrl}/api/auth/demo-login`, { method: 'POST' });
  const data = await res.json();
  return data.access_token;
}

test('Phase 05: Strict dietary rules (veg, vegan, eggetarian) and dislike exclusion', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();

  // Vegan excludes Paneer Rice Bowl (dairy) and Mini Veg Thali (is_vegan: false) and all egg/chicken dishes
  const veganEligible = filterEligibleCatalogue({
    catalogue,
    preferences: {
      daily_budget: 300,
      dietary_type: 'vegan',
      disliked_items: [],
      disliked_food_ids: [],
    },
    mealType: 'lunch',
  });
  assert.ok(veganEligible.length >= 3);
  for (const item of veganEligible) {
    assert.equal(item.dietary_type, 'veg');
    assert.equal(item.is_vegan, true);
  }

  // Eggetarian includes veg + Homestyle Egg Curry Meal, but excludes Pepper Chicken Rice Bowl
  const eggEligible = filterEligibleCatalogue({
    catalogue,
    preferences: {
      daily_budget: 300,
      dietary_type: 'eggetarian',
      disliked_items: [],
      disliked_food_ids: [],
    },
    mealType: 'lunch',
  });
  const ids = new Set(eggEligible.map((i) => i.id));
  assert.ok(ids.has('20000000-0000-4000-8000-000000000005'), 'Egg Curry allowed for eggetarian');
  assert.ok(
    !ids.has('20000000-0000-4000-8000-000000000007'),
    'Chicken bowl blocked for eggetarian'
  );

  // Disliked dish IDs & ingredients are strictly excluded
  const filteredDisliked = filterEligibleCatalogue({
    catalogue,
    preferences: {
      daily_budget: 300,
      dietary_type: 'veg',
      disliked_items: ['Rajma'],
      disliked_food_ids: ['20000000-0000-4000-8000-000000000001'],
    },
    mealType: 'lunch',
  });
  assert.ok(!filteredDisliked.some((i) => i.id === '20000000-0000-4000-8000-000000000001'));
  assert.ok(!filteredDisliked.some((i) => /rajma/i.test(i.name)));
});

test('Phase 05: Per-schedule ai_budget enforcement & graceful zero-match handling', async () => {
  resetDemoState(true);
  // Global budget is generous (₹300), but schedule caps ai_budget at ₹120
  await scheduleStore.upsertFoodPreferences(DEMO_USER_ID, {
    daily_budget: 300,
    dietary_type: 'veg',
    spice_level: 'medium',
    preferred_cuisines: ['North Indian', 'South Indian'],
    disliked_items: [],
  });

  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Tight Budget AI Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    ai_budget: 120,
    weekdays: [1, 3],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2027-02-01',
    daysAhead: 5,
    geminiClientOverride: null,
  });

  assert.equal(occs.length, 2);
  for (const occ of occs) {
    assert.ok(occ.total_amount <= 120, `Expected <= 120, got ₹${occ.total_amount}`);
    assert.ok(Array.isArray(occ.ai_reasoning) && occ.ai_reasoning.length > 0);
  }

  // Zero-match returns safe_fallback with actionable explanation
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const emptyRec = await recommendMealForUser({
    catalogue,
    preferences: { daily_budget: 80, dietary_type: 'vegan', spice_level: 'mild' },
    mealType: 'lunch',
    geminiClientOverride: null,
  });
  assert.equal(emptyRec.recommended, false);
  assert.equal(emptyRec.fallback, true);
  assert.equal(emptyRec.source, 'safe_fallback');
  assert.ok(emptyRec.reasons.length > 0);
  assert.match(emptyRec.explanation, /raise your budget|relax/i);
});

test('Phase 05: Gemini path + deterministic fallback + spice & variety rotation', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const prefs = {
    daily_budget: 160,
    dietary_type: 'veg',
    spice_level: 'spicy',
    preferred_cuisines: ['Chinese', 'Biryani'],
    disliked_items: [],
    variety_preference: 'high_variety',
  };

  // 1. Valid Gemini candidate returns structured reasons + matched tags
  const goodGemini = makeMockGemini(
    JSON.stringify({
      food_item_id: '20000000-0000-4000-8000-000000000006',
      restaurant_name: 'Wok & Roll Hostel Kitchen',
      total_payable: 135,
      explanation: 'Spicy Veg Hakka Noodles fits your spice and budget profile.',
      reasoning_bullets: ['Matches Veg & Spicy profile', 'Within ₹160 budget'],
    })
  );
  const geminiRes = await recommendMealForUser({
    catalogue,
    preferences: prefs,
    mealType: 'lunch',
    geminiClientOverride: goodGemini,
  });
  assert.equal(geminiRes.source, 'gemini_api');
  assert.deepEqual(geminiRes.reasons, ['Matches Veg & Spicy profile', 'Within ₹160 budget']);
  assert.ok(geminiRes.matched_tags.length > 0);

  // 2. Fallback rotates away from recent dish AND recent restaurant when Gemini errors
  const fallbackRes = await recommendMealForUser({
    catalogue,
    preferences: prefs,
    mealType: 'lunch',
    recentFoodIds: ['20000000-0000-4000-8000-000000000006'],
    recentRestaurantIds: ['10000000-0000-4000-8000-000000000004'],
    geminiClientOverride: makeMockGemini(new Error('Gemini rate limit')),
  });
  assert.equal(fallbackRes.source, 'deterministic_fallback');
  assert.notEqual(fallbackRes.food_item.id, '20000000-0000-4000-8000-000000000006');
  assert.notEqual(
    fallbackRes.food_item.restaurant_id,
    '10000000-0000-4000-8000-000000000004'
  );
});

test('Phase 05: Regenerate (Swap Meal) endpoint + confirmed/skipped/paused guards', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const token = await loginDemo(baseUrl);
    await scheduleStore.upsertFoodPreferences(DEMO_USER_ID, {
      daily_budget: 200,
      dietary_type: 'veg',
      spice_level: 'medium',
      preferred_cuisines: ['North Indian', 'South Indian'],
      disliked_items: [],
    });

    const { schedule } = await createUserSchedule(DEMO_USER_ID, {
      title: 'Swap Meal AI Schedule',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'ai',
      ai_budget: 160,
      weekdays: [1, 3],
      start_date: '2027-03-01',
      timezone: 'Asia/Kolkata',
    });

    const occs = await generateOccurrencesForSchedule(schedule, {
      startDateStr: '2027-03-01',
      daysAhead: 5,
      geminiClientOverride: null,
    });
    assert.equal(occs.length, 2);
    const firstFoodId = occs[0].food_item_id;

    // 1. Swap via API picks a different eligible dish
    const swapRes = await fetch(`${baseUrl}/api/confirmations/${occs[0].id}/regenerate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(swapRes.status, 200);
    const swapBody = await swapRes.json();
    assert.notEqual(swapBody.occurrence.food_item_id, firstFoodId);
    assert.ok(swapBody.occurrence.total_amount <= 160);
    assert.ok(Array.isArray(swapBody.occurrence.ai_reasoning));

    // 2. Paused schedule -> swap must be blocked (409)
    await scheduleStore.updateSchedule(schedule.id, DEMO_USER_ID, { active: false });
    const pausedSwapRes = await fetch(`${baseUrl}/api/confirmations/${occs[0].id}/regenerate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(pausedSwapRes.status, 409);
    await scheduleStore.updateSchedule(schedule.id, DEMO_USER_ID, { active: true });

    // 3. Skip second occurrence -> swap must be blocked (409)
    await skipOccurrence(DEMO_USER_ID, occs[1].id);
    await assert.rejects(
      () => regenerateAiOccurrence(DEMO_USER_ID, occs[1].id),
      /skipped/i
    );

    // 4. Confirm first occurrence -> swap must be blocked (409)
    await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
      now: new Date('2027-03-01T07:05:00.000Z'),
    });
    await assert.rejects(
      () => regenerateAiOccurrence(DEMO_USER_ID, occs[0].id),
      /already confirmed/i
    );
  } finally {
    server.close();
  }
});

test('Phase 05: Feedback persistence & preference update re-scores only future pending AI occurrences', async () => {
  resetDemoState(true);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const token = await loginDemo(baseUrl);
    const { schedule } = await createUserSchedule(DEMO_USER_ID, {
      title: 'Preference Re-score Schedule',
      meal_type: 'lunch',
      preferred_time: '13:00',
      selection_mode: 'ai',
      weekdays: [1, 3],
      start_date: '2027-04-05',
      timezone: 'Asia/Kolkata',
    });

    const occs = await generateOccurrencesForSchedule(schedule, {
      startDateStr: '2027-04-05',
      daysAhead: 5,
      geminiClientOverride: null,
    });
    assert.equal(occs.length, 2);

    // Confirm first occurrence; leave second pending
    await confirmOccurrence(DEMO_USER_ID, occs[0].id, {
      now: new Date('2027-04-05T07:05:00.000Z'),
    });
    const confirmedBefore = await scheduleStore.getOccurrenceById(occs[0].id, DEMO_USER_ID);
    const pendingDishId = occs[1].food_item_id;

    // Dislike the second occurrence's dish with occurrence_id -> persists + auto-swaps it
    const fbRes = await fetch(`${baseUrl}/api/ai/feedback`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        food_item_id: pendingDishId,
        action: 'dislike',
        occurrence_id: occs[1].id,
      }),
    });
    assert.equal(fbRes.status, 200);
    const fbBody = await fbRes.json();
    assert.ok(fbBody.preferences.disliked_food_ids.includes(pendingDishId));
    assert.ok(fbBody.swapped);
    assert.notEqual(fbBody.swapped.occurrence.food_item_id, pendingDishId);

    // Switch dietary_type to vegan via PUT /api/preferences -> pending updates to vegan, confirmed stays intact!
    const putPrefRes = await fetch(`${baseUrl}/api/preferences`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dietary_type: 'vegan',
        spice_level: 'mild',
        preferred_cuisines: ['North Indian', 'South Indian'],
        disliked_items: [],
        daily_budget: 200,
        meal_type: 'lunch',
        variety_preference: 'high_variety',
      }),
    });
    assert.equal(putPrefRes.status, 200);
    const putPrefBody = await putPrefRes.json();
    assert.equal(putPrefBody.preferences.dietary_type, 'vegan');
    assert.equal(putPrefBody.preferences.spice_level, 'mild');

    await refreshPendingAiOccurrencesForUser(DEMO_USER_ID, {
      now: new Date('2027-04-04T00:00:00.000Z'),
    });

    const confirmedAfter = await scheduleStore.getOccurrenceById(occs[0].id, DEMO_USER_ID);
    assert.equal(confirmedAfter.food_item_id, confirmedBefore.food_item_id);

    const pendingAfter = await scheduleStore.getOccurrenceById(occs[1].id, DEMO_USER_ID);
    const pendingFood = await scheduleStore.getFoodItemById(pendingAfter.food_item_id);
    assert.equal(pendingFood.is_vegan, true);
  } finally {
    server.close();
  }
});
