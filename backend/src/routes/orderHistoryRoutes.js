import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { cancelOccurrence } from '../services/confirmationService.js';

const router = Router();
router.use(requireAuth);

router.get('/history', async (req, res, next) => {
  try {
    const order_history = await scheduleStore.listOrderHistory(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json({ order_history });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await cancelOccurrence(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
