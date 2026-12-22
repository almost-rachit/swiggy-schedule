import { scheduleStore } from '../db/scheduleStore.js';
import {
  calculatePricing,
  filterEligibleCatalogue,
  recommendMealForUser,
} from './aiRecommendationService.js';
import { processDueNotifications } from './notificationService.js';
import { ValidationError } from './scheduleService.js';
import { swiggyMcpService } from './swiggyMcpService.js';
import {
  computeScheduleTimeline,
  getTodayIstDateStr,
  isValidDateString,
  isValidTimeString,
} from '../utils/timezone.js';

export function formatDeadlineMeta(deadlineIso, status, now = new Date()) {
  if (!deadlineIso) {
    return {
      confirm_by_ist: null,
      minutes_until_deadline: null,
      deadline_urgency: 'normal',
    };
  }
  const deadlineDate = new Date(deadlineIso);
  if (!Number.isFinite(deadlineDate.getTime())) {
    return {
      confirm_by_ist: null,
      minutes_until_deadline: null,
      deadline_urgency: 'normal',
    };
  }
  const confirmByIst = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(deadlineDate)
    .toUpperCase();

  const isResolved = ['confirmed', 'skipped', 'expired'].includes(status);
  const minutesUntil = Math.round((deadlineDate.getTime() - now.getTime()) / 60000);
  let urgency = 'normal';
  if (!isResolved && minutesUntil >= 0) {
    if (minutesUntil <= 15) urgency = 'urgent';
    else if (minutesUntil <= 60) urgency = 'soon';
  }
  return {
    confirm_by_ist: confirmByIst,
    minutes_until_deadline: isResolved ? null : minutesUntil,
    deadline_urgency: urgency,
  };
}

// Pluggable lock adapter: defaults to an in-process Set for single-instance runs,
// while every terminal mutation also relies on DB-level updateOccurrenceIfStatus
// for cross-replica safety. Swap via setLockAdapter() when using Redis/distributed locks.
const inFlightLocks = new Set();
let lockAdapter = {
  acquire: (key) => {
    if (inFlightLocks.has(key)) return false;
    inFlightLocks.add(key);
    return true;
  },
  release: (key) => {
    inFlightLocks.delete(key);
  },
};

export function setLockAdapter(customAdapter) {
  if (
    customAdapter &&
    typeof customAdapter.acquire === 'function' &&
    typeof customAdapter.release === 'function'
  ) {
    lockAdapter = customAdapter;
  }
}

async function expireIfPastDeadline(occ, userId, now) {
  const deadlineMs = new Date(occ.confirmation_deadline).getTime();
  if (now.getTime() <= deadlineMs) return false;

  const expired = await scheduleStore.updateOccurrenceIfStatus(
    occ.id,
    ['pending_confirmation', 'unavailable'],
    { status: 'expired', lifecycle_stage: 'EXPIRED' }
  );
  if (!expired) return false;

  const food = occ.food_item_id
    ? await scheduleStore.getFoodItemById(occ.food_item_id)
    : null;
  await scheduleStore.upsertOrderHistory({
    user_id: userId,
    scheduled_order_id: occ.id,
    food_item_id: occ.food_item_id,
    food_name_snapshot: food?.name || 'Scheduled Meal',
    restaurant_name_snapshot: food?.restaurant_name || 'Partner Restaurant',
    total_amount: 0,
    order_status: 'expired',
  });
  return true;
}

