import * as webpush from 'web-push';
import { env } from '../config/env.js';
import { scheduleStore } from '../db/scheduleStore.js';

export const PUSH_EVENT_TYPES = {
  RECOMMENDATION_READY: 'recommendation_ready',
  CONFIRMATION_REQUIRED: 'confirmation_required',
  DEADLINE_APPROACHING: 'deadline_approaching',
  ORDER_CONFIRMED: 'order_confirmed',
  ORDER_EXPIRED: 'order_expired',
  FOOD_UNAVAILABLE: 'food_unavailable',
  ALTERNATIVE_REQUIRED: 'alternative_required',
};

let vapidInitialized = false;

function ensureVapidConfigured(client = webpush) {
  if (client !== webpush) return true;
  if (!env.vapid.configured) return false;
  if (!vapidInitialized) {
    client.setVapidDetails(
      env.vapid.subject,
      env.vapid.publicKey,
      env.vapid.privateKey
    );
    vapidInitialized = true;
  }
  return true;
}

export function buildPushPayload(eventType, data = {}) {
  const mealLabel = data.meal_type === 'dinner' ? 'Dinner' : 'Lunch';
  const foodName = data.food_name || 'Your scheduled meal';
  const restaurantName = data.restaurant_name || 'Partner Restaurant';
  const totalPayable = data.total_payable ? `₹${data.total_payable}` : '';
  const occurrenceId = data.occurrence_id || data.scheduled_order_id || '';
  const scheduledDate = data.scheduled_date || '';
  const preferredTime = data.preferred_time ? String(data.preferred_time).slice(0, 5) : '';
  const whenLabel = [scheduledDate, preferredTime].filter(Boolean).join(' at ');

  const richDetails = [
    `${foodName} — ${restaurantName}`,
    whenLabel ? `Scheduled: ${whenLabel}` : null,
    totalPayable ? `Total (incl. fees): ${totalPayable}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const isActionable =
    Boolean(occurrenceId) &&
    (eventType === PUSH_EVENT_TYPES.CONFIRMATION_REQUIRED ||
      eventType === PUSH_EVENT_TYPES.DEADLINE_APPROACHING);

  const actions = isActionable
    ? [
        { action: 'confirm', title: 'Confirm' },
        { action: 'skip', title: 'Skip' },
      ]
    : [];

  const confirmUrl = occurrenceId
    ? `/confirmations?occurrenceId=${encodeURIComponent(occurrenceId)}`
    : '/confirmations';

  const templates = {
    [PUSH_EVENT_TYPES.RECOMMENDATION_READY]: {
      title: `${mealLabel} recommendation ready`,
      body: `${foodName} from ${restaurantName} ${totalPayable ? `(${totalPayable})` : ''} is prepared for your review.`,
      url: confirmUrl,
    },
    [PUSH_EVENT_TYPES.CONFIRMATION_REQUIRED]: {
      title: 'Swiggy Scheduled Meals',
      body: `Your meal is waiting for confirmation!\n${richDetails}`,
      url: confirmUrl,
    },
    [PUSH_EVENT_TYPES.DEADLINE_APPROACHING]: {
      title: 'Swiggy Scheduled Meals',
      body: `Confirmation deadline approaching!\n${richDetails}`,
      url: confirmUrl,
    },
    [PUSH_EVENT_TYPES.ORDER_CONFIRMED]: {
      title: `Simulated ${mealLabel.toLowerCase()} order confirmed`,
      body: `${foodName} from ${restaurantName} ${totalPayable ? `(${totalPayable})` : ''} is confirmed (simulated).`,
      url: '/history',
    },
    [PUSH_EVENT_TYPES.ORDER_EXPIRED]: {
      title: `Scheduled ${mealLabel.toLowerCase()} expired`,
      body: `No confirmation received for ${foodName} before cutoff. No order was placed.`,
      url: '/history',
    },
    [PUSH_EVENT_TYPES.FOOD_UNAVAILABLE]: {
      title: `${foodName} is unavailable`,
      body: `${foodName} from ${restaurantName} is currently unavailable. Please review your schedule.`,
      url: confirmUrl,
    },
    [PUSH_EVENT_TYPES.ALTERNATIVE_REQUIRED]: {
      title: `Alternative meal approval needed`,
      body: `${foodName} is unavailable. Approve ${data.alternative_food_name || 'a suggested alternative'} or skip.`,
      url: confirmUrl,
    },
  };

  const base = templates[eventType] || {
    title: 'Swiggy Scheduled Meals',
    body: data.message || 'You have an update on your scheduled meal.',
    url: confirmUrl,
  };

  return {
    event: eventType,
    title: data.title || base.title,
    body: data.body || base.body,
    url: data.url || base.url,
    tag: data.tag || `${eventType}:${occurrenceId || 'general'}`,
    occurrence_id: occurrenceId,
    food_name: foodName,
    restaurant_name: restaurantName,
    scheduled_date: scheduledDate || null,
    preferred_time: preferredTime || null,
    total_payable: data.total_payable ?? null,
    actions: Array.isArray(data.actions) ? data.actions : actions,
    timestamp: new Date().toISOString(),
  };
}

async function sendWithRetry(client, subscription, payloadString, maxAttempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await client.sendNotification(subscription, payloadString);
      return { ok: true, attempts: attempt };
    } catch (err) {
      lastError = err;
      const status = err?.statusCode || err?.status || 0;
      if (status === 404 || status === 410) {
        return { ok: false, gone: true, statusCode: status, error: err.message, attempts: attempt };
      }
      if (status >= 400 && status < 500 && status !== 429) {
        return { ok: false, gone: false, statusCode: status, error: err.message, attempts: attempt };
      }
    }
  }
  return {
    ok: false,
    gone: false,
    statusCode: lastError?.statusCode || 500,
    error: lastError?.message || 'Push delivery failed',
    attempts: maxAttempts,
  };
}

export async function sendPushToUser(
  userId,
  eventType,
  data = {},
  { webPushOverride = null } = {}
) {
  const client = webPushOverride || webpush;
  const configured = ensureVapidConfigured(client);
  const subscriptions = await scheduleStore.listUserPushSubscriptions(userId, {
    activeOnly: true,
  });

  if (!configured) {
    return {
      sent: 0,
      failed: 0,
      deactivated: 0,
      skipped: true,
      reason: 'VAPID keys not configured',
      subscriptions_count: subscriptions.length,
    };
  }

  if (subscriptions.length === 0) {
    return {
      sent: 0,
      failed: 0,
      deactivated: 0,
      skipped: false,
      subscriptions_count: 0,
    };
  }

  const payload = buildPushPayload(eventType, data);
  const payloadString = JSON.stringify(payload);

  let sent = 0;
  let failed = 0;
  let deactivated = 0;

  for (const sub of subscriptions) {
    const pushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.p256dh,
        auth: sub.auth,
      },
    };
    const res = await sendWithRetry(client, pushSub, payloadString, 3);
    if (res.ok) {
      sent += 1;
    } else if (res.gone) {
      deactivated += 1;
      await scheduleStore.deactivatePushSubscription(userId, sub.endpoint);
    } else {
      failed += 1;
    }
  }

  return {
    sent,
    failed,
    deactivated,
    skipped: false,
    subscriptions_count: subscriptions.length,
    payload,
  };
}
