import { scheduleStore } from '../db/scheduleStore.js';
import { calculatePricing, filterEligibleCatalogue, recommendMealForUser } from './aiRecommendationService.js';
import { generateOccurrencesForSchedule } from './scheduleService.js';
import { processDueNotifications } from './notificationService.js';
import { PUSH_EVENT_TYPES, sendPushToUser } from './pushService.js';

let workerIntervalHandle = null;
let cycleInFlight = false;
let lastCycleSummary = null;

const MAX_EXECUTION_ATTEMPTS = 3;

function buildCartSnapshot(food, pricing, paymentMethod) {
  return {
    food_item_id: food.id,
    food_name: food.name,
    restaurant_id: food.restaurant_id,
    restaurant_name: food.restaurant_name,
    price: pricing.item_price,
    delivery_fee: pricing.delivery_fee,
    platform_fee: pricing.platform_fee,
    total_payable: pricing.total_payable,
    payment_method: paymentMethod || 'upi',
    is_simulated: true,
    prepared_at: new Date().toISOString(),
  };
}

/**
 * Step A: Generate due occurrences for all active schedules (in each schedule's timezone).
 */
async function generateDueOccurrences({ now, userId = null, geminiClientOverride }) {
  const activeSchedules = await scheduleStore.listAllActiveSchedules();
  const targetSchedules = userId
    ? activeSchedules.filter((s) => s.user_id === userId)
    : activeSchedules;

  let generatedCount = 0;
  for (const sched of targetSchedules) {
    try {
      const created = await generateOccurrencesForSchedule(sched, {
        referenceDate: now,
        daysAhead: 7,
        geminiClientOverride,
      });
      for (const occ of created) {
        generatedCount += 1;
        await scheduleStore.upsertAutomationJobIdempotent({
          user_id: sched.user_id,
          schedule_id: sched.id,
          scheduled_order_id: occ.id,
          job_type: 'generate_occurrence',
          idempotency_key: `generate:${sched.id}:${occ.scheduled_date}`,
          status: 'completed',
          payload: { scheduled_date: occ.scheduled_date, meal_type: sched.meal_type },
        });
      }
    } catch (err) {
      await scheduleStore.upsertAutomationJobIdempotent({
        user_id: sched.user_id,
        schedule_id: sched.id,
        job_type: 'generate_occurrence',
        idempotency_key: `generate_err:${sched.id}:${now.toISOString().slice(0, 13)}`,
        status: 'failed',
        last_error: err.message,
      });
    }
  }
  return generatedCount;
}

/**
 * Step B: At prepare_at (-60 min), finalize AI/Fixed recommendation, validate availability/budget,
 * build cart_snapshot, and transition OCCURRENCE_GENERATED -> RECOMMENDATION_READY -> CART_PREPARED (or UNAVAILABLE).
 */
