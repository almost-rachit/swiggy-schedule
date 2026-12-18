import { Router } from 'express';
import { env } from '../config/env.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { PUSH_EVENT_TYPES, sendPushToUser } from '../services/pushService.js';

const router = Router();
router.use(requireAuth);

router.get('/vapid-public-key', (_req, res) => {
  res.json({
    configured: env.vapid.configured,
    publicKey: env.vapid.publicKey || null,
  });
});

router.get('/subscriptions', async (req, res, next) => {
  try {
    const subscriptions = await scheduleStore.listUserPushSubscriptions(req.user.id, {
      activeOnly: true,
      dbClient: req.dbClient,
    });
    res.json({ subscriptions });
  } catch (err) {
    next(err);
  }
});

router.post('/subscribe', async (req, res, next) => {
  try {
    const { endpoint, keys, user_agent } = req.body || {};
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({
        error: 'Valid push subscription with endpoint, keys.p256dh, and keys.auth is required',
      });
    }
    const subscription = await scheduleStore.savePushSubscription(
      req.user.id,
      { endpoint, keys, user_agent },
      { dbClient: req.dbClient }
    );
    res.status(201).json({ subscription });
  } catch (err) {
    next(err);
  }
});

router.post('/unsubscribe', async (req, res, next) => {
  try {
    const { endpoint } = req.body || {};
    if (!endpoint) {
      return res.status(400).json({ error: 'endpoint is required' });
    }
    const deactivated = await scheduleStore.deactivatePushSubscription(
      req.user.id,
      endpoint,
      { dbClient: req.dbClient }
    );
    res.json({ unsubscribed: Boolean(deactivated), subscription: deactivated });
  } catch (err) {
    next(err);
  }
});

router.post('/test', async (req, res, next) => {
  try {
    if (env.nodeEnv === 'production') {
      return res.status(403).json({
        error: 'Test push endpoint is restricted to development environments',
      });
    }

    const {
      event = PUSH_EVENT_TYPES.CONFIRMATION_REQUIRED,
      title,
      body,
      url,
      occurrence_id,
      food_name,
      restaurant_name,
      scheduled_date,
      preferred_time,
      total_payable,
      meal_type,
      actions,
    } = req.body || {};

    const result = await sendPushToUser(req.user.id, event, {
      title,
      body,
      url,
      occurrence_id,
      food_name,
      restaurant_name,
      scheduled_date,
      preferred_time,
      total_payable,
      meal_type,
      actions,
      tag: `test-push:${occurrence_id || Date.now()}`,
    });

    res.json({
      ok: result.sent > 0,
      sent: result.sent,
      failed: result.failed,
      deactivated: result.deactivated,
      skipped: result.skipped,
      reason: result.reason || null,
      subscriptions_count: result.subscriptions_count,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
