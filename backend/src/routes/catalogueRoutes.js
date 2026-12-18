import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const catalogue = await scheduleStore.listCatalogue();
    res.json(catalogue);
  } catch (err) {
    next(err);
  }
});

export default router;