async function prepareDueOccurrences({
  occurrences,
  now,
  webPushOverride,
  geminiClientOverride,
}) {
  let preparedCount = 0;
  let unavailableCount = 0;

  const catalogue = await scheduleStore.listCatalogue();
  const nowMs = now.getTime();

  for (const occ of occurrences) {
    if (occ.status !== 'pending_confirmation') continue;
    const stage = occ.lifecycle_stage || 'OCCURRENCE_GENERATED';
    if (stage !== 'OCCURRENCE_GENERATED' && stage !== 'RECOMMENDATION_READY') continue;

    const prepareMs = occ.prepare_at
      ? new Date(occ.prepare_at).getTime()
      : new Date(occ.confirmation_deadline).getTime() - 50 * 60 * 1000;

    if (nowMs < prepareMs) continue;

    const jobKey = `prepare:${occ.id}`;
    const { created: jobCreated, job } = await scheduleStore.upsertAutomationJobIdempotent({
      user_id: occ.user_id,
      schedule_id: occ.schedule_id,
      scheduled_order_id: occ.id,
      job_type: 'prepare_cart',
      idempotency_key: jobKey,
      status: 'running',
    });
    if (!jobCreated && job?.status === 'completed') continue;

    try {
      const preferences = await scheduleStore.getFoodPreferences(occ.user_id);
      const schedule = occ.schedule;
      let food = occ.food_item_id
        ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
        : null;
      let aiExplanation = occ.ai_explanation || null;

      if (!food && schedule?.selection_mode === 'ai') {
        const recent = await scheduleStore.listRecentRecommendedFoodIds(occ.user_id, 5);
        const rec = await recommendMealForUser({
          catalogue: catalogue.food_items,
          preferences,
          mealType: schedule.meal_type || 'lunch',
          recentFoodIds: recent,
          geminiClientOverride,
        });
        if (rec.recommended && rec.food_item) {
          food = rec.food_item;
          aiExplanation = rec.explanation;
        }
      }

      if (!food || !food.availability_status || !food.restaurant_available) {
        const eligibleAlts = filterEligibleCatalogue({
          catalogue: catalogue.food_items,
          preferences,
          mealType: schedule?.meal_type || 'lunch',
        }).filter((f) => f.id !== occ.food_item_id);
        const alt = eligibleAlts[0] || null;
        const altPricing = alt ? calculatePricing(alt) : null;

        await scheduleStore.updateOccurrenceIfStatus(
          occ.id,
          ['pending_confirmation'],
          {
            status: 'unavailable',
            lifecycle_stage: 'UNAVAILABLE',
            alternative_food_item_id: alt ? alt.id : null,
            ai_explanation: alt
              ? `${food?.name || 'Selected item'} is unavailable. Suggested alternative: ${alt.name} from ${alt.restaurant_name} (₹${altPricing.total_payable} incl. fees). Explicit approval required.`
              : `${food?.name || 'Selected item'} is unavailable and no alternative fits your budget.`,
          }
        );

        await sendPushToUser(
          occ.user_id,
          alt ? PUSH_EVENT_TYPES.ALTERNATIVE_REQUIRED : PUSH_EVENT_TYPES.FOOD_UNAVAILABLE,
          {
            occurrence_id: occ.id,
            meal_type: schedule?.meal_type || 'lunch',
            food_name: food?.name || 'Scheduled meal',
            restaurant_name: food?.restaurant_name || 'Partner Restaurant',
            alternative_food_name: alt?.name || null,
          },
          { webPushOverride }
        );

        await scheduleStore.updateAutomationJob(job.id, {
          status: 'completed',
          payload: { outcome: 'UNAVAILABLE', alternative_id: alt?.id || null },
        });
        unavailableCount += 1;
        continue;
      }

      const pricing = calculatePricing(food);
      const cartSnapshot = buildCartSnapshot(
        food,
        pricing,
        occ.payment_method || schedule?.payment_method || 'upi'
      );

      await scheduleStore.updateOccurrenceIfStatus(
        occ.id,
        ['pending_confirmation'],
        {
          food_item_id: food.id,
          total_amount: pricing.total_payable,
          ai_explanation: aiExplanation,
          cart_snapshot: cartSnapshot,
          lifecycle_stage: 'CART_PREPARED',
        }
      );

      await sendPushToUser(
        occ.user_id,
        PUSH_EVENT_TYPES.RECOMMENDATION_READY,
        {
          occurrence_id: occ.id,
          meal_type: schedule?.meal_type || 'lunch',
          food_name: food.name,
          restaurant_name: food.restaurant_name,
          total_payable: pricing.total_payable,
        },
        { webPushOverride }
      );

      await scheduleStore.updateAutomationJob(job.id, {
        status: 'completed',
        payload: { food_item_id: food.id, total_payable: pricing.total_payable },
      });
      preparedCount += 1;
    } catch (err) {
      await scheduleStore.updateAutomationJob(job.id, {
        status: 'failed',
        last_error: err.message,
      });
    }
  }

  return { preparedCount, unavailableCount };
}

/**
 * Step C: At notify_at (-30 min), transition CART_PREPARED -> PENDING_CONFIRMATION and send confirmation_required push.
 * Also sends deadline_approaching push when <= 15m remain before confirmation_deadline.
 */
