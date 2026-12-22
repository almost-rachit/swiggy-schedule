import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { swiggyMcpService } from '../services/swiggyMcpService.js';

const router = Router();
router.use(requireAuth);

router.get('/status', (_req, res) => {
  res.json(swiggyMcpService.getStatus());
});

router.get('/traces', (req, res) => {
  const limit = Number(req.query.limit || 10);
  res.json(swiggyMcpService.getTracesForUser(req.user.id, { limit }));
});

router.get('/addresses', async (req, res, next) => {
  try {
    const result = await swiggyMcpService.getSavedAddresses(req.user.id);
    res.json({
      addresses: result.addresses,
      default_address: result.default_address,
      mcp_mode: result.mode,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
