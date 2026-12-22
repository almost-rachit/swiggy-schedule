import { scheduleStore } from '../db/scheduleStore.js';
import { getBudgetSummaryForUser } from './budgetService.js';
import {
  calculatePricing,
  matchesDietaryPreference,
} from './aiRecommendationService.js';
import { swiggyMcpService } from './swiggyMcpService.js';

const SPICE_RANK = { mild: 0, medium: 1, spicy: 2 };
const NUTRITION_LABELS = {
  high_protein: 'High protein',
  balanced: 'Balanced',
  light: 'Light option',
  comfort: 'Comfort pick',
};

const DAY_MS = 24 * 60 * 60 * 1000;

function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function isDislikedItem(item, preferences) {
  const dislikedIds = new Set(preferences?.disliked_food_ids || []);
  if (dislikedIds.has(item.id)) return true;

  const dislikedTerms = (preferences?.disliked_items || [])
    .map(normalizeText)
    .filter(Boolean);
  if (!dislikedTerms.length) return false;

  const hay = `${item.name || ''} ${item.description || ''} ${item.cuisine || ''}`.toLowerCase();
  return dislikedTerms.some((term) => hay.includes(term));
}

function buildOrderSignals(
  orderHistory = [],
  catalogueById = new Map(),
  nowMs = Date.now(),
  { learningEnabled = true } = {}
) {
  const cuisineCounts = new Map();
  const restaurantCounts = new Map();
  const dishCounts = new Map();
  const skippedDishCounts = new Map();
  const skippedCuisineCounts = new Map();
  const spiceCounts = new Map();
  const recent24hDishIds = new Set();
  const confirmedTotals = [];
  let signalCount = 0;

  if (!learningEnabled) {
    return {
      learningEnabled: false,
      cuisineCounts,
      restaurantCounts,
      dishCounts,
      skippedDishCounts,
      skippedCuisineCounts,
      spiceCounts,
      recent24hDishIds,
      avgOrderPrice: null,
      signalCount: 0,
    };
  }

  for (const row of orderHistory || []) {
    if (!row) continue;
    const status = row.order_status;
    if (status !== 'confirmed' && status !== 'skipped') continue;

    const foodId = row.food_item_id || null;
    const catalogItem = foodId ? catalogueById.get(foodId) : null;
    const cuisine = normalizeText(catalogItem?.cuisine || row.cuisine);
    const spice = normalizeText(catalogItem?.spice_level || row.spice_level);
    const restaurantId = catalogItem?.restaurant_id || row.restaurant_id || null;
    const restaurantName = normalizeText(catalogItem?.restaurant_name || row.restaurant_name);
    const ts = new Date(row.ordered_at || row.created_at || 0).getTime();

    signalCount += 1;

    if (status === 'skipped') {
      if (foodId) {
        skippedDishCounts.set(foodId, (skippedDishCounts.get(foodId) || 0) + 1);
      }
      if (cuisine) {
        skippedCuisineCounts.set(cuisine, (skippedCuisineCounts.get(cuisine) || 0) + 1);
      }
      continue;
    }

    if (foodId) {
      dishCounts.set(foodId, (dishCounts.get(foodId) || 0) + 1);
      if (Number.isFinite(ts) && ts > 0 && nowMs - ts <= DAY_MS) {
        recent24hDishIds.add(foodId);
      }
    }
    if (cuisine) {
      cuisineCounts.set(cuisine, (cuisineCounts.get(cuisine) || 0) + 1);
    }
    if (spice && spice in SPICE_RANK) {
      spiceCounts.set(spice, (spiceCounts.get(spice) || 0) + 1);
    }
    if (restaurantId) {
      restaurantCounts.set(restaurantId, (restaurantCounts.get(restaurantId) || 0) + 1);
    } else if (restaurantName) {
      restaurantCounts.set(restaurantName, (restaurantCounts.get(restaurantName) || 0) + 1);
    }
    const total = Number(row.total_amount ?? row.total_payable ?? 0);
    if (Number.isFinite(total) && total > 0) {
      confirmedTotals.push(total);
    }
  }

  const avgOrderPrice =
    confirmedTotals.length > 0
      ? confirmedTotals.reduce((a, b) => a + b, 0) / confirmedTotals.length
      : null;

  return {
    learningEnabled: true,
    cuisineCounts,
    restaurantCounts,
    dishCounts,
    skippedDishCounts,
    skippedCuisineCounts,
    spiceCounts,
    recent24hDishIds,
    avgOrderPrice,
    signalCount,
  };
}