export async function listConfirmationsForUser(userId, { now = new Date() } = {}) {
  try {
    await processDueNotifications({ now, userId });
  } catch (err) {
    console.warn('[listConfirmationsForUser] notification sweep skipped:', err?.message || err);
  }

  const [occurrences, schedules, catalogue, notifications] = await Promise.all([
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId),
    scheduleStore.listCatalogue(),
    scheduleStore.listNotifications({ userId }).catch(() => []),
  ]);

  return occurrences
    .filter((occ) => {
      if (!occ.schedule_id) return true;
      const schedule = schedules.find((s) => s.id === occ.schedule_id) || null;
      const isResolved = ['confirmed', 'skipped', 'expired'].includes(occ.status);
      if (schedule && !schedule.active && !isResolved) return false;
      return true;
    })
    .map((occ) => {
    const schedule = occ.schedule_id
      ? schedules.find((s) => s.id === occ.schedule_id) || null
      : null;
    const food = occ.food_item_id
      ? catalogue.food_items.find((f) => f.id === occ.food_item_id) || null
      : null;
    const altFood = occ.alternative_food_item_id
      ? catalogue.food_items.find((f) => f.id === occ.alternative_food_item_id) || null
      : null;
    const notif = notifications.find((n) => n.scheduled_order_id === occ.id) || null;
    const campusBatch = Boolean(schedule?.campus_batch || occ.campus_batch);

    const livePricing = food ? calculatePricing(food, { campusBatch }) : null;
    const isResolved = ['confirmed', 'skipped', 'expired'].includes(occ.status);
    const recordedTotal = Number(occ.total_amount || 0);

    // Preserve historical confirmed totals when catalogue price drifts; show live price for pending meals
    const pricing =
      isResolved && occ.status === 'confirmed' && recordedTotal > 0
        ? livePricing && Math.abs(livePricing.total_payable - recordedTotal) <= 0.01
          ? livePricing
          : {
              item_price: Math.max(0, recordedTotal - (livePricing?.fees_total ?? 20)),
              delivery_fee: livePricing?.delivery_fee ?? (campusBatch ? 0 : 15),
              platform_fee: livePricing?.platform_fee ?? 5,
              fees_total: livePricing?.fees_total ?? (campusBatch ? 5 : 20),
              ...(campusBatch
                ? {
                    campus_batch: true,
                    original_delivery_fee: Number(food?.delivery_fee ?? 15),
                    student_rewards_savings: Number(food?.delivery_fee ?? 15),
                  }
                : {}),
              total_payable: recordedTotal,
            }
        : livePricing;

    const priceChanged =
      !isResolved &&
      Boolean(livePricing) &&
      recordedTotal > 0 &&
      Math.abs(livePricing.total_payable - recordedTotal) > 0.01;

    const altPricing = altFood ? calculatePricing(altFood, { campusBatch }) : null;
    const deadlineMeta = formatDeadlineMeta(occ.confirmation_deadline, occ.status, now);

    return {
      ...occ,
      ...deadlineMeta,
      auto_confirm: Boolean(schedule?.auto_confirm),
      confirmed_via: occ.confirmed_via || 'manual',
      schedule_title: schedule?.title || occ.schedule_title_snapshot || 'Scheduled Meal',
      selection_mode: schedule?.selection_mode || 'fixed',
      campus_batch: campusBatch,
      student_rewards_savings:
        pricing?.student_rewards_savings ??
        (campusBatch && food ? Number(food.delivery_fee ?? 15) : 0),
      mcp_cart_id: occ.cart_snapshot?.cart_id || null,
      meal_type: occ.custom_meal_type || occ.meal_type_snapshot || schedule?.meal_type || 'lunch',
      preferred_time: occ.custom_time || occ.preferred_time_snapshot || schedule?.preferred_time || '13:00',
      is_rescheduled: Boolean(occ.rescheduled_from_date || occ.is_rescheduled),
      rescheduled_from_date: occ.rescheduled_from_date || null,
      rescheduled_from_time: occ.rescheduled_from_time || null,
      timezone: schedule?.timezone || occ.timezone_snapshot || 'Asia/Kolkata',
      payment_method: occ.payment_method || schedule?.payment_method || 'upi',
      ai_budget:
        schedule?.ai_budget !== null && schedule?.ai_budget !== undefined
          ? Number(schedule.ai_budget)
          : null,
      ai_reasoning: Array.isArray(occ.ai_reasoning) ? occ.ai_reasoning : [],
      ai_source: occ.ai_source || null,
      food_item: food,
      pricing,
      price_changed: priceChanged,
      previous_total_amount: recordedTotal,
      alternative_food_item: altFood,
      alternative_pricing: altPricing,
      notification: notif,
    };
  });
}

