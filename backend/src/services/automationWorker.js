import { scheduleStore } from '../db/scheduleStore.js';
import { getHolidayForDate } from '../config/holidays.js';
import { addDaysToDateStr, getLocalDatePartsInTimezone, getWeekdayFromDateStr } from '../utils/timezone.js';
import { formatDeadlineMeta, confirmOccurrence } from './confirmationService.js';
import { calculatePricing, filterEligibleCatalogue, recommendMealForUser } from './aiRecommendationService.js';
import { generateOccurrencesForSchedule } from './scheduleService.js';
import { dispatchNotification, processDueNotifications } from './notificationService.js';
import { PUSH_EVENT_TYPES, sendPushToUser } from './pushService.js';

let workerIntervalHandle = null;
let workerIntervalMs = 30000;
let cycleInFlight = false;
let lastCycleSummary = null;
let lastRunAt = null;
let nextRunAt = null;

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
    campus_batch: Boolean(pricing.campus_batch),
    student_rewards_savings: Number(pricing.student_rewards_savings || 0),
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
    if (!jobCreated && (job?.status === 'completed' || job?.status === 'running')) continue;

    try {
      const basePreferences = await scheduleStore.getFoodPreferences(occ.user_id);
      const schedule = occ.schedule;
      const campusBatch = Boolean(schedule?.campus_batch || occ.campus_batch);
      const preferences =
        schedule?.selection_mode === 'ai' &&
        schedule?.ai_budget &&
        Number(schedule.ai_budget) >= 50
          ? { ...basePreferences, daily_budget: Number(schedule.ai_budget) }
          : basePreferences;
      let food = occ.food_item_id
        ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
        : null;
      let aiExplanation = occ.ai_explanation || null;
      let aiReasoning = Array.isArray(occ.ai_reasoning) ? occ.ai_reasoning : [];
      let aiSource = occ.ai_source || null;

      if (!food && schedule?.selection_mode === 'ai') {
        const recentCtx = await scheduleStore.listRecentMealContext(occ.user_id, 6);
        const rec = await recommendMealForUser({
          catalogue: catalogue.food_items,
          preferences,
          mealType: schedule.meal_type || 'lunch',
          recentFoodIds: recentCtx.map((r) => r.food_item_id).filter(Boolean),
          recentRestaurantIds: recentCtx.map((r) => r.restaurant_id).filter(Boolean),
          campusBatch,
          geminiClientOverride,
        });
        aiExplanation = rec.explanation;
        aiReasoning = Array.isArray(rec.reasons) ? rec.reasons : [];
        aiSource = rec.source || null;
        if (rec.recommended && rec.food_item) {
          food = rec.food_item;
        }
      }

      if (!food || !food.availability_status || !food.restaurant_available) {
        const eligibleAlts = filterEligibleCatalogue({
          catalogue: catalogue.food_items,
          preferences,
          mealType: schedule?.meal_type || 'lunch',
          campusBatch,
        }).filter((f) => f.id !== occ.food_item_id);
        const alt = eligibleAlts[0] || null;
        const altPricing = alt ? calculatePricing(alt, { campusBatch }) : null;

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

      const pricing = calculatePricing(food, { campusBatch });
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
          ai_reasoning: aiReasoning,
          ai_source: aiSource,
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

async function emitScheduleHealthAlerts({ now, userId = null, webPushOverride = null }) {
  const activeSchedules = await scheduleStore.listAllActiveSchedules();
  const targetSchedules = userId
    ? activeSchedules.filter((s) => s.user_id === userId)
    : activeSchedules;
  const catalogue = await scheduleStore.listCatalogue();
  const foodById = new Map((catalogue.food_items || []).map((f) => [f.id, f]));
  const todayIst = getLocalDatePartsInTimezone(now, 'Asia/Kolkata').dateStr;

  let alertsSent = 0;

  for (const sched of targetSchedules) {
    // 1. Price drift & unavailable dish alerts (fixed mode)
    if (sched.selection_mode === 'fixed' && sched.fixed_food_item_id) {
      const food = foodById.get(sched.fixed_food_item_id);
      if (!food || !food.availability_status || !food.restaurant_available) {
        const res = await dispatchNotification({
          userId: sched.user_id,
          category: 'unavailable',
          severity: 'warning',
          title: 'Scheduled Dish Unavailable',
          message: `"${food?.name || sched.title}" for "${sched.title}" is currently unavailable. Edit the schedule to pick a replacement.`,
          actionUrl: `/create-schedule?edit=${sched.id}`,
          actionLabel: 'Manage Schedule',
          scheduleId: sched.id,
          dedupeKey: `unavailable:${sched.id}:${todayIst}`,
          now,
          webPushOverride,
        });
        if (res.dispatched) alertsSent += 1;
      } else {
        const livePrice = calculatePricing(food, { campusBatch: Boolean(sched.campus_batch) }).total_payable;
        const savedPrice =
          sched.saved_dish_price !== null && sched.saved_dish_price !== undefined
            ? Number(sched.saved_dish_price)
            : null;
        if (savedPrice !== null && Math.abs(livePrice - savedPrice) > 0.01) {
          const res = await dispatchNotification({
            userId: sched.user_id,
            category: 'price_alert',
            severity: 'warning',
            title: 'Price Drift Detected',
            message: `${food.name} on "${sched.title}" changed from ₹${savedPrice} to ₹${livePrice}. Past confirmed orders are unchanged.`,
            actionUrl: `/create-schedule?edit=${sched.id}`,
            actionLabel: 'Manage Schedule',
            scheduleId: sched.id,
            dedupeKey: `price_drift:${sched.id}:${savedPrice}:${livePrice}`,
            now,
            webPushOverride,
          });
          if (res.dispatched) alertsSent += 1;
        }
      }
    }

    // 2. Upcoming holiday pre-alert (next 14 IST days)
    const skippedSet = new Set(Array.isArray(sched.skipped_dates) ? sched.skipped_dates : []);
    for (let offset = 0; offset < 14; offset += 1) {
      const dateStr = addDaysToDateStr(todayIst, offset);
      if (sched.start_date && dateStr < sched.start_date) continue;
      if (sched.end_date && dateStr > sched.end_date) continue;
      if (skippedSet.has(dateStr)) continue;
      const wd = getWeekdayFromDateStr(dateStr);
      if (!Array.isArray(sched.weekdays) || !sched.weekdays.includes(wd)) continue;

      const holiday = getHolidayForDate(dateStr);
      if (!holiday) continue;

      const shortMonth = new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
      const res = await dispatchNotification({
        userId: sched.user_id,
        category: 'holiday',
        severity: 'info',
        title: `${holiday.name} · ${shortMonth}`,
        message: `${sched.title} scheduled · Skip?`,
        actionUrl: '/',
        actionLabel: 'Skip day',
        scheduleId: sched.id,
        dedupeKey: `holiday:${sched.id}:${dateStr}`,
        now,
        webPushOverride,
      });
      if (res.dispatched) alertsSent += 1;
    }
  }

  return alertsSent;
}

/**
 * Step C: At user's reminder lead window (30/60/90m before cutoff), send confirmation reminder.
 * Also sends deadline_approaching push when <= 15m remain before confirmation_deadline.
 */
async function notifyDueConfirmations({ occurrences, now, userId, webPushOverride }) {
  const notifResult = await processDueNotifications({ now, userId });
  const nowMs = now.getTime();
  let pushSentCount = 0;
  let reminderSentCount = 0;
  let inAppReminderCount = 0;

  const notifications = await scheduleStore.listNotifications({ userId });
  const notifByOcc = new Map(notifications.map((n) => [n.scheduled_order_id, n]));
  const catalogue = await scheduleStore.listCatalogue();
  const notifPrefsCache = new Map();

  async function getUserNotifPrefs(uid) {
    if (!notifPrefsCache.has(uid)) {
      notifPrefsCache.set(uid, await scheduleStore.getNotificationPreferences(uid));
    }
    return notifPrefsCache.get(uid);
  }

  for (const occ of occurrences) {
    if (occ.status !== 'pending_confirmation') continue;
    const notif = notifByOcc.get(occ.id);
    if (!notif) continue;

    const deadlineMs = new Date(occ.confirmation_deadline).getTime();
    if (nowMs > deadlineMs) continue;

    const userPrefs = await getUserNotifPrefs(occ.user_id);
    const leadMinutes = [30, 60, 90].includes(Number(userPrefs?.reminder_lead_minutes))
      ? Number(userPrefs.reminder_lead_minutes)
      : 30;
    const leadStartMs = deadlineMs - leadMinutes * 60 * 1000;
    const notifyMs = Math.min(new Date(notif.notify_at).getTime(), leadStartMs);

    const food = occ.food_item_id
      ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
      : null;
    const foodName = food?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal';
    const isAi = occ.schedule?.selection_mode === 'ai';

    // Phase 06 / Opt-in Auto-Confirm: inside confirmation window before cutoff
    if (nowMs >= leadStartMs && nowMs < deadlineMs) {
      const deadlineMeta = formatDeadlineMeta(occ.confirmation_deadline, occ.status, now);
      const minsLeft = Math.max(1, Math.round((deadlineMs - nowMs) / 60000));
      const confirmByLabel = deadlineMeta.confirm_by_ist || 'cutoff';

      if (occ.schedule?.auto_confirm === true) {
        try {
          const autoRes = await confirmOccurrence(occ.user_id, occ.id, {
            now,
            confirmedVia: 'auto',
          });
          if (autoRes?.status === 'unavailable') {
            await dispatchNotification({
              userId: occ.user_id,
              category: 'reminder',
              severity: 'warning',
              title: `${foodName} unavailable`,
              message: `Auto-confirm paused · Tap to swap`,
              actionUrl: `/confirmations?occurrenceId=${encodeURIComponent(occ.id)}`,
              actionLabel: 'Review & Swap',
              occurrenceId: occ.id,
              scheduleId: occ.schedule_id,
              dedupeKey: `autoconfirm_guard:${occ.id}`,
              critical: true,
              now,
              webPushOverride,
            });
          } else {
            await dispatchNotification({
              userId: occ.user_id,
              category: 'reminder',
              severity: 'info',
              title: 'Auto-confirmed',
              message: `${foodName} · ${confirmByLabel}`,
              actionUrl: `/confirmations?occurrenceId=${encodeURIComponent(occ.id)}`,
              actionLabel: 'View meal',
              occurrenceId: occ.id,
              scheduleId: occ.schedule_id,
              dedupeKey: `autoconfirm_done:${occ.id}`,
              critical: false,
              now,
              webPushOverride,
            });
          }
          continue;
        } catch (err) {
          const isBudgetOrPrice = /budget|price|exceeds/i.test(err?.message || '');
          await dispatchNotification({
            userId: occ.user_id,
            category: 'reminder',
            severity: 'warning',
            title: isBudgetOrPrice ? 'Price changed' : `Confirm by ${confirmByLabel}`,
            message: isBudgetOrPrice
              ? `${foodName} · Tap to review`
              : `${foodName} · ${minsLeft}m left`,
            actionUrl: `/confirmations?occurrenceId=${encodeURIComponent(occ.id)}`,
            actionLabel: 'Review & Confirm',
            occurrenceId: occ.id,
            scheduleId: occ.schedule_id,
            dedupeKey: `autoconfirm_err:${occ.id}`,
            critical: true,
            now,
            webPushOverride,
          });
          inAppReminderCount += 1;
          continue;
        }
      }

      const urgent = deadlineMs - nowMs <= 15 * 60 * 1000;
      const inAppRes = await dispatchNotification({
        userId: occ.user_id,
        category: 'reminder',
        severity: urgent ? 'warning' : 'info',
        title: `Confirm by ${confirmByLabel}`,
        message: `${foodName} · ${minsLeft}m left`,
        actionUrl: `/confirmations?occurrenceId=${encodeURIComponent(occ.id)}`,
        actionLabel: isAi ? 'Review & Swap' : 'Confirm',
        occurrenceId: occ.id,
        scheduleId: occ.schedule_id,
        dedupeKey: `reminder:${occ.id}:${leadMinutes}`,
        critical: urgent,
        now,
        webPushOverride,
      });
      if (inAppRes.dispatched) inAppReminderCount += 1;
    }

    if (nowMs < notifyMs) continue;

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
            food_name: foodName,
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
            food_name: foodName,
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
    in_app_expired: notifResult.expiredOccurrences,
    in_app_reminders: inAppReminderCount,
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

    await dispatchNotification({
      userId: occ.user_id,
      category: 'missed',
      severity: 'warning',
      title: 'Confirmation Window Missed',
      message: `${food?.name || occ.schedule_title_snapshot || 'Scheduled Meal'} (${occ.scheduled_date}) expired without confirmation. No order was placed.`,
      actionUrl: '/history',
      actionLabel: 'View History',
      occurrenceId: occ.id,
      scheduleId: occ.schedule_id,
      dedupeKey: `missed:${occ.id}`,
      critical: true,
      now,
      webPushOverride,
    });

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
      const campusBatch = Boolean(occ.campus_batch || occ.schedule?.campus_batch);
      const pricing = food ? calculatePricing(food, { campusBatch }) : null;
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
        campus_batch: campusBatch,
        student_rewards_savings: pricing?.student_rewards_savings || 0,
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
  trigger = 'worker',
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

    const alertsSent = await emitScheduleHealthAlerts({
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

    const totalExpired =
      expired + (Array.isArray(notify.in_app_expired) ? notify.in_app_expired.length : 0);

    const summary = {
      skipped: false,
      trigger,
      ran_at: now.toISOString(),
      generated,
      prepared: prep.preparedCount,
      unavailable: prep.unavailableCount,
      reminders_sent: notify.in_app_reminders || 0,
      alerts_sent: alertsSent,
      notifications: notify,
      expired: totalExpired,
      executed: executed.executedCount,
      execution_failed: executed.failedCount,
    };

    lastCycleSummary = summary;
    lastRunAt = now.toISOString();
    if (workerIntervalHandle) {
      nextRunAt = new Date(Date.now() + workerIntervalMs).toISOString();
    }

    const hadActivity =
      trigger === 'manual' ||
      generated > 0 ||
      prep.preparedCount > 0 ||
      totalExpired > 0 ||
      (notify.in_app_reminders || 0) > 0 ||
      alertsSent > 0 ||
      executed.executedCount > 0 ||
      executed.failedCount > 0;

    if (hadActivity) {
      await scheduleStore.addAutomationLog({
        user_id: userId,
        event_type: trigger === 'manual' ? 'manual_check' : 'automation_tick',
        status: executed.failedCount > 0 ? 'warning' : 'ok',
        summary: `Prepared ${prep.preparedCount}, generated ${generated}, reminders ${notify.in_app_reminders || 0}, alerts ${alertsSent}, expired ${totalExpired}`,
        details: {
          generated,
          prepared: prep.preparedCount,
          unavailable: prep.unavailableCount,
          reminders_sent: notify.in_app_reminders || 0,
          alerts_sent: alertsSent,
          expired: totalExpired,
          executed: executed.executedCount,
          execution_failed: executed.failedCount,
        },
        created_at: now.toISOString(),
      });
    }

    return summary;
  } finally {
    cycleInFlight = false;
  }
}

export const runAutomationTick = runAutomationCycle;

export function getAutomationWorkerState() {
  return {
    running: Boolean(workerIntervalHandle),
    interval_ms: workerIntervalMs,
    in_flight: cycleInFlight,
    last_run_at: lastRunAt,
    next_run_at: workerIntervalHandle ? nextRunAt : null,
    last_cycle: lastCycleSummary,
    last_summary: lastCycleSummary,
  };
}

export function startAutomationWorker(intervalMs = 30000) {
  if (workerIntervalHandle) return workerIntervalHandle;
  workerIntervalMs = intervalMs;
  nextRunAt = new Date(Date.now() + intervalMs).toISOString();
  runAutomationCycle({ trigger: 'startup' }).catch((err) => {
    console.error('Initial automation cycle error:', err.message);
  });
  workerIntervalHandle = setInterval(() => {
    nextRunAt = new Date(Date.now() + workerIntervalMs).toISOString();
    runAutomationCycle({ trigger: 'worker' }).catch((err) => {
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
    nextRunAt = null;
  }
}
