import { Router } from 'express';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { processDueNotifications } from '../services/notificationService.js';
import { ValidationError } from '../services/scheduleService.js';

const router = Router();
router.use(requireAuth);

const VALID_LEAD_MINUTES = [30, 60, 90];
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));
    const unreadOnly = req.query.unreadOnly === 'true';
    const [inbox, legacySchedulerRows] = await Promise.all([
      scheduleStore.listAppNotifications(req.user.id, {
        limit,
        unreadOnly,
        dbClient: req.dbClient,
      }),
      scheduleStore.listNotifications({ userId: req.user.id }),
    ]);

    const allInbox = unreadOnly
      ? await scheduleStore.listAppNotifications(req.user.id, {
          limit: 200,
          dbClient: req.dbClient,
        })
      : inbox;
    const unreadCount = allInbox.filter((n) => !n.is_read).length;

    res.json({
      notifications: inbox,
      unread_count: unreadCount,
      scheduled_reminders: legacySchedulerRows,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/preferences', async (req, res, next) => {
  try {
    const preferences = await scheduleStore.getNotificationPreferences(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

router.put('/preferences', async (req, res, next) => {
  try {
    const body = req.body || {};

    if (
      body.reminder_lead_minutes !== undefined &&
      !VALID_LEAD_MINUTES.includes(Number(body.reminder_lead_minutes))
    ) {
      throw new ValidationError('reminder_lead_minutes must be 30, 60, or 90');
    }

    if (body.quiet_hours_start !== undefined && !HHMM_REGEX.test(String(body.quiet_hours_start))) {
      throw new ValidationError('quiet_hours_start must be in HH:MM (24h) format');
    }
    if (body.quiet_hours_end !== undefined && !HHMM_REGEX.test(String(body.quiet_hours_end))) {
      throw new ValidationError('quiet_hours_end must be in HH:MM (24h) format');
    }

    const allowedUpdates = {};
    if (body.in_app_enabled !== undefined) {
      allowedUpdates.in_app_enabled = Boolean(body.in_app_enabled);
    }
    if (body.browser_push_enabled !== undefined) {
      allowedUpdates.browser_push_enabled = Boolean(body.browser_push_enabled);
    }
    if (body.reminder_lead_minutes !== undefined) {
      allowedUpdates.reminder_lead_minutes = Number(body.reminder_lead_minutes);
    }
    if (body.category_confirmations !== undefined) {
      allowedUpdates.category_confirmations = Boolean(body.category_confirmations);
    }
    if (body.category_missed !== undefined) {
      allowedUpdates.category_missed = Boolean(body.category_missed);
    }
    if (body.category_price_alerts !== undefined) {
      allowedUpdates.category_price_alerts = Boolean(body.category_price_alerts);
    }
    if (body.category_holidays !== undefined) {
      allowedUpdates.category_holidays = Boolean(body.category_holidays);
    }
    if (body.quiet_hours_enabled !== undefined) {
      allowedUpdates.quiet_hours_enabled = Boolean(body.quiet_hours_enabled);
    }
    if (body.quiet_hours_start !== undefined) {
      allowedUpdates.quiet_hours_start = String(body.quiet_hours_start);
    }
    if (body.quiet_hours_end !== undefined) {
      allowedUpdates.quiet_hours_end = String(body.quiet_hours_end);
    }

    const preferences = await scheduleStore.upsertNotificationPreferences(
      req.user.id,
      allowedUpdates,
      { dbClient: req.dbClient }
    );
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', async (req, res, next) => {
  try {
    const updatedCount = await scheduleStore.markAllAppNotificationsRead(req.user.id, {
      dbClient: req.dbClient,
    });
    res.json({ updated_count: updatedCount, unread_count: 0 });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/read', async (req, res, next) => {
  try {
    const updated = await scheduleStore.markAppNotificationRead(
      req.user.id,
      req.params.id,
      { dbClient: req.dbClient }
    );
    if (!updated) {
      throw new ValidationError('Notification not found', 404);
    }
    const remaining = await scheduleStore.listAppNotifications(req.user.id, {
      limit: 200,
      unreadOnly: true,
      dbClient: req.dbClient,
    });
    res.json({ notification: updated, unread_count: remaining.length });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const deleted = await scheduleStore.dismissAppNotification(
      req.user.id,
      req.params.id,
      { dbClient: req.dbClient }
    );
    if (!deleted) {
      throw new ValidationError('Notification not found', 404);
    }
    const remaining = await scheduleStore.listAppNotifications(req.user.id, {
      limit: 200,
      unreadOnly: true,
      dbClient: req.dbClient,
    });
    res.json({ dismissed: true, unread_count: remaining.length });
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
