import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { sanitizeStringArray } from '../utils/sanitize.js';
import {
  refreshPendingAiOccurrencesForUser,
  ValidationError,
} from '../services/scheduleService.js';

const router = Router();
router.use(requireAuth);

const VALID_DIETARY_TYPES = ['veg', 'non_veg', 'eggetarian', 'vegan', 'any'];
const VALID_SPICE_LEVELS = ['mild', 'medium', 'spicy'];
const VALID_NUTRITION_FOCUSES = ['balanced', 'high_protein', 'light', 'comfort'];

function normalizeDietaryInput(value) {
  if (value === 'egg') return 'eggetarian';
  return value;
}

router.get('/', async (req, res, next) => {
  try {
    const preferences = await scheduleStore.getFoodPreferences(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const {
      dietary_type,
      dietary_preference,
      spice_level,
      nutrition_focus,
      preferred_cuisines,
      disliked_items,
      liked_food_ids,
      disliked_food_ids,
      daily_budget,
      max_budget,
      meal_type,
      variety_preference,
    } = req.body || {};

    const resolvedDiet = normalizeDietaryInput(dietary_type ?? dietary_preference);
    if (!VALID_DIETARY_TYPES.includes(resolvedDiet)) {
      throw new ValidationError(
        "dietary_type must be 'veg', 'non_veg', 'eggetarian', 'vegan', or 'any'"
      );
    }
    if (spice_level !== undefined && !VALID_SPICE_LEVELS.includes(spice_level)) {
      throw new ValidationError("spice_level must be 'mild', 'medium', or 'spicy'");
    }
    if (nutrition_focus !== undefined && !VALID_NUTRITION_FOCUSES.includes(nutrition_focus)) {
      throw new ValidationError(
        "nutrition_focus must be 'balanced', 'high_protein', 'light', or 'comfort'"
      );
    }
    const rawBudget = daily_budget !== undefined ? daily_budget : max_budget;
    const budgetNum = Number(rawBudget);
    if (
      rawBudget === '' ||
      rawBudget === null ||
      typeof rawBudget === 'boolean' ||
      !Number.isFinite(budgetNum) ||
      budgetNum < 50
    ) {
      throw new ValidationError('daily_budget must be a number of at least 50');
    }
    if (meal_type !== undefined && !['lunch', 'dinner'].includes(meal_type)) {
      throw new ValidationError("meal_type must be 'lunch' or 'dinner'");
    }
    if (
      variety_preference !== undefined &&
      !['high_variety', 'balanced', 'comfort_repeats'].includes(variety_preference)
    ) {
      throw new ValidationError(
        "variety_preference must be 'high_variety', 'balanced', or 'comfort_repeats'"
      );
    }

    const existing = await scheduleStore.getFoodPreferences(req.user.id, {
      dbClient: req.dbClient,
    });

    const preferences = await scheduleStore.upsertFoodPreferences(
      req.user.id,
      {
        dietary_type: resolvedDiet,
        spice_level: spice_level || existing.spice_level || 'medium',
        nutrition_focus: nutrition_focus || existing.nutrition_focus || 'balanced',
        preferred_cuisines: sanitizeStringArray(preferred_cuisines, {
          maxItems: 20,
          maxItemLength: 40,
        }),
        disliked_items: sanitizeStringArray(disliked_items, {
          maxItems: 50,
          maxItemLength: 60,
        }),
        liked_food_ids: sanitizeStringArray(
          Array.isArray(liked_food_ids) ? liked_food_ids : existing.liked_food_ids || [],
          { maxItems: 100, maxItemLength: 80 }
        ),
        disliked_food_ids: sanitizeStringArray(
          Array.isArray(disliked_food_ids)
            ? disliked_food_ids
            : existing.disliked_food_ids || [],
          { maxItems: 100, maxItemLength: 80 }
        ),
        daily_budget: budgetNum,
        meal_type: meal_type || 'lunch',
        variety_preference: variety_preference || 'balanced',
      },
      { dbClient: req.dbClient }
    );

    const refreshed = await refreshPendingAiOccurrencesForUser(req.user.id);

    res.json({
      preferences,
      refreshed_occurrences_count: refreshed.length,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
