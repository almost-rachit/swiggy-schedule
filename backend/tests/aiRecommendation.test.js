import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'os';
import path from 'path';

const tempDemoDb = path.join(os.tmpdir(), `swiggy-phase4-test-${Date.now()}.json`);

import { resetDemoState, scheduleStore, setDemoDbPath } from '../src/db/scheduleStore.js';
import { DEMO_USER_ID } from '../src/db/demoSeed.js';
import {
  calculatePricing,
  recommendMealForUser,
  validateAiCandidate,
} from '../src/services/aiRecommendationService.js';
import { createUserSchedule, generateOccurrencesForSchedule } from '../src/services/scheduleService.js';

setDemoDbPath(tempDemoDb);

test.after(() => {
  if (fs.existsSync(tempDemoDb)) {
    fs.unlinkSync(tempDemoDb);
  }
});

function makeMockGeminiClient(responseTextOrError) {
  return {
    interactions: {
      async create() {
        if (responseTextOrError instanceof Error) {
          throw responseTextOrError;
        }
        return { output_text: responseTextOrError };
      },
    },
  };
}

test('Valid recommendation within budget using Gemini mock client', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const prefs = {
    daily_budget: 150,
    dietary_type: 'veg',
    preferred_cuisines: ['North Indian'],
    disliked_items: [],
    variety_preference: 'balanced',
  };

  const mockGemini = makeMockGeminiClient(
    JSON.stringify({
      food_item_id: '20000000-0000-4000-8000-000000000001',
      restaurant_name: 'Hostel Bowl Co.',
      total_payable: 135,
      explanation: 'Paneer Rice Bowl fits your ₹150 veg budget.',
    })
  );

  const res = await recommendMealForUser({
    catalogue,
    preferences: prefs,
    mealType: 'lunch',
    geminiClientOverride: mockGemini,
  });

  assert.equal(res.recommended, true);
  assert.equal(res.fallback, false);
  assert.equal(res.source, 'gemini_api');
  assert.equal(res.food_item.id, '20000000-0000-4000-8000-000000000001');
  assert.equal(res.pricing.total_payable, 135);
});

test('Recommendation exceeding budget is rejected by validateAiCandidate', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  // Rajma Chawal Bowl = 95 + 15 + 5 = 115 total. Budget = 100 -> must reject!
  const check = validateAiCandidate({
    candidate: { food_item_id: '20000000-0000-4000-8000-000000000002' },
    catalogue,
    preferences: { daily_budget: 100, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
  });

  assert.equal(check.valid, false);
  assert.match(check.reason, /exceeds daily budget/i);
});

test('Invalid food item ID is rejected', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const check = validateAiCandidate({
    candidate: { food_item_id: 'non-existent-id-999' },
    catalogue,
    preferences: { daily_budget: 200, dietary_type: 'any', disliked_items: [] },
    mealType: 'lunch',
  });

  assert.equal(check.valid, false);
  assert.match(check.reason, /invalid or unknown/i);
});

test('Unavailable food item is rejected', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const modifiedCatalogue = catalogue.map((item) =>
    item.id === '20000000-0000-4000-8000-000000000001'
      ? { ...item, availability_status: false }
      : item
  );

  const check = validateAiCandidate({
    candidate: { food_item_id: '20000000-0000-4000-8000-000000000001' },
    catalogue: modifiedCatalogue,
    preferences: { daily_budget: 200, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
  });

  assert.equal(check.valid, false);
  assert.match(check.reason, /unavailable/i);
});

test('Dietary restriction is respected (veg user cannot receive non-veg item)', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  // 20000000-0000-4000-8000-000000000005 is Homestyle Egg Curry Meal (non_veg)
  const check = validateAiCandidate({
    candidate: { food_item_id: '20000000-0000-4000-8000-000000000005' },
    catalogue,
    preferences: { daily_budget: 200, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
  });

  assert.equal(check.valid, false);
  assert.match(check.reason, /vegetarian/i);
});

test('No eligible meals returns a safe fallback', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const res = await recommendMealForUser({
    catalogue,
    preferences: { daily_budget: 50, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
    geminiClientOverride: null,
  });

  assert.equal(res.recommended, false);
  assert.equal(res.fallback, true);
  assert.equal(res.food_item, null);
  assert.equal(res.source, 'safe_fallback');
});

