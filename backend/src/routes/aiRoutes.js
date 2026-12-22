import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { recommendMealForUser } from '../services/aiRecommendationService.js';
import { regenerateAiOccurrence } from '../services/confirmationService.js';
import { swiggyMcpService } from '../services/swiggyMcpService.js';
import {
  refreshPendingAiOccurrencesForUser,
  ValidationError,
} from '../services/scheduleService.js';

const router = Router();
router.use(requireAuth);

router.post('/recommend', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [catalogue, storedPrefs, recentCtx] = await Promise.all([
      swiggyMcpService.searchRestaurantsAndMenu({ userId }),
      scheduleStore.getFoodPreferences(userId, { dbClient: req.dbClient }),
      scheduleStore.listRecentMealContext(userId, 6),
    ]);

    const body = req.body || {};
    const mealType = body.meal_type || storedPrefs.meal_type || 'lunch';
    if (!['lunch', 'dinner'].includes(mealType)) {
      throw new ValidationError("meal_type must be 'lunch' or 'dinner'");
    }

    if (body.daily_budget !== undefined) {
      const reqBudget = Number(body.daily_budget);
      if (
        body.daily_budget === '' ||
        body.daily_budget === null ||
        typeof body.daily_budget === 'boolean' ||
        !Number.isFinite(reqBudget) ||
        reqBudget < 50
      ) {
        throw new ValidationError('daily_budget must be a number of at least 50');
      }
    }

    const preferences = {
      ...storedPrefs,
      daily_budget:
        body.daily_budget !== undefined ? Number(body.daily_budget) : storedPrefs.daily_budget,
      dietary_type: body.dietary_type || storedPrefs.dietary_type,
      spice_level: body.spice_level || storedPrefs.spice_level || 'medium',
      preferred_cuisines: Array.isArray(body.preferred_cuisines)
        ? body.preferred_cuisines
        : storedPrefs.preferred_cuisines,
      disliked_items: Array.isArray(body.disliked_items)
        ? body.disliked_items
        : storedPrefs.disliked_items,
      liked_food_ids: Array.isArray(body.liked_food_ids)
        ? body.liked_food_ids
        : storedPrefs.liked_food_ids || [],
      disliked_food_ids: Array.isArray(body.disliked_food_ids)
        ? body.disliked_food_ids
        : storedPrefs.disliked_food_ids || [],
      variety_preference: body.variety_preference || storedPrefs.variety_preference,
    };

    const result = await recommendMealForUser({
      catalogue: catalogue.food_items,
      preferences,
      mealType,
      recentFoodIds: recentCtx.map((r) => r.food_item_id).filter(Boolean),
      recentRestaurantIds: recentCtx.map((r) => r.restaurant_id).filter(Boolean),
      excludeFoodIds: Array.isArray(body.exclude_food_ids) ? body.exclude_food_ids : [],
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/feedback', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { food_item_id, action, occurrence_id } = req.body || {};
    if (!food_item_id) {
      throw new ValidationError('food_item_id is required');
    }
    if (!['like', 'dislike', 'clear'].includes(action)) {
      throw new ValidationError("action must be 'like', 'dislike', or 'clear'");
    }

    const food = await scheduleStore.getFoodItemById(food_item_id);
    if (!food) {
      throw new ValidationError('Food item not found in catalogue', 404);
    }

    const existing = await scheduleStore.getFoodPreferences(userId, {
      dbClient: req.dbClient,
    });
    const likedSet = new Set(existing.liked_food_ids || []);
    const dislikedSet = new Set(existing.disliked_food_ids || []);

    if (action === 'like') {
      likedSet.add(food_item_id);
      dislikedSet.delete(food_item_id);
    } else if (action === 'dislike') {
      dislikedSet.add(food_item_id);
      likedSet.delete(food_item_id);
    } else {
      likedSet.delete(food_item_id);
      dislikedSet.delete(food_item_id);
    }

    const preferences = await scheduleStore.upsertFoodPreferences(
      userId,
      {
        ...existing,
        liked_food_ids: Array.from(likedSet),
        disliked_food_ids: Array.from(dislikedSet),
      },
      { dbClient: req.dbClient }
    );

    let swapped = null;
    let swapWarning = null;
    if (action === 'dislike' && occurrence_id) {
      try {
        swapped = await regenerateAiOccurrence(userId, occurrence_id, {
          extraExcludeFoodIds: [food_item_id],
        });
      } catch (err) {
        swapWarning = err.message;
      }
    }

    if (action === 'dislike') {
      await refreshPendingAiOccurrencesForUser(userId);
    }

    const message =
      action === 'like'
        ? `Marked ${food.name} as liked for future AI picks.`
        : action === 'dislike'
        ? swapped
          ? `Avoided ${food.name} and swapped to ${swapped.recommendation.food_item.name}.`
          : swapWarning
          ? `Marked ${food.name} to avoid. ${swapWarning}`
          : `Marked ${food.name} to avoid in future AI picks.`
        : `Cleared feedback for ${food.name}.`;

    res.json({
      preferences,
      swapped,
      swap_warning: swapWarning,
      message,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
