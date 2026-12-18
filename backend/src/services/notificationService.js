import { scheduleStore } from '../db/scheduleStore.js';

/**
 * Processes due notifications and expires missed confirmation windows from persistent DB state.
 * Safe to run repeatedly and across server restarts (idempotent).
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
      // Atomic transition: only one worker can claim this 'pending' notification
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

      // Atomic transition: never expire an already-confirmed occurrence
      const expiredOcc = await scheduleStore.updateOccurrenceIfStatus(
        notif.scheduled_order_id,
        ['pending_confirmation', 'unavailable'],
        { status: 'expired' }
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
      // Atomic transition: never expire an already-confirmed occurrence
      const expiredOcc = await scheduleStore.updateOccurrenceIfStatus(
        notif.scheduled_order_id,
        ['pending_confirmation', 'unavailable'],
        { status: 'expired' }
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
      }
    }
  }

  return { sent, failed, expiredOccurrences };
}

export function startNotificationWorker(intervalMs = 30000) {
  // Recover and process any due notifications immediately on startup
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
