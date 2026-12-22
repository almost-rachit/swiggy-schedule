import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  applySkipSuggestion,
  createAvailabilityPeriodAndPause,
  deleteAvailabilityAndRestore,
  dismissSkipSuggestion,
  getAvailabilityOverviewForUser,
} from '../services/availabilityService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const overview = await getAvailabilityOverviewForUser(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const result = await createAvailabilityPeriodAndPause(req.user.id, req.body || {}, {
      dbClient: req.dbClient,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/pause-period', async (req, res, next) => {
  try {
    const result = await createAvailabilityPeriodAndPause(
      req.user.id,
      { ...(req.body || {}), autoPauseSchedules: true },
      { dbClient: req.dbClient }
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await deleteAvailabilityAndRestore(req.user.id, req.params.id, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/suggestions/apply', async (req, res, next) => {
  try {
    const result = await applySkipSuggestion(req.user.id, req.body || {}, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/suggestions/dismiss', async (req, res, next) => {
  try {
    const result = await dismissSkipSuggestion(req.user.id, req.body?.suggestionId, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