async function notifyDueConfirmations({ occurrences, now, userId, webPushOverride }) {
  const notifResult = await processDueNotifications({ now, userId });
  const nowMs = now.getTime();
  let pushSentCount = 0;
  let reminderSentCount = 0;

  const notifications = await scheduleStore.listNotifications({ userId });
  const notifByOcc = new Map(notifications.map((n) => [n.scheduled_order_id, n]));
  const catalogue = await scheduleStore.listCatalogue();

  for (const occ of occurrences) {
    if (occ.status !== 'pending_confirmation') continue;
    const notif = notifByOcc.get(occ.id);
    if (!notif) continue;

    const notifyMs = new Date(notif.notify_at).getTime();
    const deadlineMs = new Date(occ.confirmation_deadline).getTime();
    if (nowMs < notifyMs || nowMs > deadlineMs) continue;

    const food = occ.food_item_id
      ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
      : null;

    if (occ.lifecycle_stage !== 'PENDING_CONFIRMATION') {
      const { created, job } = await scheduleStore.upsertAutomationJobIdempotent({
        user_id: occ.user_id,
        schedule_id: occ.schedule_id,
        scheduled_order_id: occ.id,
        job_type: 'notify_confirmation',
        idempotency_key: `notify:${occ.id}`,
        status: 'running',
      });

      if (created || job?.status !== 'completed') {
        await scheduleStore.updateOccurrenceIfStatus(
          occ.id,
          ['pending_confirmation'],
          { lifecycle_stage: 'PENDING_CONFIRMATION' }
        );
        const pushRes = await sendPushToUser(
          occ.user_id,
          PUSH_EVENT_TYPES.CONFIRMATION_REQUIRED,
          {
            occurrence_id: occ.id,
            meal_type: occ.schedule?.meal_type || 'lunch',
            food_name: food?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal',
            restaurant_name: food?.restaurant_name || occ.cart_snapshot?.restaurant_name || 'Partner Restaurant',
            scheduled_date: occ.scheduled_date,
            preferred_time: occ.schedule?.preferred_time || '13:00',
            total_payable: occ.total_amount || occ.cart_snapshot?.total_payable || 0,
          },
          { webPushOverride }
        );
        await scheduleStore.updateAutomationJob(job.id, {
          status: 'completed',
          payload: { push_sent: pushRes.sent, skipped: pushRes.skipped },
        });
        pushSentCount += pushRes.sent;
      }
    }

    // Deadline approaching reminder (within 15 min of cutoff)
    const fifteenMinMs = 15 * 60 * 1000;
    if (deadlineMs - nowMs <= fifteenMinMs && deadlineMs - nowMs > 0) {
      const { created: remCreated, job: remJob } = await scheduleStore.upsertAutomationJobIdempotent({
        user_id: occ.user_id,
        schedule_id: occ.schedule_id,
        scheduled_order_id: occ.id,
        job_type: 'deadline_approaching',
        idempotency_key: `deadline_approaching:${occ.id}`,
        status: 'running',
      });
      if (remCreated) {
        const pushRes = await sendPushToUser(
          occ.user_id,
          PUSH_EVENT_TYPES.DEADLINE_APPROACHING,
          {
            occurrence_id: occ.id,
            meal_type: occ.schedule?.meal_type || 'lunch',
            food_name: food?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal',
            restaurant_name: food?.restaurant_name || occ.cart_snapshot?.restaurant_name || 'Partner Restaurant',
            scheduled_date: occ.scheduled_date,
            preferred_time: occ.schedule?.preferred_time || '13:00',
            total_payable: occ.total_amount || occ.cart_snapshot?.total_payable || 0,
          },
          { webPushOverride }
        );
        await scheduleStore.updateAutomationJob(remJob.id, {
          status: 'completed',
          payload: { push_sent: pushRes.sent },
        });
        reminderSentCount += pushRes.sent;
      }
    }
  }

  return {
    in_app_sent: notifResult.sent,
    in_app_expired: notifResult.expired,
    push_sent: pushSentCount,
    reminder_sent: reminderSentCount,
  };
}

/**
 * Step D: Expire any pending_confirmation / unavailable occurrences past confirmation_deadline.
 * Never auto-purchases or auto-confirms.
 */
