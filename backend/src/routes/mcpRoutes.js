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
    const result = await swiggyMcpService.getSavedAddresses(req.user.id, {
      requestId: req.id || null,
    });
    res.json({
      addresses: result.addresses,
      default_address: result.default_address,
      mcp_mode: result.mode,
      mode_label: result.mode_label,
      simulated: result.simulated,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/call', async (req, res, next) => {
  try {
    const { tool, arguments: rawArgs } = req.body || {};
    if (!tool || typeof tool !== 'string' || !tool.trim()) {
      return res.status(400).json({
        error: {
          code: 'MCP_VALIDATION_ERROR',
          message: 'tool (non-empty string) is required',
        },
        code: 'MCP_VALIDATION_ERROR',
        message: 'tool (non-empty string) is required',
        requestId: req.id || null,
      });
    }

    const args =
      rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
        ? { ...rawArgs }
        : {};
    // always bind user-scoped MCP calls to the authenticated caller
    if (tool === 'swiggy_get_saved_addresses' || tool === 'swiggy_create_cart') {
      args.userId = req.user.id;
    } else if (args.userId !== undefined) {
      args.userId = req.user.id;
    }

    const result = await swiggyMcpService.callTool(tool.trim(), args, {
      userId: req.user.id,
      requestId: req.id || null,
    });
    return res.json(result);
  } catch (err) {
    if (err?.status && err?.code) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
        },
        code: err.code,
        message: err.message,
        requestId: req.id || null,
      });
    }
    return next(err);
  }
});

export default router;
