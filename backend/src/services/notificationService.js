import { env } from '../config/env.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { getLocalDatePartsInTimezone } from '../utils/timezone.js';
import { PUSH_EVENT_TYPES, sendPushToUser } from './pushService.js';

function hhmmToMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00')
    .slice(0, 5)
    .split(':')
    .map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Checks if `now` falls within the user's configured IST quiet hours window.
 * Properly handles overnight ranges such as 22:30 -> 07:00.
 */
export function isWithinQuietHoursIst(now = new Date(), prefs = {}) {
  if (!prefs?.quiet_hours_enabled) return false;
  const startMins = hhmmToMinutes(prefs.quiet_hours_start || '22:30');
  const endMins = hhmmToMinutes(prefs.quiet_hours_end || '07:00');
  if (startMins === endMins) return false;

  const parts = getLocalDatePartsInTimezone(now, 'Asia/Kolkata');
  const nowMins = parts.hour * 60 + parts.minute;

  if (startMins < endMins) {
    return nowMins >= startMins && nowMins < endMins;
  }
  return nowMins >= startMins || nowMins < endMins;
}

export function isNotificationCategoryEnabled(category, prefs = {}) {
  switch (category) {
    case 'reminder':
      return prefs.category_confirmations !== false;
    case 'missed':
      return prefs.category_missed !== false;
    case 'price_alert':
    case 'unavailable':
      return prefs.category_price_alerts !== false;
    case 'holiday':
      return prefs.category_holidays !== false;
    default:
      return true;
  }
}

/**
 * Pluggable Phase 06 notification dispatcher.
 * Persists in-app notifications idempotently via `dedupeKey`, honors category toggles
 * and IST quiet hours (keeping urgent/critical deadline alerts clear), and records
 * simulated/push channel delivery cleanly without failing when VAPID/SMTP are absent.
 */
export async function dispatchNotification({
  userId,
  category = 'system',
  severity = 'info',
  title,
  message,
  actionUrl = null,
  actionLabel = null,
  occurrenceId = null,
  scheduleId = null,
  dedupeKey,
  critical = false,
  pushEventType = null,
  pushPayload = null,
  now = new Date(),
  webPushOverride = null,
}) {
  if (!userId) {
    return { dispatched: false, reason: 'missing_user_id', notification: null };
  }

  const prefs = await scheduleStore.getNotificationPreferences(userId);

  if (!isNotificationCategoryEnabled(category, prefs)) {
    return { dispatched: false, reason: 'category_disabled', notification: null };
  }

  if (!critical && isWithinQuietHoursIst(now, prefs)) {
    return { dispatched: false, reason: 'quiet_hours', notification: null };
  }

  if (!prefs.in_app_enabled && !prefs.browser_push_enabled) {
    return { dispatched: false, reason: 'channels_disabled', notification: null };
  }

  const deliveryChannels = [];
  if (prefs.in_app_enabled) {
    deliveryChannels.push('in_app');
  }

  let pushDelivered = false;
  if (
    prefs.browser_push_enabled &&
    pushEventType &&
    (webPushOverride || env.vapid.configured)
  ) {
    try {
      const pushRes = await sendPushToUser(
        userId,
        pushEventType || PUSH_EVENT_TYPES.CONFIRMATION_REQUIRED,
        pushPayload || { occurrence_id: occurrenceId, title, message },
        { webPushOverride }
      );
      if (pushRes?.sent > 0) {
        pushDelivered = true;
        deliveryChannels.push('browser_push');
      }
    } catch {
      // Never fail in-app persistence if push delivery fails
    }
  }

  if (deliveryChannels.length === 0) {
    deliveryChannels.push('in_app_log_only');
  }

  const { created, notification } = await scheduleStore.createAppNotificationIdempotent({
    user_id: userId,
    category,
    severity,
    title,
    message,
    action_url: actionUrl,
    action_label: actionLabel,
    occurrence_id: occurrenceId,
    schedule_id: scheduleId,
    dedupe_key: dedupeKey,
    delivery_channels: deliveryChannels,
    delivery_status: pushDelivered ? 'delivered_multi_channel' : 'delivered',
    created_at: now.toISOString(),
  });

  return {
    dispatched: created,
    deduped: !created,
    notification,
    delivery_channels: deliveryChannels,
  };
}

/**
 * Processes due notifications and expires missed confirmation windows from persistent DB state.
 * Safe to run repeatedly and across server restarts (idempotent).
 * Preserves legacy scheduler row transitions for Phases 01 to 05 compatibility.
 */