export async function confirmOccurrence(
  userId,
  occurrenceId,
  { now = new Date(), forceExecutionError = false, confirmedVia = 'manual' } = {}
) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Confirmation already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }

    if (occ.status === 'confirmed') {
      throw new ValidationError('Occurrence is already confirmed (duplicate prevented)', 409);
    }
    if (occ.status !== 'pending_confirmation') {
      throw new ValidationError(`Cannot confirm occurrence in '${occ.status}' status`, 400);
    }

    const expired = await expireIfPastDeadline(occ, userId, now);
    if (expired) {
      throw new ValidationError('Confirmation window has expired. No order placed.', 400);
    }

    if (!occ.food_item_id) {
      throw new ValidationError('No meal assigned to this occurrence', 400);
    }

    const [catalogue, basePreferences, schedule] = await Promise.all([
      scheduleStore.listCatalogue(),
      scheduleStore.getFoodPreferences(userId),
      scheduleStore.getScheduleById(occ.schedule_id, userId),
    ]);

    const preferences =
      schedule?.selection_mode === 'ai' &&
      schedule?.ai_budget &&
      Number(schedule.ai_budget) >= 50
        ? { ...basePreferences, daily_budget: Number(schedule.ai_budget) }
        : basePreferences;

    const campusBatch = Boolean(schedule?.campus_batch || occ.campus_batch);
    const mcpCheck = await swiggyMcpService.verifyItemAvailabilityAndPrice({
      userId,
      itemId: occ.food_item_id,
      restaurantId: schedule?.restaurant_id || null,
      campusBatch,
    });
    const food = mcpCheck.item || catalogue.food_items.find((f) => f.id === occ.food_item_id) || null;

    // Recheck live restaurant and food item availability
    if (!food || !mcpCheck.available || !food.availability_status || !food.restaurant_available) {
      const eligibleAlts = filterEligibleCatalogue({
        catalogue: catalogue.food_items,
        preferences,
        mealType: schedule?.meal_type || 'lunch',
        campusBatch,
      }).filter((f) => f.id !== occ.food_item_id);

      const alt = eligibleAlts[0] || null;
      const altPricing = alt ? calculatePricing(alt, { campusBatch }) : null;

      const updated = await scheduleStore.updateOccurrence(occ.id, {
        status: 'unavailable',
        lifecycle_stage: 'UNAVAILABLE',
        alternative_food_item_id: alt ? alt.id : null,
        ai_explanation: alt
          ? `${food?.name || 'Selected item'} is unavailable. Suggested alternative: ${alt.name} from ${alt.restaurant_name} (₹${altPricing.total_payable} incl. fees). Explicit approval required.`
          : `${food?.name || 'Selected item'} is unavailable and no alternative fits your ₹${preferences.daily_budget} budget and dietary rules.`,
      });

      return {
        status: 'unavailable',
        occurrence: updated,
        alternative_food_item: alt,
        alternative_pricing: altPricing,
        message: 'Selected meal is unavailable. Please approve an alternative or skip.',
      };
    }

    // Revalidate pricing and budget before confirmation
    const pricing = mcpCheck.pricing || calculatePricing(food, { campusBatch });
    if (pricing.total_payable > Number(preferences.daily_budget || 0)) {
      throw new ValidationError(
        `Current total ₹${pricing.total_payable} exceeds your daily budget of ₹${preferences.daily_budget}`,
        400
      );
    }

    // Simulate execution failure & safe retry support
    if (forceExecutionError) {
      const errMsg = 'Simulated order execution failure. Safe to retry.';
      await scheduleStore.updateOccurrence(occ.id, { execution_error: errMsg });
      throw new ValidationError(errMsg, 500);
    }

    const addressRes = await swiggyMcpService.getSavedAddresses(userId);
    const paymentMethod = occ.payment_method || schedule?.payment_method || 'upi';
    const cartRes = await swiggyMcpService.createSwiggyCart({
      userId,
      item: food,
      pricing,
      addressLabel: addressRes.default_address?.label,
      batchSlot: schedule?.preferred_time || occ.preferred_time_snapshot || '13:00',
      studentRewardsApplied: campusBatch,
      paymentMethod,
    });

    // Atomic conditional update prevents cross-process double confirmation or expiry race
    const confirmed = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['pending_confirmation'],
      {
        status: 'confirmed',
        lifecycle_stage: 'SIMULATED_COMPLETED',
        confirmed_at: now.toISOString(),
        execution_error: null,
        total_amount: pricing.total_payable,
        campus_batch: campusBatch,
        confirmed_via: confirmedVia,
        cart_snapshot: cartRes.cart,
        is_simulated: true,
      }
    );
    if (!confirmed) {
      throw new ValidationError(
        'Occurrence was already confirmed, skipped, or expired by another process',
        409
      );
    }

    const history = await scheduleStore.upsertOrderHistory({
      user_id: userId,
      scheduled_order_id: occ.id,
      food_item_id: food.id,
      food_name_snapshot: food.name,
      restaurant_name_snapshot: food.restaurant_name,
      total_amount: pricing.total_payable,
      payment_method: confirmed.payment_method || occ.payment_method || 'upi',
      order_status: 'confirmed',
      campus_batch: campusBatch,
      student_rewards_savings: pricing.student_rewards_savings || 0,
      mcp_cart_id: cartRes.cart?.cart_id || null,
    });

    return {
      status: 'confirmed',
      occurrence: confirmed,
      history,
      pricing,
      mcp_cart: cartRes.cart,
      is_simulated: true,
      message: `Simulated order confirmed for ${food.name} (₹${pricing.total_payable}).`,
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

export async function skipOccurrence(userId, occurrenceId, { now = new Date() } = {}) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }
    if (occ.status === 'confirmed') {
      throw new ValidationError('Cannot skip an already confirmed order', 409);
    }
    if (occ.status === 'skipped') {
      throw new ValidationError('Occurrence is already skipped (duplicate prevented)', 409);
    }
    if (occ.status === 'expired') {
      throw new ValidationError('Confirmation window has expired. Cannot skip.', 400);
    }

    const expired = await expireIfPastDeadline(occ, userId, now);
    if (expired) {
      throw new ValidationError('Confirmation window has expired. Cannot skip.', 400);
    }

    const skipped = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['pending_confirmation', 'unavailable'],
      {
        status: 'skipped',
        lifecycle_stage: 'SKIPPED',
        execution_error: null,
      }
    );
    if (!skipped) {
      throw new ValidationError(
        'Occurrence state changed concurrently before skip',
        409
      );
    }
    const food = occ.food_item_id
      ? await scheduleStore.getFoodItemById(occ.food_item_id)
      : null;

    const history = await scheduleStore.upsertOrderHistory({
      user_id: userId,
      scheduled_order_id: occ.id,
      food_item_id: occ.food_item_id,
      food_name_snapshot: food?.name || 'Scheduled Meal',
      restaurant_name_snapshot: food?.restaurant_name || 'Partner Restaurant',
      total_amount: 0,
      payment_method: occ.payment_method || 'upi',
      order_status: 'skipped',
    });

    return {
      status: 'skipped',
      occurrence: skipped,
      history,
      message: 'Occurrence skipped. No order placed.',
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

export async function approveAlternative(
  userId,
  occurrenceId,
  { now = new Date() } = {}
) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }
    if (occ.status !== 'unavailable') {
      throw new ValidationError('Occurrence is not awaiting alternative approval', 400);
    }
    if (!occ.alternative_food_item_id) {
      throw new ValidationError('No alternative meal available to approve', 400);
    }

    const expired = await expireIfPastDeadline(occ, userId, now);
    if (expired) {
      throw new ValidationError('Confirmation window has expired. No order placed.', 400);
    }

    const [catalogue, preferences, schedule] = await Promise.all([
      scheduleStore.listCatalogue(),
      scheduleStore.getFoodPreferences(userId),
      occ.schedule_id ? scheduleStore.getScheduleById(occ.schedule_id, userId) : Promise.resolve(null),
    ]);

    const campusBatch = Boolean(schedule?.campus_batch || occ.campus_batch);
    const mcpCheck = await swiggyMcpService.verifyItemAvailabilityAndPrice({
      userId,
      itemId: occ.alternative_food_item_id,
      campusBatch,
    });
    const altFood =
      mcpCheck.item ||
      catalogue.food_items.find((f) => f.id === occ.alternative_food_item_id);
    if (!altFood || !mcpCheck.available || !altFood.availability_status || !altFood.restaurant_available) {
      throw new ValidationError('Alternative meal is also unavailable', 400);
    }

    const pricing = mcpCheck.pricing || calculatePricing(altFood, { campusBatch });
    if (pricing.total_payable > Number(preferences.daily_budget || 0)) {
      throw new ValidationError(
        `Alternative total ₹${pricing.total_payable} exceeds your daily budget of ₹${preferences.daily_budget}`,
        400
      );
    }

    const addressRes = await swiggyMcpService.getSavedAddresses(userId);
    const cartRes = await swiggyMcpService.createSwiggyCart({
      userId,
      item: altFood,
      pricing,
      addressLabel: addressRes.default_address?.label,
      batchSlot: schedule?.preferred_time || occ.preferred_time_snapshot || '13:00',
      studentRewardsApplied: campusBatch,
      paymentMethod: occ.payment_method || schedule?.payment_method || 'upi',
    });

    const confirmed = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['unavailable'],
      {
        food_item_id: altFood.id,
        alternative_food_item_id: null,
        status: 'confirmed',
        lifecycle_stage: 'SIMULATED_COMPLETED',
        confirmed_at: now.toISOString(),
        execution_error: null,
        total_amount: pricing.total_payable,
        campus_batch: campusBatch,
        confirmed_via: 'manual',
        cart_snapshot: cartRes.cart,
        is_simulated: true,
      }
    );
    if (!confirmed) {
      throw new ValidationError(
        'Occurrence state changed concurrently before alternative approval',
        409
      );
    }

    const history = await scheduleStore.upsertOrderHistory({
      user_id: userId,
      scheduled_order_id: occ.id,
      food_item_id: altFood.id,
      food_name_snapshot: altFood.name,
      restaurant_name_snapshot: altFood.restaurant_name,
      total_amount: pricing.total_payable,
      payment_method: confirmed.payment_method || occ.payment_method || 'upi',
      order_status: 'confirmed',
      campus_batch: campusBatch,
      student_rewards_savings: pricing.student_rewards_savings || 0,
      mcp_cart_id: cartRes.cart?.cart_id || null,
    });

    return {
      status: 'confirmed',
      occurrence: confirmed,
      history,
      pricing,
      mcp_cart: cartRes.cart,
      is_simulated: true,
      message: `Approved ${altFood.name} (₹${pricing.total_payable}) and placed simulated order.`,
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

export async function unskipOccurrence(userId, occurrenceId, { now = new Date() } = {}) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }
    if (occ.status === 'confirmed') {
      throw new ValidationError('Cannot unskip an already confirmed order', 409);
    }
    if (occ.status !== 'skipped') {
      throw new ValidationError(
        `Cannot unskip occurrence in '${occ.status}' status`,
        400
      );
    }

    const deadlineMs = new Date(occ.confirmation_deadline).getTime();
    if (now.getTime() > deadlineMs) {
      throw new ValidationError(
        'Confirmation deadline has already passed. Cannot unskip.',
        400
      );
    }

    if (occ.schedule_id) {
      const parentSchedule = await scheduleStore.getScheduleById(occ.schedule_id, userId);
      if (!parentSchedule || !parentSchedule.active) {
        throw new ValidationError(
          'Cannot unskip occurrence while its schedule is paused or deleted',
          409
        );
      }
    }

    const restored = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['skipped'],
      {
        status: 'pending_confirmation',
        lifecycle_stage: occ.food_item_id ? 'RECOMMENDATION_READY' : 'OCCURRENCE_GENERATED',
        execution_error: null,
      }
    );
    if (!restored) {
      throw new ValidationError('Occurrence state changed concurrently before unskip', 409);
    }

    await scheduleStore.deleteOrderHistoryByOccurrenceId(occ.id, userId);

    return {
      status: 'pending_confirmation',
      occurrence: restored,
      message: 'Occurrence restored to upcoming confirmations.',
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

export async function cancelOccurrence(userId, occurrenceId) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }
    if (occ.status === 'cancelled') {
      throw new ValidationError('Order is already cancelled', 409);
    }

    const updated = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['confirmed', 'pending_confirmation', 'unavailable', 'skipped'],
      {
        status: 'cancelled',
        lifecycle_stage: 'SKIPPED',
        execution_error: null,
      }
    );
    if (!updated) {
      throw new ValidationError('Occurrence state changed concurrently before cancel', 409);
    }

    const food = occ.food_item_id
      ? await scheduleStore.getFoodItemById(occ.food_item_id)
      : null;

    const history = await scheduleStore.upsertOrderHistory({
      user_id: userId,
      scheduled_order_id: occ.id,
      food_item_id: occ.food_item_id,
      food_name_snapshot: food?.name || 'Scheduled Meal',
      restaurant_name_snapshot: food?.restaurant_name || 'Partner Restaurant',
      total_amount: 0,
      order_status: 'cancelled',
      payment_method: occ.payment_method || 'upi',
      is_simulated: true,
      campus_batch: false,
      student_rewards_savings: 0,
    });

    return {
      status: 'cancelled',
      occurrence: updated,
      history,
      message: 'Order cancelled and budget restored.',
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

/**
 * Picks the next best non-duplicate AI dish for an upcoming unconfirmed AI occurrence.
 * Strictly blocks confirmed, expired, skipped, paused, or non-AI occurrences.
 */
export async function regenerateAiOccurrence(
  userId,
  occurrenceId,
  { now = new Date(), geminiClientOverride, extraExcludeFoodIds = [], preferredFoodItemId = null } = {}
) {
  if (!lockAdapter.acquire(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }

  try {
    const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
    if (!occ) {
      throw new ValidationError('Scheduled occurrence not found', 404);
    }

    if (occ.status === 'confirmed') {
      throw new ValidationError('Cannot swap an already confirmed order', 409);
    }
    if (occ.status === 'skipped') {
      throw new ValidationError('Cannot swap a skipped occurrence. Unskip it first.', 409);
    }
    if (occ.status === 'expired') {
      throw new ValidationError('Confirmation deadline has expired. Cannot swap meal.', 400);
    }
    if (occ.status !== 'pending_confirmation') {
      throw new ValidationError(`Cannot swap occurrence in '${occ.status}' status`, 400);
    }

    const expired = await expireIfPastDeadline(occ, userId, now);
    if (expired) {
      throw new ValidationError('Confirmation deadline has expired. Cannot swap meal.', 400);
    }

    const schedule = occ.schedule_id
      ? await scheduleStore.getScheduleById(occ.schedule_id, userId)
      : null;

    if (!schedule || !schedule.active) {
      throw new ValidationError('Cannot swap meal while schedule is paused or deleted', 409);
    }
    if (schedule.selection_mode !== 'ai') {
      throw new ValidationError('Swap meal is only available for AI Food Mode schedules', 400);
    }

    const [catalogue, basePreferences, recentCtx] = await Promise.all([
      swiggyMcpService.searchRestaurantsAndMenu({ userId }),
      scheduleStore.getFoodPreferences(userId),
      scheduleStore.listRecentMealContext(userId, 6),
    ]);

    const campusBatch = Boolean(schedule.campus_batch || occ.campus_batch);
    const effectivePreferences =
      schedule.ai_budget && Number(schedule.ai_budget) >= 50
        ? { ...basePreferences, daily_budget: Number(schedule.ai_budget) }
        : basePreferences;

    const excludeIds = Array.from(
      new Set([occ.food_item_id, ...extraExcludeFoodIds].filter(Boolean))
    );

    let rec;
    if (preferredFoodItemId) {
      const chosen = catalogue.food_items.find((f) => f.id === preferredFoodItemId);
      if (!chosen || !chosen.availability_status || !chosen.restaurant_available) {
        throw new ValidationError('Selected dish is currently unavailable', 400);
      }
      const pricing = calculatePricing(chosen, { campusBatch });
      if (pricing.total_payable > Number(effectivePreferences.daily_budget || 0)) {
        throw new ValidationError(
          `${chosen.name} (₹${pricing.total_payable}) is above your ₹${effectivePreferences.daily_budget} cap.`,
          400
        );
      }
      rec = {
        recommended: true,
        food_item: chosen,
        pricing,
        explanation: `Swapped to ${chosen.name} from ${chosen.restaurant_name} based on your pick.`,
        reasons: [
          'Hand-picked by you from the menu',
          `Fits your ₹${effectivePreferences.daily_budget} budget cap`,
        ],
        source: 'user_swap',
      };
    } else {
      rec = await recommendMealForUser({
        catalogue: catalogue.food_items,
        preferences: effectivePreferences,
        mealType: schedule.meal_type || 'lunch',
        recentFoodIds: recentCtx.map((r) => r.food_item_id).filter(Boolean),
        recentRestaurantIds: recentCtx.map((r) => r.restaurant_id).filter(Boolean),
        excludeFoodIds: excludeIds,
        campusBatch,
        geminiClientOverride,
      });
    }

    if (!rec.recommended || !rec.food_item) {
      throw new ValidationError(
        `No other eligible ${schedule.meal_type || 'lunch'} dish matches your dietary filters within ₹${effectivePreferences.daily_budget}. Try raising your budget or relaxing filters.`,
        409
      );
    }

    const updated = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['pending_confirmation'],
      {
        food_item_id: rec.food_item.id,
        total_amount: rec.pricing.total_payable,
        ai_explanation: rec.explanation,
        ai_reasoning: Array.isArray(rec.reasons) ? rec.reasons : [],
        ai_source: rec.source || null,
        cart_snapshot: null,
        lifecycle_stage: 'RECOMMENDATION_READY',
      }
    );

    if (!updated) {
      throw new ValidationError('Occurrence state changed concurrently before swap', 409);
    }

    return {
      occurrence: updated,
      recommendation: rec,
      message: `Swapped to ${rec.food_item.name} from ${rec.food_item.restaurant_name} (₹${rec.pricing.total_payable}).`,
    };
  } finally {
    lockAdapter.release(occurrenceId);
  }
}

/**
 * One-tap bulk confirmation for all (or a selected subset of) pending occurrences
 * belonging to the authenticated user. Gracefully skips unavailable, already-confirmed,
 * or cross-user IDs without aborting valid meals in the batch.
 */
export async function confirmAllOccurrences(
  userId,
  { occurrenceIds = null, now = new Date() } = {}
) {
  const [occurrences, schedules] = await Promise.all([
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId),
  ]);
  const activeScheduleMap = new Map(schedules.map((s) => [s.id, Boolean(s.active)]));

  const requestedSet =
    Array.isArray(occurrenceIds) && occurrenceIds.length > 0
      ? new Set(occurrenceIds)
      : null;

  const skipped = [];
  const candidates = [];

  if (requestedSet) {
    const ownedById = new Map(occurrences.map((o) => [o.id, o]));
    for (const id of requestedSet) {
      const occ = ownedById.get(id);
      if (!occ) {
        skipped.push({ id, reason: 'Not found or not accessible' });
        continue;
      }
      if (occ.status !== 'pending_confirmation') {
        skipped.push({ id, reason: `Already in '${occ.status}' status` });
        continue;
      }
      candidates.push(occ);
    }
  } else {
    for (const occ of occurrences) {
      if (occ.status !== 'pending_confirmation') continue;
      if (occ.schedule_id && activeScheduleMap.get(occ.schedule_id) === false) continue;
      const deadlineMs = new Date(occ.confirmation_deadline).getTime();
      if (Number.isFinite(deadlineMs) && now.getTime() > deadlineMs) continue;
      candidates.push(occ);
    }
  }

  const confirmedIds = [];
  for (const occ of candidates) {
    try {
      const res = await confirmOccurrence(userId, occ.id, {
        now,
        confirmedVia: 'bulk',
      });
      if (res?.status === 'unavailable') {
        skipped.push({ id: occ.id, reason: 'Currently unavailable' });
      } else {
        confirmedIds.push(occ.id);
      }
    } catch (err) {
      skipped.push({ id: occ.id, reason: err?.message || 'Could not confirm' });
    }
  }

  const confirmations = await listConfirmationsForUser(userId, { now });
  return {
    confirmedCount: confirmedIds.length,
    confirmedIds,
    skipped,
    confirmations,
  };
}

