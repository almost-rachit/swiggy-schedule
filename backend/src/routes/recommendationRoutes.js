import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getDishAlternatives,
  getPersonalizedRecommendations,
} from '../services/recommendationService.js';
import { ValidationError } from '../services/scheduleService.js';

const router = Router();
router.use(requireAuth);

const VALID_DIETS = ['veg', 'egg', 'eggetarian', 'vegan', 'non_veg', 'any'];
const VALID_SPICE = ['mild', 'medium', 'spicy'];
const VALID_NUTRITION = ['balanced', 'high_protein', 'light', 'comfort'];

router.get('/personalized', async (req, res, next) => {
  try {
    const mealType = req.query.mealType ? String(req.query.mealType).toLowerCase() : null;
    if (mealType && !['lunch', 'dinner'].includes(mealType)) {
      throw new ValidationError("mealType must be 'lunch' or 'dinner'");
    }

    const limit = req.query.limit ? Number(req.query.limit) : 6;
    const overridePrefs = {};

    if (req.query.dietaryType && VALID_DIETS.includes(String(req.query.dietaryType))) {
      overridePrefs.dietary_type = String(req.query.dietaryType);
    }
    if (req.query.spiceLevel && VALID_SPICE.includes(String(req.query.spiceLevel))) {
      overridePrefs.spice_level = String(req.query.spiceLevel);
    }
    if (req.query.nutritionFocus && VALID_NUTRITION.includes(String(req.query.nutritionFocus))) {
      overridePrefs.nutrition_focus = String(req.query.nutritionFocus);
    }
    if (req.query.maxBudget !== undefined && req.query.maxBudget !== '') {
      const b = Number(req.query.maxBudget);
      if (Number.isFinite(b) && b >= 50) {
        overridePrefs.daily_budget = b;
      }
    }
    if (req.query.preferredCuisines !== undefined) {
      overridePrefs.preferred_cuisines = String(req.query.preferredCuisines)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
    }

    const useLearning = req.query.useLearning !== 'false';

    const result = await getPersonalizedRecommendations({
      userId: req.user.id,
      mealType,
      limit,
      dbClient: req.dbClient,
      overridePrefs,
      useLearning,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/alternatives', async (req, res, next) => {
  try {
    const dishId = req.query.dishId ? String(req.query.dishId).trim() : '';
    if (!dishId) {
      throw new ValidationError('dishId query parameter is required');
    }

    const mealType = req.query.mealType ? String(req.query.mealType).toLowerCase() : null;
    if (mealType && !['lunch', 'dinner'].includes(mealType)) {
      throw new ValidationError("mealType must be 'lunch' or 'dinner'");
    }

    const limit = req.query.limit ? Number(req.query.limit) : 3;
    const result = await getDishAlternatives({
      userId: req.user.id,
      dishId,
      mealType,
      limit,
      dbClient: req.dbClient,
    });

    if (!result.found) {
      throw new ValidationError('Dish not found in catalogue', 404);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
