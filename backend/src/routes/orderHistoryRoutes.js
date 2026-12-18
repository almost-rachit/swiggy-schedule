import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';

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

export default router;
