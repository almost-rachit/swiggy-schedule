import { Router } from 'express';
import { env } from '../config/env.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getAutomationWorkerState,
  runAutomationTick,
} from '../services/automationWorker.js';
import { getLocalDatePartsInTimezone } from '../utils/timezone.js';

const router = Router();
router.use(requireAuth);

router.get('/status', async (req, res, next) => {
  try {
    const [schedules, occurrences, jobs, logs, unreadInbox, subscriptions, catalogue] =
      await Promise.all([
        scheduleStore.listSchedules(req.user.id, { dbClient: req.dbClient }),
        scheduleStore.listUserOccurrences(req.user.id, { dbClient: req.dbClient }),
        scheduleStore.listUserAutomationJobs(req.user.id, { limit: 25, dbClient: req.dbClient }),
        scheduleStore.listAutomationLogs(req.user.id, { limit: 20, dbClient: req.dbClient }),
        scheduleStore.listAppNotifications(req.user.id, {
          limit: 200,
          unreadOnly: true,
          dbClient: req.dbClient,
        }),
        scheduleStore.listUserPushSubscriptions(req.user.id, {
          activeOnly: true,
          dbClient: req.dbClient,
        }),
        scheduleStore.listCatalogue(),
      ]);

    const worker = getAutomationWorkerState();
    const now = new Date();
    const todayIst = getLocalDatePartsInTimezone(now, 'Asia/Kolkata').dateStr;

    const upcoming = occurrences
      .filter(
        (o) =>
          ['pending_confirmation', 'confirmed', 'unavailable'].includes(o.status) &&
          o.scheduled_date >= todayIst
      )
      .sort((a, b) => {
        const dateCmp = a.scheduled_date.localeCompare(b.scheduled_date);
        if (dateCmp !== 0) return dateCmp;
        return (a.preferred_delivery_at || '').localeCompare(b.preferred_delivery_at || '');
      });

    const nextOccurrenceRaw = upcoming[0] || null;
    let nextOccurrence = null;
    if (nextOccurrenceRaw) {
      const sched = schedules.find((s) => s.id === nextOccurrenceRaw.schedule_id) || null;
      const food = nextOccurrenceRaw.food_item_id
        ? catalogue.food_items.find((f) => f.id === nextOccurrenceRaw.food_item_id) || null
        : null;
      nextOccurrence = {
        ...nextOccurrenceRaw,
        schedule_title: sched?.title || 'Scheduled Meal',
        meal_type: sched?.meal_type || 'lunch',
        selection_mode: sched?.selection_mode || 'fixed',
        food_name: food?.name || nextOccurrenceRaw.cart_snapshot?.food_name || null,
        restaurant_name:
          food?.restaurant_name || nextOccurrenceRaw.cart_snapshot?.restaurant_name || null,
      };
    }

    const failedJobs = jobs.filter((j) => j.status === 'failed' || j.status === 'retrying');

    res.json({
      worker: {
        ...worker,
        poll_interval_ms: worker.interval_ms || 30000,
        vapid_configured: env.vapid.configured,
      },
      push: {
        enabled: subscriptions.length > 0,
        active_subscriptions: subscriptions.length,
        vapid_configured: env.vapid.configured,
      },
      active_schedules_count: schedules.filter((s) => s.active).length,
      total_schedules_count: schedules.length,
      unread_notifications_count: unreadInbox.length,
      next_occurrence: nextOccurrence,
      next_processing_at:
        nextOccurrence?.prepare_at ||
        nextOccurrence?.order_processing_at ||
        null,
      failed_jobs_count: failedJobs.length,
      failed_jobs: failedJobs,
      recent_jobs: jobs,
      recent_logs: logs,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/jobs', async (req, res, next) => {
  try {
    const jobs = await scheduleStore.listUserAutomationJobs(req.user.id, {
      limit: Number(req.query.limit || 30),
      dbClient: req.dbClient,
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

async function handleRunNow(req, res, next) {
  try {
    const now = req.body?.now ? new Date(req.body.now) : new Date();
    if (Number.isNaN(now.getTime())) {
      return res.status(400).json({ error: 'Invalid now timestamp' });
    }
    const result = await runAutomationTick({
      now,
      userId: req.user.id,
      trigger: 'manual',
    });
    res.json({ result });
  } catch (err) {
    next(err);
  }
}

router.post('/run', handleRunNow);
router.post('/run-now', handleRunNow);

export default router;
