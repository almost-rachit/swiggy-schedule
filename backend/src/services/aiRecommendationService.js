import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

export const PLATFORM_FEE = 5;

let defaultGeminiClient = null;
function getGeminiClient(overrideClient) {
  if (overrideClient !== undefined) return overrideClient;
  if (!env.gemini.configured) return null;
  if (!defaultGeminiClient) {
    defaultGeminiClient = new GoogleGenAI({ apiKey: env.gemini.apiKey });
  }
  return defaultGeminiClient;
}

export function calculatePricing(item) {
  const itemPrice = Number(item.price || 0);
  const deliveryFee = Number(item.delivery_fee ?? 15);
  const platformFee = PLATFORM_FEE;
  const feesTotal = deliveryFee + platformFee;
  return {
    item_price: itemPrice,
    delivery_fee: deliveryFee,
    platform_fee: platformFee,
    fees_total: feesTotal,
    total_payable: itemPrice + feesTotal,
  };
}

export function filterEligibleCatalogue({ catalogue, preferences, mealType }) {
  const budget = Number(preferences?.daily_budget || 0);
  const dietary = preferences?.dietary_type || 'veg';
  const disliked = (preferences?.disliked_items || [])
    .map((d) => String(d).toLowerCase().trim())
    .filter(Boolean);

  return (catalogue || []).filter((item) => {
    if (!item.availability_status || !item.restaurant_available) return false;
    if (mealType && Array.isArray(item.meal_tags) && !item.meal_tags.includes(mealType)) {
      return false;
    }
    if (dietary === 'veg' && item.dietary_type !== 'veg') return false;

    const lowerName = String(item.name || '').toLowerCase();
    const lowerDesc = String(item.description || '').toLowerCase();
    if (disliked.some((bad) => lowerName.includes(bad) || lowerDesc.includes(bad))) {
      return false;
    }

    const { total_payable } = calculatePricing(item);
    if (total_payable > budget) return false;

    return true;
  });
}

/**
 * Independently validates any AI candidate against the real database catalogue,
 * budget (including fees), dietary rules, disliked items, and availability.
 */
export function validateAiCandidate({ candidate, catalogue, preferences, mealType }) {
  if (!candidate || typeof candidate !== 'object' || !candidate.food_item_id) {
    return { valid: false, reason: 'Missing food_item_id in AI output' };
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
  if (dietary === 'veg' && dbItem.dietary_type !== 'veg') {
    return { valid: false, reason: `Item '${dbItem.name}' violates vegetarian preference` };
  }

  const disliked = (preferences?.disliked_items || [])
    .map((d) => String(d).toLowerCase().trim())
    .filter(Boolean);
  const lowerName = String(dbItem.name || '').toLowerCase();
  const lowerDesc = String(dbItem.description || '').toLowerCase();
  if (disliked.some((bad) => lowerName.includes(bad) || lowerDesc.includes(bad))) {
    return { valid: false, reason: `Item '${dbItem.name}' contains disliked ingredient` };
  }

  const pricing = calculatePricing(dbItem);
  const budget = Number(preferences?.daily_budget || 0);
  if (pricing.total_payable > budget) {
    return {
      valid: false,
      reason: `Total ₹${pricing.total_payable} exceeds daily budget ₹${budget}`,
    };
  }

  // Reject fabricated restaurant names or fabricated prices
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

function selectBestDeterministic({ eligible, preferences, recentFoodIds = [] }) {
  const preferredCuisines = new Set(
    (preferences?.preferred_cuisines || []).map((c) => String(c).toLowerCase())
  );
  const recentSet = new Set(recentFoodIds);
  const varietyPref = preferences?.variety_preference || 'balanced';

  const scored = eligible.map((item) => {
    const pricing = calculatePricing(item);
    let score = Number(item.restaurant_rating || 4.0) * 10;

    if (preferredCuisines.has(String(item.cuisine || '').toLowerCase())) {
      score += 20;
    }

    if (recentSet.has(item.id)) {
      if (varietyPref === 'high_variety') score -= 40;
      else if (varietyPref === 'balanced') score -= 20;
    } else if (varietyPref !== 'comfort_repeats') {
      score += 12;
    }

    return { item, pricing, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const winner = scored[0];
  const cuisineNote = preferredCuisines.has(String(winner.item.cuisine || '').toLowerCase())
    ? `matches your ${winner.item.cuisine} preference`
    : 'is a top-rated available option';
  const varietyNote =
    !recentSet.has(winner.item.id) && recentFoodIds.length > 0
      ? ' and adds variety from recent meals'
      : '';

  return {
    foodItem: winner.item,
    pricing: winner.pricing,
    explanation: `Recommended ${winner.item.name} from ${winner.item.restaurant_name} (₹${winner.pricing.total_payable} incl. ₹${winner.pricing.fees_total} fees) — ${cuisineNote}${varietyNote} within your ₹${preferences.daily_budget} budget.`,
  };
}

export async function recommendMealForUser({
  catalogue,
  preferences,
  mealType = 'lunch',
  recentFoodIds = [],
  geminiClientOverride,
}) {
  const eligible = filterEligibleCatalogue({ catalogue, preferences, mealType });

  if (eligible.length === 0) {
    return {
      recommended: false,
      fallback: true,
      food_item: null,
      pricing: null,
      source: 'safe_fallback',
      explanation: `No available catalogue meals match your ${preferences?.dietary_type || 'veg'} dietary preference within ₹${preferences?.daily_budget || 0} (including delivery & ₹${PLATFORM_FEE} platform fee).`,
    };
  }

  const client = getGeminiClient(geminiClientOverride);
  if (client) {
    try {
      const compactCatalogue = eligible.map((item) => {
        const pricing = calculatePricing(item);
        return {
          food_item_id: item.id,
          name: item.name,
          restaurant_name: item.restaurant_name,
          cuisine: item.cuisine || 'General',
          dietary_type: item.dietary_type,
          item_price: pricing.item_price,
          total_payable: pricing.total_payable,
          recently_recommended: recentFoodIds.includes(item.id),
        };
      });

      const prompt = `You are the meal recommendation assistant for Swiggy Scheduled Meals.
Choose EXACTLY ONE meal from the verified catalogue JSON below.
Rules:
1. Never invent restaurant names, food items, or prices. Copy food_item_id, restaurant_name, and total_payable verbatim from the JSON.
2. Respect dietary preference (${preferences.dietary_type}), preferred cuisines (${(preferences.preferred_cuisines || []).join(', ') || 'any'}), and budget ₹${preferences.daily_budget}.
3. Variety preference is '${preferences.variety_preference || 'balanced'}': prefer items with recently_recommended=false when available.
4. Respond ONLY with a JSON object: {"food_item_id":"...","restaurant_name":"...","total_payable":0,"explanation":"1 concise sentence"}

Verified Catalogue:
${JSON.stringify(compactCatalogue, null, 2)}`;

      const interaction = await client.interactions.create({
        model: env.gemini.model,
        input: prompt,
      });

      const rawText = String(interaction?.output_text || '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const check = validateAiCandidate({
          candidate: parsed,
          catalogue,
          preferences,
          mealType,
        });

        if (check.valid) {
          return {
            recommended: true,
            fallback: false,
            food_item: check.foodItem,
            pricing: check.pricing,
            source: 'gemini_api',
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
    recentFoodIds,
  });

  return {
    recommended: true,
    fallback: false,
    food_item: fallbackPick.foodItem,
    pricing: fallbackPick.pricing,
    source: 'deterministic_fallback',
    explanation: fallbackPick.explanation,
  };
}