function parseTimeToMinutes(timeStr) {
  const clean = String(timeStr || '13:00').slice(0, 5);
  const [h, m] = clean.split(':').map(Number);
  return (Number.isFinite(h) ? h : 13) * 60 + (Number.isFinite(m) ? m : 0);
}

function formatMinutesToHHMM(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function findSuggestedFreeTime(targetMins, occupiedMinutes, mealType) {
  const bounds =
    mealType === 'dinner'
      ? { min: 18 * 60, max: 23 * 60 }
      : { min: 11 * 60, max: 16 * 60 };

  const candidates = [];
  for (let delta = 30; delta <= 240; delta += 30) {
    const after = targetMins + delta;
    if (after >= bounds.min && after <= bounds.max) candidates.push(after);
    const before = targetMins - delta;
    if (before >= bounds.min && before <= bounds.max) candidates.push(before);
  }
  for (let m = bounds.min; m <= bounds.max; m += 30) {
    if (!candidates.includes(m)) candidates.push(m);
  }

  for (const cand of candidates) {
    if (occupiedMinutes.every((occM) => Math.abs(occM - cand) >= 60)) {
      return formatMinutesToHHMM(cand);
    }
  }
  return formatMinutesToHHMM(Math.min(bounds.max, targetMins + 60));
}

/**
 * Reschedules a single upcoming occurrence to a new IST date, time, and optional meal slot
 * without altering the parent recurring schedule rule.
 */
export async function rescheduleOccurrence(
  userId,
  occurrenceId,
  { date, time, mealType, now = new Date() } = {}
) {
  const occ = await scheduleStore.getOccurrenceById(occurrenceId, userId);
  if (!occ) {
    throw new ValidationError('Scheduled meal not found', 404);
  }

  if (['expired', 'missed'].includes(occ.status)) {
    throw new ValidationError('Past or missed meals cannot be rescheduled.', 400);
  }

  const todayIst = getTodayIstDateStr(now);
  if (occ.scheduled_date && occ.scheduled_date < todayIst) {
    throw new ValidationError('Past meals cannot be rescheduled.', 400);
  }

  const cleanDate = String(date || occ.scheduled_date || '').trim();
  if (!isValidDateString(cleanDate)) {
    throw new ValidationError('date must be a valid YYYY-MM-DD IST date.', 400);
  }
  if (cleanDate < todayIst) {
    throw new ValidationError('Cannot reschedule a meal into the past.', 400);
  }

  const cleanTime = String(time || occ.custom_time || occ.preferred_time_snapshot || '13:00')
    .trim()
    .slice(0, 5);
  if (!isValidTimeString(cleanTime)) {
    throw new ValidationError('time must be a valid 24-hour HH:MM value.', 400);
  }

  const schedule = occ.schedule_id
    ? await scheduleStore.getScheduleById(occ.schedule_id, userId)
    : null;
  const targetMealType = mealType
    ? String(mealType).toLowerCase()
    : occ.custom_meal_type || occ.meal_type_snapshot || schedule?.meal_type || 'lunch';
  if (!['lunch', 'dinner'].includes(targetMealType)) {
    throw new ValidationError("meal_type must be 'lunch' or 'dinner'.", 400);
  }

  // Check 60-minute spacing against user's other active occurrences on target date
  const [allOccs, allSchedules] = await Promise.all([
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId),
  ]);
  const schedById = new Map(allSchedules.map((s) => [s.id, s]));
  const targetMins = parseTimeToMinutes(cleanTime);
  const occupiedOnTargetDate = [];
  let collidingOcc = null;

  for (const other of allOccs) {
    if (other.id === occ.id) continue;
    if (other.scheduled_date !== cleanDate) continue;
    if (!['pending_confirmation', 'confirmed', 'unavailable'].includes(other.status)) continue;
    const otherSched = other.schedule_id ? schedById.get(other.schedule_id) : null;
    if (otherSched && !otherSched.active && other.status !== 'confirmed') continue;
    const otherTime =
      other.custom_time || other.preferred_time_snapshot || otherSched?.preferred_time || '13:00';
    const otherMins = parseTimeToMinutes(otherTime);
    occupiedOnTargetDate.push(otherMins);
    if (!collidingOcc && Math.abs(targetMins - otherMins) < 60) {
      collidingOcc = {
        id: other.id,
        title: otherSched?.title || other.schedule_title_snapshot || 'Another meal',
        time: String(otherTime).slice(0, 5),
      };
    }
  }

  if (collidingOcc) {
    const suggestedFreeTime = findSuggestedFreeTime(
      targetMins,
      occupiedOnTargetDate,
      targetMealType
    );
    throw new ValidationError(
      `Overlaps with ${collidingOcc.title} at ${collidingOcc.time}. Keep meals at least 60 minutes apart.`,
      409,
      'SCHEDULE_CONFLICT',
      {
        conflictWith: collidingOcc.title,
        conflictTime: collidingOcc.time,
        suggestedFreeTime,
      }
    );
  }

  const timezone = schedule?.timezone || occ.timezone_snapshot || 'Asia/Kolkata';
  const timeline = computeScheduleTimeline(cleanDate, `${cleanTime}:00`, timezone);
  if (new Date(timeline.confirmation_deadline).getTime() <= now.getTime()) {
    throw new ValidationError(
      'Selected time is too soon (confirmation window already passed). Pick a later slot.',
      400
    );
  }

  const updated = await scheduleStore.updateOccurrence(occ.id, {
    scheduled_date: cleanDate,
    custom_time: `${cleanTime}:00`,
    preferred_time_snapshot: `${cleanTime}:00`,
    custom_meal_type: targetMealType,
    meal_type_snapshot: targetMealType,
    confirmation_deadline: timeline.confirmation_deadline,
    notification_time: timeline.notification_time,
    order_processing_at: timeline.order_processing_at,
    rescheduled_from_date: occ.rescheduled_from_date || occ.scheduled_date,
    rescheduled_from_time:
      occ.rescheduled_from_time || occ.custom_time || occ.preferred_time_snapshot || schedule?.preferred_time || null,
    is_rescheduled: true,
  });

  const confirmations = await listConfirmationsForUser(userId, { now });
  const enriched = confirmations.find((c) => c.id === updated.id) || updated;

  return {
    occurrence: enriched,
    confirmations,
  };
}