test('Gemini API failure is handled gracefully with validated fallback', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const failingGemini = makeMockGeminiClient(new Error('503 Service Unavailable'));

  const res = await recommendMealForUser({
    catalogue,
    preferences: {
      daily_budget: 150,
      dietary_type: 'veg',
      preferred_cuisines: ['North Indian'],
      disliked_items: [],
      variety_preference: 'balanced',
    },
    mealType: 'lunch',
    geminiClientOverride: failingGemini,
  });

  assert.equal(res.recommended, true);
  assert.equal(res.source, 'deterministic_fallback');
  assert.ok(res.pricing.total_payable <= 150);
});

test('Gemini output with fabricated price or restaurant name is rejected and safely falls back', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();

  // Fabricated restaurant name
  const checkRest = validateAiCandidate({
    candidate: {
      food_item_id: '20000000-0000-4000-8000-000000000001',
      restaurant_name: 'Fake Gourmet Kitchen',
      total_payable: 135,
    },
    catalogue,
    preferences: { daily_budget: 150, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
  });
  assert.equal(checkRest.valid, false);
  assert.match(checkRest.reason, /fabricated restaurant_name/i);

  // Fabricated price
  const checkPrice = validateAiCandidate({
    candidate: {
      food_item_id: '20000000-0000-4000-8000-000000000001',
      restaurant_name: 'Hostel Bowl Co.',
      total_payable: 99,
    },
    catalogue,
    preferences: { daily_budget: 150, dietary_type: 'veg', disliked_items: [] },
    mealType: 'lunch',
  });
  assert.equal(checkPrice.valid, false);
  assert.match(checkPrice.reason, /fabricated total_payable/i);

  // End-to-end: Gemini returns fabricated price -> rejected -> deterministic fallback returns real price
  const fabricatedGemini = makeMockGeminiClient(
    JSON.stringify({
      food_item_id: '20000000-0000-4000-8000-000000000001',
      restaurant_name: 'Hostel Bowl Co.',
      total_payable: 50,
      explanation: 'Cheap fabricated price',
    })
  );
  const res = await recommendMealForUser({
    catalogue,
    preferences: {
      daily_budget: 150,
      dietary_type: 'veg',
      preferred_cuisines: ['North Indian'],
      disliked_items: [],
      variety_preference: 'balanced',
    },
    mealType: 'lunch',
    geminiClientOverride: fabricatedGemini,
  });
  assert.equal(res.recommended, true);
  assert.equal(res.source, 'deterministic_fallback');
  assert.equal(res.pricing.total_payable, calculatePricing(res.food_item).total_payable);
});

test('Meal variety avoids repeating recent meals when alternatives exist', async () => {
  resetDemoState(true);
  const { food_items: catalogue } = await scheduleStore.listCatalogue();
  const prefs = {
    daily_budget: 150,
    dietary_type: 'veg',
    preferred_cuisines: ['North Indian', 'South Indian'],
    disliked_items: [],
    variety_preference: 'high_variety',
  };

  const first = await recommendMealForUser({
    catalogue,
    preferences: prefs,
    mealType: 'lunch',
    recentFoodIds: [],
    geminiClientOverride: null,
  });

  const second = await recommendMealForUser({
    catalogue,
    preferences: prefs,
    mealType: 'lunch',
    recentFoodIds: [first.food_item.id],
    geminiClientOverride: null,
  });

  assert.equal(first.recommended, true);
  assert.equal(second.recommended, true);
  assert.notEqual(second.food_item.id, first.food_item.id);
});

test('AI occurrences generated for schedule remain pending_confirmation and store food_item_id + explanation', async () => {
  resetDemoState(true);
  await scheduleStore.upsertFoodPreferences(DEMO_USER_ID, {
    daily_budget: 150,
    dietary_type: 'veg',
    preferred_cuisines: ['North Indian', 'South Indian'],
    disliked_items: [],
    meal_type: 'lunch',
    variety_preference: 'high_variety',
  });

  const { schedule } = await createUserSchedule(DEMO_USER_ID, {
    title: 'Mon & Wed AI Lunch',
    meal_type: 'lunch',
    preferred_time: '13:00',
    selection_mode: 'ai',
    weekdays: [1, 3],
    timezone: 'Asia/Kolkata',
  });

  const occs = await generateOccurrencesForSchedule(schedule, {
    startDateStr: '2027-01-04',
    daysAhead: 7,
    geminiClientOverride: null,
  });

  assert.equal(occs.length, 2);
  for (const occ of occs) {
    assert.equal(occ.status, 'pending_confirmation');
    assert.ok(occ.food_item_id);
    assert.ok(occ.total_amount > 0 && occ.total_amount <= 150);
    assert.ok(occ.ai_explanation);
  }
  // Variety across Mon & Wed in the same week
  assert.notEqual(occs[0].food_item_id, occs[1].food_item_id);
});