function buildLearnedProfile(orderSignals, catalogueById = new Map()) {
  const topCuisines = Array.from(orderSignals.cuisineCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cuisine, count]) => ({
      cuisine: cuisine
        .split(' ')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
        .join(' '),
      count,
    }));

  const inferredSpiceEntry = Array.from(orderSignals.spiceCounts.entries()).sort(
    (a, b) => b[1] - a[1]
  )[0];

  const frequentlyOrdered = Array.from(orderSignals.dishCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, count]) => ({
      id,
      name: catalogueById.get(id)?.name || 'Scheduled dish',
      count,
    }));

  const frequentlySkipped = Array.from(orderSignals.skippedDishCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, count]) => ({
      id,
      name: catalogueById.get(id)?.name || 'Skipped dish',
      count,
    }));

  return {
    learning_enabled: Boolean(orderSignals.learningEnabled),
    signal_count: orderSignals.signalCount || 0,
    top_cuisines: topCuisines,
    inferred_spice_level: inferredSpiceEntry ? inferredSpiceEntry[0] : null,
    frequently_ordered: frequentlyOrdered,
    frequently_skipped: frequentlySkipped,
  };
}

function getSpiceDistance(a, b) {
  const ra = SPICE_RANK[normalizeText(a)] ?? 1;
  const rb = SPICE_RANK[normalizeText(b)] ?? 1;
  return Math.abs(ra - rb);
}

/**
 * Scores a single available candidate dish using taste preferences, budget,
 * past confirmed orders, and optional similarity to an unavailable target dish.
 */
