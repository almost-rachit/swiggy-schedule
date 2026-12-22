import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { rescheduleOccurrence } from '../services/confirmationService.js';

const router = Router();
router.use(requireAuth);

router.patch('/:id/reschedule', async (req, res, next) => {
  try {
    const { date, time, meal_type } = req.body || {};
    const result = await rescheduleOccurrence(req.user.id, req.params.id, {
      date,
      time,
      mealType: meal_type,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