async function expireMissedOccurrences({ occurrences, now, webPushOverride }) {
  let expiredCount = 0;
  const nowMs = now.getTime();
  const catalogue = await scheduleStore.listCatalogue();

  for (const occ of occurrences) {
    if (!['pending_confirmation', 'unavailable'].includes(occ.status)) continue;
    const deadlineMs = new Date(occ.confirmation_deadline).getTime();
    if (nowMs <= deadlineMs) continue;

    const expired = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['pending_confirmation', 'unavailable'],
      { status: 'expired', lifecycle_stage: 'EXPIRED' }
    );
    if (!expired) continue;

    const food = occ.food_item_id
      ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
      : null;

    await scheduleStore.upsertOrderHistory({
      user_id: occ.user_id,
      scheduled_order_id: occ.id,
      food_item_id: occ.food_item_id,
      food_name_snapshot: food?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal',
      restaurant_name_snapshot: food?.restaurant_name || occ.cart_snapshot?.restaurant_name || 'Partner Restaurant',
      total_amount: 0,
      payment_method: occ.payment_method || 'upi',
      order_status: 'expired',
    });

    await sendPushToUser(
      occ.user_id,
      PUSH_EVENT_TYPES.ORDER_EXPIRED,
      {
        occurrence_id: occ.id,
        meal_type: occ.schedule?.meal_type || 'lunch',
        food_name: food?.name || 'Scheduled Meal',
      },
      { webPushOverride }
    );

    await scheduleStore.upsertAutomationJobIdempotent({
      user_id: occ.user_id,
      schedule_id: occ.schedule_id,
      scheduled_order_id: occ.id,
      job_type: 'expire_occurrence',
      idempotency_key: `expire:${occ.id}`,
      status: 'completed',
    });
    expiredCount += 1;
  }

  return expiredCount;
}

/**
 * Step E: Execute simulated order ONLY for explicitly confirmed occurrences (`status === 'confirmed'`).
 * Never retries terminal states (`SKIPPED`, `EXPIRED`, `SIMULATED_COMPLETED`, `UNAVAILABLE`).
 */
async function executeConfirmedOrders({
  occurrences,
  now,
  webPushOverride,
  forceExecutionError = false,
}) {
  let executedCount = 0;
  let failedCount = 0;
  const nowMs = now.getTime();
  const catalogue = await scheduleStore.listCatalogue();

  for (const occ of occurrences) {
    if (occ.status !== 'confirmed') continue;
    const stage = occ.lifecycle_stage || 'CONFIRMED';
    if (['SIMULATED_COMPLETED', 'SKIPPED', 'EXPIRED', 'UNAVAILABLE'].includes(stage)) {
      continue;
    }

    const attempts = Number(occ.execution_attempts || 0);
    if (stage === 'EXECUTION_FAILED' && attempts >= MAX_EXECUTION_ATTEMPTS) {
      continue;
    }

    // Exponential backoff check if previously failed
    if (stage === 'EXECUTION_FAILED' && occ.last_attempt_at) {
      const backoffMs = Math.pow(2, attempts) * 15 * 1000;
      if (nowMs - new Date(occ.last_attempt_at).getTime() < backoffMs) {
        continue;
      }
    }

    const processAtMs = occ.order_processing_at
      ? new Date(occ.order_processing_at).getTime()
      : new Date(occ.confirmation_deadline).getTime();

    // Execute when processing time is reached OR user already explicitly confirmed
    if (nowMs < processAtMs && !occ.confirmed_at) {
      continue;
    }

    const nextAttempt = attempts + 1;
    const { created, job } = await scheduleStore.upsertAutomationJobIdempotent({
      user_id: occ.user_id,
      schedule_id: occ.schedule_id,
      scheduled_order_id: occ.id,
      job_type: 'execute_simulated_order',
      idempotency_key: `execute:${occ.id}:attempt:${nextAttempt}`,
      status: 'running',
      attempts: nextAttempt,
      max_attempts: MAX_EXECUTION_ATTEMPTS,
    });
    if (!created && job?.status === 'completed') continue;

    await scheduleStore.updateOccurrenceIfStatus(occ.id, ['confirmed'], {
      lifecycle_stage: 'SIMULATED_PROCESSING',
      execution_attempts: nextAttempt,
      last_attempt_at: now.toISOString(),
    });

    try {
      if (forceExecutionError) {
        throw new Error('Simulated order execution failure. Scheduled for bounded retry.');
      }

      const food = occ.food_item_id
        ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
        : null;
      const pricing = food ? calculatePricing(food) : null;
      const totalAmount = pricing?.total_payable ?? Number(occ.total_amount || 0);

      await scheduleStore.updateOccurrenceIfStatus(occ.id, ['confirmed'], {
        lifecycle_stage: 'SIMULATED_COMPLETED',
        is_simulated: true,
        execution_error: null,
        total_amount: totalAmount,
      });

      await scheduleStore.upsertOrderHistory({
        user_id: occ.user_id,
        scheduled_order_id: occ.id,
        food_item_id: occ.food_item_id,
        food_name_snapshot: food?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal',
        restaurant_name_snapshot: food?.restaurant_name || occ.cart_snapshot?.restaurant_name || 'Partner Restaurant',
        total_amount: totalAmount,
        payment_method: occ.payment_method || 'upi',
        order_status: 'confirmed',
      });

      await sendPushToUser(
        occ.user_id,
        PUSH_EVENT_TYPES.ORDER_CONFIRMED,
        {
          occurrence_id: occ.id,
          meal_type: occ.schedule?.meal_type || 'lunch',
          food_name: food?.name || 'Scheduled Meal',
          restaurant_name: food?.restaurant_name || 'Partner Restaurant',
          total_payable: totalAmount,
        },
        { webPushOverride }
      );

      await scheduleStore.updateAutomationJob(job.id, {
        status: 'completed',
        payload: { is_simulated: true, total_amount: totalAmount },
      });
      executedCount += 1;
    } catch (err) {
      const backoffMs = Math.pow(2, nextAttempt) * 15 * 1000;
      await scheduleStore.updateOccurrenceIfStatus(occ.id, ['confirmed'], {
        lifecycle_stage: 'EXECUTION_FAILED',
        execution_error: err.message,
      });
      await scheduleStore.updateAutomationJob(job.id, {
        status: nextAttempt >= MAX_EXECUTION_ATTEMPTS ? 'failed' : 'retrying',
        last_error: err.message,
        next_retry_at:
          nextAttempt < MAX_EXECUTION_ATTEMPTS
            ? new Date(nowMs + backoffMs).toISOString()
            : null,
      });
      failedCount += 1;
    }
  }

  return { executedCount, failedCount };
}

