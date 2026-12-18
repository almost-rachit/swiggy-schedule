import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { ValidationError } from '../services/scheduleService.js';

const router = Router();
router.use(requireAuth);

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
      preferred_cuisines,
      disliked_items,
      daily_budget,
      meal_type,
      variety_preference,
    } = req.body || {};

    if (!['veg', 'non_veg', 'any'].includes(dietary_type)) {
      throw new ValidationError("dietary_type must be 'veg', 'non_veg', or 'any'");
    }
    const budgetNum = Number(daily_budget);
    if (
      daily_budget === '' ||
      daily_budget === null ||
      typeof daily_budget === 'boolean' ||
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

    const preferences = await scheduleStore.upsertFoodPreferences(
      req.user.id,
      {
        dietary_type,
        preferred_cuisines: Array.isArray(preferred_cuisines) ? preferred_cuisines : [],
        disliked_items: Array.isArray(disliked_items) ? disliked_items : [],
        daily_budget: budgetNum,
        meal_type: meal_type || 'lunch',
        variety_preference: variety_preference || 'balanced',
      },
      { dbClient: req.dbClient }
    );

    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

export default router;
