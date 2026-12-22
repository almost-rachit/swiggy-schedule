import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

export const PLATFORM_FEE = 5;

const DIETARY_LABELS = {
  veg: 'Veg',
  non_veg: 'Non-Veg',
  eggetarian: 'Eggetarian',
  vegan: 'Vegan',
  any: 'Any',
};

const SPICE_ORDER = {
  mild: 0,
  medium: 1,
  spicy: 2,
};

let defaultGeminiClient = null;
function getGeminiClient(overrideClient) {
  if (overrideClient !== undefined) return overrideClient;
  if (!env.gemini.configured) return null;
  if (!defaultGeminiClient) {
    defaultGeminiClient = new GoogleGenAI({ apiKey: env.gemini.apiKey });
  }
  return defaultGeminiClient;
}

async function callWithTimeout(promiseFactory, timeoutMs) {
  const safeTimeout = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Number(timeoutMs)
    : 8000;
  const controller = new AbortController();
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Gemini API timed out after ${safeTimeout}ms`));
    }, safeTimeout);
    if (typeof timerId.unref === 'function') timerId.unref();
  });

  try {
    return await Promise.race([
      Promise.resolve().then(() => promiseFactory(controller.signal)),
      timeoutPromise,
    ]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export function calculatePricing(item, { campusBatch = false } = {}) {
  const itemPrice = Number(item.price || 0);
  const baseDeliveryFee = Number(item.delivery_fee ?? 15);
  const deliveryFee = campusBatch ? 0 : baseDeliveryFee;
  const platformFee = PLATFORM_FEE;
  const feesTotal = deliveryFee + platformFee;
  const baseResult = {
    item_price: itemPrice,
    delivery_fee: deliveryFee,
    platform_fee: platformFee,
    fees_total: feesTotal,
    total_payable: itemPrice + feesTotal,
  };
  if (campusBatch) {
    return {
      ...baseResult,
      campus_batch: true,
      original_delivery_fee: baseDeliveryFee,
      student_rewards_savings: baseDeliveryFee,
    };
  }
  return baseResult;
}

export function isItemVegan(item) {
  if (!item || item.dietary_type !== 'veg') return false;
  if (item.is_vegan === true) return true;
  if (item.is_vegan === false) return false;
  const text = `${item.name || ''} ${item.description || ''}`;
  return !/\b(paneer|cheese|butter|ghee|cream|curd|yogurt|milk|malai|egg|chicken|mutton|fish|prawn|sweet)\b/i.test(
    text
  );
}

export function isItemEggetarianCompatible(item) {
  if (!item) return false;
  if (item.dietary_type === 'veg') return true;
  if (item.contains_egg === true) return true;
  const text = `${item.name || ''} ${item.description || ''}`;
  return (
    /\begg\b/i.test(text) &&
    !/\b(chicken|mutton|lamb|fish|prawn|beef|pork|meat)\b/i.test(text)
  );
}

export function matchesDietaryPreference(item, dietaryType = 'veg') {
  if (!item) return false;
  if (dietaryType === 'veg') return item.dietary_type === 'veg';
  if (dietaryType === 'vegan') return isItemVegan(item);
  if (dietaryType === 'eggetarian') return isItemEggetarianCompatible(item);
  return true; // 'non_veg' or 'any'
}

function getDislikedMatchReason(item, preferences) {
  const dislikedIds = new Set(preferences?.disliked_food_ids || []);
  if (dislikedIds.has(item.id)) {
    return `Item '${item.name}' was marked as avoided/disliked`;
  }
  const disliked = (preferences?.disliked_items || [])
    .map((d) => String(d).toLowerCase().trim())
    .filter(Boolean);
  const lowerName = String(item.name || '').toLowerCase();
  const lowerDesc = String(item.description || '').toLowerCase();
  const lowerCuisine = String(item.cuisine || '').toLowerCase();
  if (
    disliked.some(
      (bad) =>
        lowerName.includes(bad) || lowerDesc.includes(bad) || lowerCuisine.includes(bad)
    )
  ) {
    return `Item '${item.name}' contains disliked ingredient`;
  }
  return null;
}

export function filterEligibleCatalogue({
  catalogue,
  preferences,
  mealType,
  excludeFoodIds = [],
  campusBatch = false,
}) {
  const budget = Number(preferences?.daily_budget || 0);
  const dietary = preferences?.dietary_type || 'veg';
  const excludeSet = new Set((excludeFoodIds || []).filter(Boolean));

  return (catalogue || []).filter((item) => {
    if (!item.availability_status || !item.restaurant_available) return false;
    if (excludeSet.has(item.id)) return false;
    if (mealType && Array.isArray(item.meal_tags) && !item.meal_tags.includes(mealType)) {
      return false;
    }
    if (!matchesDietaryPreference(item, dietary)) return false;
    if (getDislikedMatchReason(item, preferences)) return false;

    const { total_payable } = calculatePricing(item, { campusBatch });
    if (budget > 0 && total_payable > budget) return false;

    return true;
  });
}

/**
 * Independently validates any AI candidate against the real database catalogue,
 * budget (including fees), dietary rules, disliked items, and availability.
 */
export function validateAiCandidate({
  candidate,
  catalogue,
  preferences,
  mealType,
  excludeFoodIds = [],
  campusBatch = false,
}) {
  if (!candidate || typeof candidate !== 'object' || !candidate.food_item_id) {
    return { valid: false, reason: 'Missing food_item_id in AI output' };
  }

  if ((excludeFoodIds || []).includes(candidate.food_item_id)) {
    return { valid: false, reason: 'Candidate is excluded for swap rotation' };
  }

  const dbItem = (catalogue || []).find((i) => i.id === candidate.food_item_id);
  if (!dbItem) {
    return { valid: false, reason: `Invalid or unknown food_item_id: ${candidate.food_item_id}` };
  }

  if (!dbItem.availability_status || !dbItem.restaurant_available) {
    return { valid: false, reason: `Item '${dbItem.name}' or its restaurant is unavailable` };
  }

  if (mealType && Array.isArray(dbItem.meal_tags) && !dbItem.meal_tags.includes(mealType)) {
    return { valid: false, reason: `Item '${dbItem.name}' is not tagged for ${mealType}` };
  }

  const dietary = preferences?.dietary_type || 'veg';
  if (!matchesDietaryPreference(dbItem, dietary)) {
    const label = dietary === 'veg' ? 'vegetarian' : dietary;
    return { valid: false, reason: `Item '${dbItem.name}' violates ${label} preference` };
  }

  const dislikeReason = getDislikedMatchReason(dbItem, preferences);
  if (dislikeReason) {
    return { valid: false, reason: dislikeReason };
  }

  const pricing = calculatePricing(dbItem, { campusBatch });
  const budget = Number(preferences?.daily_budget || 0);
  if (budget > 0 && pricing.total_payable > budget) {
    return {
      valid: false,
      reason: `Total ₹${pricing.total_payable} exceeds daily budget ₹${budget}`,
    };
  }

  if (
    candidate.restaurant_name &&
    String(candidate.restaurant_name).trim().toLowerCase() !==
      String(dbItem.restaurant_name || '').trim().toLowerCase()
  ) {
    return {
      valid: false,
      reason: `Fabricated restaurant_name '${candidate.restaurant_name}' does not match catalogue '${dbItem.restaurant_name}'`,
    };
  }

  if (
    candidate.total_payable !== undefined &&
    Math.abs(Number(candidate.total_payable) - pricing.total_payable) > 0.01
  ) {
    return {
      valid: false,
      reason: `Fabricated total_payable '${candidate.total_payable}' does not match catalogue ₹${pricing.total_payable}`,
    };
  }

  if (
    candidate.item_price !== undefined &&
    Math.abs(Number(candidate.item_price) - pricing.item_price) > 0.01
  ) {
    return {
      valid: false,
      reason: `Fabricated item_price '${candidate.item_price}' does not match catalogue ₹${pricing.item_price}`,
    };
  }

  return { valid: true, foodItem: dbItem, pricing };
}

function buildStructuredReasons({
  item,
  pricing,
  preferences,
  mealType,
  recentFoodIds = [],
  recentRestaurantIds = [],
}) {
  const dietary = preferences?.dietary_type || 'veg';
  const spicePref = preferences?.spice_level || 'medium';
  const preferredCuisines = new Set(
    (preferences?.preferred_cuisines || []).map((c) => String(c).toLowerCase())
  );
  const likedSet = new Set(preferences?.liked_food_ids || []);
  const budget = Number(preferences?.daily_budget || 0);
  const itemSpice = item.spice_level || 'medium';

  const reasons = [];
  const matchedTags = [];

  if (dietary !== 'any') {
    const label = DIETARY_LABELS[dietary] || dietary;
    reasons.push(`Matches your ${label} dietary filter`);
    matchedTags.push(label);
  }

  if (itemSpice === spicePref) {
    reasons.push(`Matches your ${spicePref} spice level`);
    matchedTags.push(`${spicePref[0].toUpperCase()}${spicePref.slice(1)} Spice`);
  }

  if (item.cuisine && preferredCuisines.has(String(item.cuisine).toLowerCase())) {
    reasons.push(`Fits your preferred ${item.cuisine} cuisine`);
    matchedTags.push(item.cuisine);
  }

  if (likedSet.has(item.id)) {
    reasons.push('Boosted from your liked dishes');
    matchedTags.push('Favorite');
  }

  const isFreshDish = !recentFoodIds.includes(item.id);
  const isFreshRest =
    !item.restaurant_id || !recentRestaurantIds.includes(item.restaurant_id);
  if (recentFoodIds.length > 0 && isFreshDish) {
    reasons.push(
      isFreshRest
        ? 'Rotated away from recent dishes and restaurants'
        : 'Rotated away from recently ordered dishes'
    );
    matchedTags.push('Fresh Rotation');
  }

  if (budget > 0) {
    reasons.push(
      pricing.campus_batch
        ? `₹${pricing.total_payable} total (₹0 Campus Batch delivery via Student Rewards) fits your ₹${budget} cap`
        : `₹${pricing.total_payable} total (incl. ₹${pricing.fees_total} fees) fits your ₹${budget} cap`
    );
    matchedTags.push('Within Budget');
    if (pricing.campus_batch) {
      matchedTags.push('Student Rewards');
    }
  }

  if (mealType) {
    matchedTags.push(mealType === 'dinner' ? 'Dinner Slot' : 'Lunch Slot');
  }

  return { reasons, matchedTags };
}

function selectBestDeterministic({
  eligible,
  preferences,
  mealType = 'lunch',
  recentFoodIds = [],
  recentRestaurantIds = [],
  campusBatch = false,
}) {
  const preferredCuisines = new Set(
    (preferences?.preferred_cuisines || []).map((c) => String(c).toLowerCase())
  );
  const recentSet = new Set(recentFoodIds);
  const recentRestSet = new Set((recentRestaurantIds || []).filter(Boolean));
  const likedSet = new Set(preferences?.liked_food_ids || []);
  const varietyPref = preferences?.variety_preference || 'balanced';
  const spicePref = preferences?.spice_level || 'medium';
  const targetSpiceRank = SPICE_ORDER[spicePref] ?? 1;
  const budget = Number(preferences?.daily_budget || 0);

  const scored = eligible.map((item) => {
    const pricing = calculatePricing(item, { campusBatch });
    let score = Number(item.restaurant_rating || 4.0) * 10;

    if (preferredCuisines.has(String(item.cuisine || '').toLowerCase())) {
      score += 20;
    }

    const itemSpiceRank = SPICE_ORDER[item.spice_level || 'medium'] ?? 1;
    const spiceDiff = Math.abs(itemSpiceRank - targetSpiceRank);
    if (spiceDiff === 0) score += 15;
    else if (spiceDiff === 1) score += 4;
    else score -= 10;

    if (likedSet.has(item.id)) {
      score += 18;
    }

    if (preferences?.dietary_type === 'non_veg' && item.dietary_type === 'non_veg') {
      score += 10;
    }

    if (budget > 0 && pricing.total_payable >= budget * 0.55) {
      score += 5;
    }

    if (recentSet.has(item.id)) {
      if (varietyPref === 'high_variety') score -= 45;
      else if (varietyPref === 'balanced') score -= 25;
      else if (recentFoodIds[0] === item.id && eligible.length > 1) score -= 4;
    } else if (varietyPref !== 'comfort_repeats') {
      score += 12;
    }

    if (item.restaurant_id && recentRestSet.has(item.restaurant_id)) {
      if (varietyPref === 'high_variety') score -= 20;
      else if (varietyPref === 'balanced') score -= 10;
    }

    return { item, pricing, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const winner = scored[0];
  const { reasons, matchedTags } = buildStructuredReasons({
    item: winner.item,
    pricing: winner.pricing,
    preferences,
    mealType,
    recentFoodIds,
    recentRestaurantIds,
  });

  const cuisineNote = preferredCuisines.has(String(winner.item.cuisine || '').toLowerCase())
    ? `matches your ${winner.item.cuisine} preference`
    : 'is a top-rated available option';
  const spiceNote =
    (winner.item.spice_level || 'medium') === spicePref
      ? ` with ${spicePref} spice`
      : '';
  const varietyNote =
    !recentSet.has(winner.item.id) && recentFoodIds.length > 0
      ? ' and adds variety from recent meals'
      : '';

  return {
    foodItem: winner.item,
    pricing: winner.pricing,
    reasons,
    matchedTags,
    explanation: `Recommended ${winner.item.name} from ${winner.item.restaurant_name} (₹${winner.pricing.total_payable} incl. ₹${winner.pricing.fees_total} fees): ${cuisineNote}${spiceNote}${varietyNote} within your ₹${preferences.daily_budget} budget.`,
  };
}

export async function recommendMealForUser({
  catalogue,
  preferences,
  mealType = 'lunch',
  recentFoodIds = [],
  recentRestaurantIds = [],
  excludeFoodIds = [],
  campusBatch = false,
  geminiClientOverride,
  geminiTimeoutMs = env.gemini.timeoutMs,
}) {
  const eligible = filterEligibleCatalogue({
    catalogue,
    preferences,
    mealType,
    excludeFoodIds,
    campusBatch,
  });

  if (eligible.length === 0) {
    const dietaryLabel =
      DIETARY_LABELS[preferences?.dietary_type || 'veg'] ||
      preferences?.dietary_type ||
      'veg';
    const budget = Number(preferences?.daily_budget || 0);
    return {
      recommended: false,
      fallback: true,
      food_item: null,
      pricing: null,
      source: 'safe_fallback',
      ai_grounding: 'catalogue_fallback',
      catalogue_verified: true,
      reasons: [
        `No available ${mealType} dish matches ${dietaryLabel} rules under ₹${budget}.`,
        'Try raising your budget cap or clearing disliked items to unlock more options.',
      ],
      matched_tags: [],
      explanation: `No available catalogue meals match your ${preferences?.dietary_type || 'veg'} dietary preference within ₹${budget} (including delivery & ₹${PLATFORM_FEE} platform fee). Raise your budget or relax filters to continue.`,
    };
  }

  const client = getGeminiClient(geminiClientOverride);
  if (client) {
    try {
      const recentFoodSet = new Set(recentFoodIds || []);
      const recentRestSet = new Set((recentRestaurantIds || []).filter(Boolean));
      const likedSet = new Set(preferences?.liked_food_ids || []);

      const compactCatalogue = eligible.map((item) => {
        const pricing = calculatePricing(item, { campusBatch });
        return {
          food_item_id: item.id,
          name: item.name,
          restaurant_name: item.restaurant_name,
          cuisine: item.cuisine || 'General',
          dietary_type: item.dietary_type,
          spice_level: item.spice_level || 'medium',
          item_price: pricing.item_price,
          total_payable: pricing.total_payable,
          recently_recommended: recentFoodSet.has(item.id),
          recent_restaurant: Boolean(item.restaurant_id && recentRestSet.has(item.restaurant_id)),
          user_liked: likedSet.has(item.id),
        };
      });

      const prompt = `You are the meal recommendation assistant for Swiggy Autopilot.
Choose EXACTLY ONE meal from the verified catalogue JSON below.
Rules:
1. Never invent restaurant names, food items, or prices. Copy food_item_id, restaurant_name, and total_payable verbatim from the JSON.
2. Respect dietary preference (${preferences.dietary_type}), spice preference (${preferences.spice_level || 'medium'}), preferred cuisines (${(preferences.preferred_cuisines || []).join(', ') || 'any'}), and budget ₹${preferences.daily_budget}.
3. Variety preference is '${preferences.variety_preference || 'balanced'}': prefer items with recently_recommended=false and recent_restaurant=false when available.
4. Respond ONLY with a JSON object: {"food_item_id":"...","restaurant_name":"...","total_payable":0,"explanation":"1 concise sentence","reasoning_bullets":["short reason 1","short reason 2"]}

Verified Catalogue:
${JSON.stringify(compactCatalogue, null, 2)}`;

      const interaction = await callWithTimeout(
        (signal) =>
          client.interactions.create({
            model: env.gemini.model,
            input: prompt,
            signal,
          }),
        env.gemini.timeoutMs && geminiTimeoutMs ? geminiTimeoutMs : 8000
      );

      const rawText = String(interaction?.output_text || '').trim();
      // strip optional markdown code fences before extracting JSON object
      const cleanedText = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const check = validateAiCandidate({
          candidate: parsed,
          catalogue,
          preferences,
          mealType,
          excludeFoodIds,
          campusBatch,
        });

        if (check.valid) {
          const { reasons, matchedTags } = buildStructuredReasons({
            item: check.foodItem,
            pricing: check.pricing,
            preferences,
            mealType,
            recentFoodIds,
            recentRestaurantIds,
          });
          const geminiReasons = Array.isArray(parsed.reasoning_bullets)
            ? parsed.reasoning_bullets.map((r) => String(r).trim()).filter(Boolean)
            : [];

          return {
            recommended: true,
            fallback: false,
            food_item: check.foodItem,
            pricing: check.pricing,
            source: 'gemini_api',
            ai_grounding: 'gemini_grounded',
            catalogue_verified: true,
            reasons: geminiReasons.length > 0 ? geminiReasons : reasons,
            matched_tags: matchedTags,
            explanation:
              typeof parsed.explanation === 'string' && parsed.explanation.trim()
                ? parsed.explanation.trim()
                : `AI selected ${check.foodItem.name} from ${check.foodItem.restaurant_name} (₹${check.pricing.total_payable} incl. fees).`,
          };
        }
        console.warn('[AI Validation Rejected Gemini Candidate]:', check.reason);
      } else {
        console.warn('[AI Recommendation] Gemini returned non-JSON output, using validated fallback');
      }
    } catch (err) {
      console.warn('[AI Recommendation] Gemini API error, using validated fallback:', err.message);
    }
  }

  const fallbackPick = selectBestDeterministic({
    eligible,
    preferences,
    mealType,
    recentFoodIds,
    recentRestaurantIds,
    campusBatch,
  });

  return {
    recommended: true,
    fallback: false,
    food_item: fallbackPick.foodItem,
    pricing: fallbackPick.pricing,
    source: 'deterministic_fallback',
    ai_grounding: 'catalogue_fallback',
    catalogue_verified: true,
    reasons: fallbackPick.reasons,
    matched_tags: fallbackPick.matchedTags,
    explanation: fallbackPick.explanation,
  };
}
