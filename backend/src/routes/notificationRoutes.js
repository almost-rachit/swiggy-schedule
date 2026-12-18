import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { processDueNotifications } from '../services/notificationService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const notifications = await scheduleStore.listNotifications({ userId: req.user.id });
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.post('/process', async (req, res, next) => {
  try {
    const result = await processDueNotifications({ userId: req.user.id });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
