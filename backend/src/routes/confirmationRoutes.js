import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  approveAlternative,
  confirmOccurrence,
  listConfirmationsForUser,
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

router.post('/:id/confirm', async (req, res, next) => {
  try {
    const result = await confirmOccurrence(req.user.id, req.params.id, {
      forceExecutionError: Boolean(req.body?.forceExecutionError),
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

router.post('/:id/approve-alternative', async (req, res, next) => {
  try {
    const result = await approveAlternative(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
