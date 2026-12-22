import { Router } from 'express';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  approveAlternative,
  cancelOccurrence,
  confirmAllOccurrences,
  confirmOccurrence,
  listConfirmationsForUser,
  regenerateAiOccurrence,
  skipOccurrence,
  unskipOccurrence,
} from '../services/confirmationService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const confirmations = await listConfirmationsForUser(req.user.id);
    res.json({ confirmations });
  } catch (err) {
    next(err);
  }
});

router.post('/confirm-all', async (req, res, next) => {
  try {
    const rawIds = req.body?.occurrenceIds;
    const occurrenceIds = Array.isArray(rawIds)
      ? rawIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim())
      : null;
    const result = await confirmAllOccurrences(req.user.id, { occurrenceIds });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/confirm', async (req, res, next) => {
  try {
    // Strictly server-authoritative pricing; ignore any client-supplied price/total/status.
    const forceExecutionError =
      env.nodeEnv !== 'production' && Boolean(req.body?.forceExecutionError);
    const result = await confirmOccurrence(req.user.id, req.params.id, {
      forceExecutionError,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/skip', async (req, res, next) => {
  try {
    const result = await skipOccurrence(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/unskip', async (req, res, next) => {
  try {
    const result = await unskipOccurrence(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const result = await cancelOccurrence(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve-alternative', async (req, res, next) => {
  try {
    const result = await approveAlternative(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/regenerate', async (req, res, next) => {
  try {
    const preferredFoodItemId =
      typeof req.body?.preferred_food_item_id === 'string' &&
      req.body.preferred_food_item_id.trim()
        ? req.body.preferred_food_item_id.trim()
        : null;
    const result = await regenerateAiOccurrence(req.user.id, req.params.id, {
      preferredFoodItemId,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
