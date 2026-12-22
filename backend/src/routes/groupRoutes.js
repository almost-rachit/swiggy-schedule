import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  addMemberToGroup,
  confirmGroupOrder,
  createGroupForUser,
  listGroupsForUser,
  removeMemberFromGroup,
  updateGroupForUser,
  updateMemberInGroup,
} from '../services/groupMealService.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const result = await listGroupsForUser(req.user.id, { dbClient: req.dbClient });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const group = await createGroupForUser(req.user.id, req.body || {}, {
      dbClient: req.dbClient,
    });
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const group = await updateGroupForUser(req.user.id, req.params.id, req.body || {}, {
      dbClient: req.dbClient,
    });
    res.json({ group });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/members', async (req, res, next) => {
  try {
    const group = await addMemberToGroup(req.user.id, req.params.id, req.body || {}, {
      dbClient: req.dbClient,
    });
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/members/:memberId', async (req, res, next) => {
  try {
    const group = await updateMemberInGroup(
      req.user.id,
      req.params.id,
      req.params.memberId,
      req.body || {},
      { dbClient: req.dbClient }
    );
    res.json({ group });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/members/:memberId', async (req, res, next) => {
  try {
    const group = await removeMemberFromGroup(
      req.user.id,
      req.params.id,
      req.params.memberId,
      { dbClient: req.dbClient }
    );
    res.json({ group });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/confirm', async (req, res, next) => {
  try {
    const result = await confirmGroupOrder(req.user.id, req.params.id, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