export function scoreDish({
  item,
  pricing,
  preferences,
  orderSignals,
  targetDish = null,
  targetPricing = null,
}) {
  let score = 20;
  const candidateReasons = [];

  const totalPayable = Number(pricing?.total_payable ?? item.price ?? 0);
  const budget = Number(preferences?.daily_budget ?? preferences?.max_budget ?? 0);
  const preferredCuisines = (preferences?.preferred_cuisines || []).map(normalizeText).filter(Boolean);
  const preferredSpice = normalizeText(preferences?.spice_level || 'medium');
  const nutritionFocus = normalizeText(preferences?.nutrition_focus || 'balanced');
  const itemCuisine = normalizeText(item.cuisine);
  const itemSpice = normalizeText(item.spice_level || 'medium');
  const itemNutritionTags = Array.isArray(item.nutrition_tags)
    ? item.nutrition_tags.map(normalizeText)
    : ['balanced'];
  const likedSet = new Set(preferences?.liked_food_ids || []);

  // Alternative similarity signals (for Swap Dish & Unavailable fallback)
  if (targetDish) {
    if (itemCuisine && itemCuisine === normalizeText(targetDish.cuisine)) {
      score += 24;
      candidateReasons.push({ priority: 100, label: 'Same cuisine' });
    }
    if (item.restaurant_id && item.restaurant_id === targetDish.restaurant_id) {
      score += 6;
    }
    const targetTotal = Number(targetPricing?.total_payable ?? targetDish.price ?? 0);
    if (targetTotal > 0) {
      const diff = totalPayable - targetTotal;
      if (Math.abs(diff) <= 25) {
        score += 14;
        if (diff <= -5) {
          candidateReasons.push({
            priority: 94,
            label: `₹${Math.abs(Math.round(diff))} cheaper`,
          });
        } else {
          candidateReasons.push({ priority: 86, label: 'Similar price' });
        }
      } else if (diff < -25) {
        score += 8;
        candidateReasons.push({
          priority: 90,
          label: `₹${Math.abs(Math.round(diff))} cheaper`,
        });
      } else {
        score -= 10;
      }
    }
    const spiceDist = getSpiceDistance(itemSpice, targetDish.spice_level || 'medium');
    if (spiceDist === 0) {
      score += 10;
      candidateReasons.push({ priority: 78, label: 'Similar taste' });
    }
    const targetTags = Array.isArray(targetDish.nutrition_tags)
      ? targetDish.nutrition_tags.map(normalizeText)
      : [];
    if (itemNutritionTags.some((t) => targetTags.includes(t))) {
      score += 8;
    }
  }

  // Past confirmed & skipped order signals
  if (orderSignals && orderSignals.learningEnabled !== false) {
    const timesOrdered = orderSignals.dishCounts.get(item.id) || 0;
    const timesSkipped = orderSignals.skippedDishCounts?.get(item.id) || 0;
    const eatenRecently = orderSignals.recent24hDishIds.has(item.id);
    if (timesOrdered > 0 && !eatenRecently) {
      score += 12;
      candidateReasons.push({ priority: 96, label: 'Ordered before' });
    } else if (eatenRecently) {
      score -= 28;
    }

    if (timesSkipped >= 2 && !likedSet.has(item.id)) {
      score -= Math.min(24, timesSkipped * 8);
    }

    const cuisineOrders = orderSignals.cuisineCounts.get(itemCuisine) || 0;
    if (cuisineOrders > 0) {
      score += Math.min(18, 10 + cuisineOrders * 4);
      if (!targetDish) {
        candidateReasons.push({ priority: 84, label: 'Favorite cuisine' });
      }
    }

    const restOrders =
      orderSignals.restaurantCounts.get(item.restaurant_id) ||
      orderSignals.restaurantCounts.get(normalizeText(item.restaurant_name)) ||
      0;
    if (restOrders > 0) {
      score += Math.min(14, 8 + restOrders * 3);
      if (!targetDish && timesOrdered === 0) {
        candidateReasons.push({ priority: 72, label: 'Loved spot' });
      }
    }

    if (
      orderSignals.avgOrderPrice !== null &&
      Math.abs(totalPayable - orderSignals.avgOrderPrice) <= 20
    ) {
      score += 8;
    }
  }

  // Explicitly liked dish
  if (likedSet.has(item.id)) {
    score += 20;
    candidateReasons.push({ priority: 98, label: 'Liked pick' });
  }

  // Budget fit
  if (budget > 0) {
    if (totalPayable <= budget) {
      score += 10;
      if (totalPayable <= budget - 10) {
        score += 2;
        candidateReasons.push({ priority: 66, label: `Under ₹${budget}` });
      } else {
        candidateReasons.push({ priority: 58, label: 'Fits budget' });
      }
    } else {
      score -= 18;
    }
  }

  // Preferred cuisines
  if (preferredCuisines.includes(itemCuisine)) {
    score += 12;
    candidateReasons.push({ priority: 82, label: item.cuisine });
  }

  // Spice level match
  const spiceDiff = getSpiceDistance(itemSpice, preferredSpice);
  if (spiceDiff === 0) {
    score += 10;
    const spiceLabel =
      itemSpice === 'mild'
        ? 'Mild spice'
        : itemSpice === 'spicy'
        ? 'Spicy pick'
        : 'Medium spice';
    candidateReasons.push({ priority: 76, label: spiceLabel });
  } else if (spiceDiff === 1) {
    score += 3;
  } else {
    score -= 6;
  }

  // Nutrition focus match
  if (nutritionFocus && itemNutritionTags.includes(nutritionFocus)) {
    score += 12;
    candidateReasons.push({
      priority: 90,
      label: NUTRITION_LABELS[nutritionFocus] || 'Good fit',
    });
  } else if (
    nutritionFocus === 'high_protein' &&
    Number(item.approx_protein_grams ?? 0) >= 20
  ) {
    score += 10;
    candidateReasons.push({ priority: 88, label: 'High protein' });
  }

  // Restaurant quality tie-breaker
  score += Math.round((Number(item.restaurant_rating ?? 4.2) - 4.0) * 5);

  // Pick top 2 unique ultra-short reason tags (max 3 words each)
  const seen = new Set();
  const reasonTags = candidateReasons
    .sort((a, b) => b.priority - a.priority)
    .map((r) => r.label)
    .filter((label) => {
      const key = normalizeText(label);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);

  if (reasonTags.length === 0) {
    reasonTags.push('Fresh pick');
  }

  const normalizedScore = Math.max(40, Math.min(99, Math.round(score)));

  return {
    score: normalizedScore,
    reason_tags: reasonTags,
  };
}

function formatScoredDish(item, pricing, { score, reason_tags }) {
  return {
    id: item.id,
    name: item.name,
    description: item.description || '',
    restaurant_id: item.restaurant_id,
    restaurant_name: item.restaurant_name,
    restaurant_rating: Number(item.restaurant_rating ?? 4.2),
    eta_minutes: Number(item.eta_minutes ?? 25),
    cuisine: item.cuisine || 'Indian',
    dietary_type: item.dietary_type,
    is_vegan: Boolean(item.is_vegan),
    contains_egg: Boolean(item.contains_egg),
    spice_level: item.spice_level || 'medium',
    nutrition_tags: Array.isArray(item.nutrition_tags) ? item.nutrition_tags : ['balanced'],
    approx_calories: Number(item.approx_calories ?? 480),
    approx_protein_grams: Number(item.approx_protein_grams ?? 14),
    approx_carbs_grams: Number(item.approx_carbs_grams ?? 58),
    approx_fat_grams: Number(item.approx_fat_grams ?? 14),
    available: Boolean(item.availability_status && item.restaurant_available),
    price: Number(item.price),
    delivery_fee: pricing.delivery_fee,
    platform_fee: pricing.platform_fee,
    total_payable: pricing.total_payable,
    match_score: score,
    reason_tags,
  };
}

function normalizeDietaryAlias(diet) {
  if (diet === 'egg') return 'eggetarian';
  return diet;
}

export async function getPersonalizedRecommendations({
  userId,
  mealType = null,
  limit = 6,
  dbClient,
  overridePrefs = {},
  useLearning = true,
  nowMs = Date.now(),
}) {
  const [catalogue, storedPrefs, orderHistory, budgetSummary] = await Promise.all([
    swiggyMcpService.searchRestaurantsAndMenu({
      userId,
      mealType: mealType || undefined,
    }),
    scheduleStore.getFoodPreferences(userId, { dbClient }),
    scheduleStore.listOrderHistory(userId, { dbClient }),
    getBudgetSummaryForUser(userId, { now: new Date(nowMs), dbClient }).catch(() => null),
  ]);

  const prefBudget =
    overridePrefs.daily_budget !== undefined && Number.isFinite(Number(overridePrefs.daily_budget))
      ? Number(overridePrefs.daily_budget)
      : Number(storedPrefs.daily_budget || 150);

  const effectivePerMealCap =
    overridePrefs.daily_budget !== undefined
      ? prefBudget
      : budgetSummary && budgetSummary.recommendedPerMealCap
      ? Math.min(prefBudget, budgetSummary.recommendedPerMealCap)
      : prefBudget;

  const effectivePrefs = {
    ...storedPrefs,
    dietary_type: normalizeDietaryAlias(overridePrefs.dietary_type || storedPrefs.dietary_type),
    spice_level: overridePrefs.spice_level || storedPrefs.spice_level || 'medium',
    nutrition_focus: overridePrefs.nutrition_focus || storedPrefs.nutrition_focus || 'balanced',
    daily_budget: effectivePerMealCap,
    preferred_cuisines: Array.isArray(overridePrefs.preferred_cuisines)
      ? overridePrefs.preferred_cuisines
      : storedPrefs.preferred_cuisines || [],
  };

  const budgetCap = Number(effectivePrefs.daily_budget || 0);
  const catalogueItems = catalogue.food_items || [];
  const catalogueById = new Map(catalogueItems.map((i) => [i.id, i]));
  const orderSignals = buildOrderSignals(orderHistory, catalogueById, nowMs, {
    learningEnabled: useLearning !== false,
  });
  const learnedProfile = buildLearnedProfile(orderSignals, catalogueById);

  const scored = [];
  for (const item of catalogueItems) {
    if (!item.availability_status || !item.restaurant_available) continue;
    if (!matchesDietaryPreference(item, effectivePrefs.dietary_type)) continue;
    if (isDislikedItem(item, effectivePrefs)) continue;

    const pricing = calculatePricing(item, { campusBatch: false });
    if (budgetCap > 0 && pricing.total_payable > budgetCap * 1.4) continue;

    const result = scoreDish({
      item,
      pricing,
      preferences: effectivePrefs,
      orderSignals,
    });
    scored.push(formatScoredDish(item, pricing, result));
  }

  scored.sort((a, b) => b.match_score - a.match_score || a.total_payable - b.total_payable);

  const safeLimit = Math.max(1, Math.min(20, Number(limit) || 6));
  return {
    meal_type: mealType || effectivePrefs.meal_type || 'lunch',
    remaining_budget: budgetSummary ? budgetSummary.remaining : null,
    effective_per_meal_cap: effectivePerMealCap,
    learned_profile: learnedProfile,
    preferences_applied: {
      dietary_type: effectivePrefs.dietary_type,
      spice_level: effectivePrefs.spice_level,
      nutrition_focus: effectivePrefs.nutrition_focus,
      daily_budget: effectivePrefs.daily_budget,
      preferred_cuisines: effectivePrefs.preferred_cuisines,
    },
    recommendations: scored.slice(0, safeLimit),
    total_matches: scored.length,
  };
}

export async function getDishAlternatives({
  userId,
  dishId,
  mealType = null,
  limit = 3,
  dbClient,
  nowMs = Date.now(),
}) {
  const [verifyRes, catalogue, storedPrefs, orderHistory] = await Promise.all([
    swiggyMcpService.verifyItemAvailabilityAndPrice({
      userId,
      itemId: dishId,
    }),
    swiggyMcpService.searchRestaurantsAndMenu({
      userId,
      mealType: mealType || undefined,
    }),
    scheduleStore.getFoodPreferences(userId, { dbClient }),
    scheduleStore.listOrderHistory(userId, { dbClient }),
  ]);

  if (!verifyRes.found || !verifyRes.item) {
    return { found: false, target: null, alternatives: [] };
  }

  const targetDish = verifyRes.item;
  const targetPricing = verifyRes.pricing || calculatePricing(targetDish, { campusBatch: false });
  const catalogueItems = catalogue.food_items || [];
  const catalogueById = new Map(catalogueItems.map((i) => [i.id, i]));
  const orderSignals = buildOrderSignals(orderHistory, catalogueById, nowMs);
  const budgetCap = Number(storedPrefs.daily_budget || 0);

  const candidates = [];
  for (const item of catalogueItems) {
    if (item.id === targetDish.id) continue;
    if (!item.availability_status || !item.restaurant_available) continue;
    if (!matchesDietaryPreference(item, storedPrefs.dietary_type)) continue;
    if (isDislikedItem(item, storedPrefs)) continue;

    const pricing = calculatePricing(item, { campusBatch: false });
    if (budgetCap > 0 && pricing.total_payable > budgetCap * 1.4) continue;

    const result = scoreDish({
      item,
      pricing,
      preferences: storedPrefs,
      orderSignals,
      targetDish,
      targetPricing,
    });
    candidates.push(formatScoredDish(item, pricing, result));
  }

  candidates.sort((a, b) => b.match_score - a.match_score || a.total_payable - b.total_payable);
  const safeLimit = Math.max(1, Math.min(8, Number(limit) || 3));

  return {
    found: true,
    target: {
      id: targetDish.id,
      name: targetDish.name,
      available: Boolean(verifyRes.available),
      cuisine: targetDish.cuisine,
      total_payable: targetPricing.total_payable,
    },
    alternatives: candidates.slice(0, safeLimit),
  };
}
