import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getBudgetSummaryForUser,
  updateBudgetSettingsForUser,
} from '../services/budgetService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const summary = await getBudgetSummaryForUser(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const {
      budget_period,
      budget_amount,
      meal_allocation,
      budget_alerts_enabled,
    } = req.body || {};

    const summary = await updateBudgetSettingsForUser(
      req.user.id,
      {
        budget_period,
        budget_amount,
        meal_allocation,
        budget_alerts_enabled,
      },
      { dbClient: req.dbClient }
    );
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

export default router;