export async function processDueNotifications({ now = new Date(), userId = null } = {}) {
  const nowMs = now.getTime();
  const pendingNotifs = await scheduleStore.listNotifications({
    userId,
    status: 'pending',
  });

  const sent = [];
  const failed = [];
  const expiredOccurrences = [];

  for (const notif of pendingNotifs) {
    const notifyMs = new Date(notif.notify_at).getTime();
    const expiresMs = new Date(notif.expires_at).getTime();

    if (nowMs >= expiresMs) {
      const updatedNotif = await scheduleStore.updateNotificationIfStatus(
        notif.id,
        ['pending'],
        {
          status: 'failed',
          error_message: 'Missed notification window; confirmation deadline expired.',
        }
      );
      if (!updatedNotif) continue;
      failed.push(updatedNotif);

      const expiredOcc = await scheduleStore.updateOccurrenceIfStatus(
        notif.scheduled_order_id,
        ['pending_confirmation', 'unavailable'],
        { status: 'expired', lifecycle_stage: 'EXPIRED' }
      );
      if (expiredOcc) {
        expiredOccurrences.push(expiredOcc);

        const food = expiredOcc.food_item_id
          ? await scheduleStore.getFoodItemById(expiredOcc.food_item_id)
          : null;
        await scheduleStore.upsertOrderHistory({
          user_id: notif.user_id,
          scheduled_order_id: expiredOcc.id,
          food_item_id: expiredOcc.food_item_id,
          food_name_snapshot: food?.name || 'Scheduled Meal',
          restaurant_name_snapshot: food?.restaurant_name || 'Partner Restaurant',
          total_amount: 0,
          order_status: 'expired',
        });

        await dispatchNotification({
          userId: notif.user_id,
          category: 'missed',
          severity: 'warning',
          title: 'Confirmation Window Missed',
          message: `${food?.name || expiredOcc.schedule_title_snapshot || 'Scheduled Meal'} (${expiredOcc.scheduled_date}) expired without confirmation. No order was placed.`,
          actionUrl: '/history',
          actionLabel: 'View History',
          occurrenceId: expiredOcc.id,
          scheduleId: expiredOcc.schedule_id,
          dedupeKey: `missed:${expiredOcc.id}`,
          critical: true,
          now,
        });
      }
    } else if (nowMs >= notifyMs) {
      const updatedNotif = await scheduleStore.updateNotificationIfStatus(
        notif.id,
        ['pending'],
        {
          status: 'sent',
          sent_at: now.toISOString(),
          error_message: null,
        }
      );
      if (updatedNotif) {
        sent.push(updatedNotif);
      }
    }
  }

  // Also expire any 'sent' notifications whose occurrence is still unconfirmed past expiry
  const sentNotifs = await scheduleStore.listNotifications({
    userId,
    status: 'sent',
  });
  for (const notif of sentNotifs) {
    const expiresMs = new Date(notif.expires_at).getTime();
    if (nowMs >= expiresMs) {
      const expiredOcc = await scheduleStore.updateOccurrenceIfStatus(
        notif.scheduled_order_id,
        ['pending_confirmation', 'unavailable'],
        { status: 'expired', lifecycle_stage: 'EXPIRED' }
      );
      if (expiredOcc) {
        expiredOccurrences.push(expiredOcc);

        const food = expiredOcc.food_item_id
          ? await scheduleStore.getFoodItemById(expiredOcc.food_item_id)
          : null;
        await scheduleStore.upsertOrderHistory({
          user_id: notif.user_id,
          scheduled_order_id: expiredOcc.id,
          food_item_id: expiredOcc.food_item_id,
          food_name_snapshot: food?.name || 'Scheduled Meal',
          restaurant_name_snapshot: food?.restaurant_name || 'Partner Restaurant',
          total_amount: 0,
          order_status: 'expired',
        });

        await dispatchNotification({
          userId: notif.user_id,
          category: 'missed',
          severity: 'warning',
          title: 'Confirmation Window Missed',
          message: `${food?.name || expiredOcc.schedule_title_snapshot || 'Scheduled Meal'} (${expiredOcc.scheduled_date}) expired without confirmation. No order was placed.`,
          actionUrl: '/history',
          actionLabel: 'View History',
          occurrenceId: expiredOcc.id,
          scheduleId: expiredOcc.schedule_id,
          dedupeKey: `missed:${expiredOcc.id}`,
          critical: true,
          now,
        });
      }
    }
  }

  return { sent, failed, expiredOccurrences };
}

export function startNotificationWorker(intervalMs = 30000) {
  processDueNotifications().catch((err) => {
    console.error('[Notification Worker Startup Error]', err.message);
  });

  const timer = setInterval(() => {
    processDueNotifications().catch((err) => {
      console.error('[Notification Worker Error]', err.message);
    });
  }, intervalMs);

  if (timer.unref) timer.unref();
  return timer;
}