/**
 * Runs one complete backend automation cycle idempotently.
 * Safe under concurrent invocation and server restarts.
 */
export async function runAutomationCycle({
  now = new Date(),
  userId = null,
  webPushOverride = null,
  geminiClientOverride = null,
  forceExecutionError = false,
} = {}) {
  if (cycleInFlight) {
    return { skipped: true, reason: 'cycle_in_flight' };
  }
  cycleInFlight = true;

  try {
    const generated = await generateDueOccurrences({
      now,
      userId,
      geminiClientOverride,
    });

    const allOccs = await scheduleStore.listAllPendingOrConfirmedOccurrences();
    const targetOccs = userId ? allOccs.filter((o) => o.user_id === userId) : allOccs;

    const prep = await prepareDueOccurrences({
      occurrences: targetOccs,
      now,
      webPushOverride,
      geminiClientOverride,
    });

    // Refresh occurrences after preparation
    const postPrepOccs = await scheduleStore.listAllPendingOrConfirmedOccurrences();
    const targetPostPrep = userId
      ? postPrepOccs.filter((o) => o.user_id === userId)
      : postPrepOccs;

    const expired = await expireMissedOccurrences({
      occurrences: targetPostPrep,
      now,
      webPushOverride,
    });

    const notify = await notifyDueConfirmations({
      occurrences: targetPostPrep,
      now,
      userId,
      webPushOverride,
    });

    const executed = await executeConfirmedOrders({
      occurrences: targetPostPrep,
      now,
      webPushOverride,
      forceExecutionError,
    });

    const summary = {
      skipped: false,
      ran_at: now.toISOString(),
      generated,
      prepared: prep.preparedCount,
      unavailable: prep.unavailableCount,
      notifications: notify,
      expired,
      executed: executed.executedCount,
      execution_failed: executed.failedCount,
    };
    lastCycleSummary = summary;
    return summary;
  } finally {
    cycleInFlight = false;
  }
}

export function getAutomationWorkerState() {
  return {
    running: Boolean(workerIntervalHandle),
    in_flight: cycleInFlight,
    last_cycle: lastCycleSummary,
  };
}

export function startAutomationWorker(intervalMs = 30000) {
  if (workerIntervalHandle) return workerIntervalHandle;
  runAutomationCycle().catch((err) => {
    console.error('Initial automation cycle error:', err.message);
  });
  workerIntervalHandle = setInterval(() => {
    runAutomationCycle().catch((err) => {
      console.error('Automation worker cycle error:', err.message);
    });
  }, intervalMs);
  if (typeof workerIntervalHandle.unref === 'function') {
    workerIntervalHandle.unref();
  }
  return workerIntervalHandle;
}

export function stopAutomationWorker() {
  if (workerIntervalHandle) {
    clearInterval(workerIntervalHandle);
    workerIntervalHandle = null;
  }
}
