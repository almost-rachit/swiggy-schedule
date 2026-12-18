import { scheduleStore } from '../db/scheduleStore.js';
import { calculatePricing, filterEligibleCatalogue } from './aiRecommendationService.js';
import { processDueNotifications } from './notificationService.js';
import { ValidationError } from './scheduleService.js';

// In-process lock prevents concurrent confirmation/approval races on the same occurrence
const inFlightLocks = new Set();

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
  await processDueNotifications({ now, userId });

  const [occurrences, schedules, catalogue, notifications] = await Promise.all([
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId),
    scheduleStore.listCatalogue(),
    scheduleStore.listNotifications({ userId }),
  ]);

  return occurrences.map((occ) => {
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

    const livePricing = food ? calculatePricing(food) : null;
    const isResolved = ['confirmed', 'skipped', 'expired'].includes(occ.status);
    const recordedTotal = Number(occ.total_amount || 0);

    // Preserve historical confirmed totals when catalogue price drifts; show live price for pending meals
    const pricing =
      isResolved && occ.status === 'confirmed' && recordedTotal > 0
        ? livePricing && Math.abs(livePricing.total_payable - recordedTotal) <= 0.01
          ? livePricing
          : {
              item_price: Math.max(0, recordedTotal - (livePricing?.fees_total ?? 20)),
              delivery_fee: livePricing?.delivery_fee ?? 15,
              platform_fee: livePricing?.platform_fee ?? 5,
              fees_total: livePricing?.fees_total ?? 20,
              total_payable: recordedTotal,
            }
        : livePricing;

    const priceChanged =
      !isResolved &&
      Boolean(livePricing) &&
      recordedTotal > 0 &&
      Math.abs(livePricing.total_payable - recordedTotal) > 0.01;

    const altPricing = altFood ? calculatePricing(altFood) : null;

    return {
      ...occ,
      schedule_title: schedule?.title || occ.schedule_title_snapshot || 'Scheduled Meal',
      selection_mode: schedule?.selection_mode || 'fixed',
      meal_type: schedule?.meal_type || occ.meal_type_snapshot || 'lunch',
      preferred_time: schedule?.preferred_time || occ.preferred_time_snapshot || '13:00',
      timezone: schedule?.timezone || occ.timezone_snapshot || 'Asia/Kolkata',
      payment_method: occ.payment_method || schedule?.payment_method || 'upi',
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
  { now = new Date(), forceExecutionError = false } = {}
) {
  if (inFlightLocks.has(occurrenceId)) {
    throw new ValidationError('Confirmation already in progress for this occurrence', 409);
  }
  inFlightLocks.add(occurrenceId);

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

    const [catalogue, preferences, schedule] = await Promise.all([
      scheduleStore.listCatalogue(),
      scheduleStore.getFoodPreferences(userId),
      scheduleStore.getScheduleById(occ.schedule_id, userId),
    ]);

    const food = catalogue.food_items.find((f) => f.id === occ.food_item_id) || null;

    // Recheck live restaurant and food item availability
    if (!food || !food.availability_status || !food.restaurant_available) {
      const eligibleAlts = filterEligibleCatalogue({
        catalogue: catalogue.food_items,
        preferences,
        mealType: schedule?.meal_type || 'lunch',
      }).filter((f) => f.id !== occ.food_item_id);

      const alt = eligibleAlts[0] || null;
      const altPricing = alt ? calculatePricing(alt) : null;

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
    const pricing = calculatePricing(food);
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
    });

    return {
      status: 'confirmed',
      occurrence: confirmed,
      history,
      pricing,
      is_simulated: true,
      message: `Simulated order confirmed for ${food.name} (₹${pricing.total_payable}).`,
    };
  } finally {
    inFlightLocks.delete(occurrenceId);
  }
}

export async function skipOccurrence(userId, occurrenceId) {
  if (inFlightLocks.has(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }
  inFlightLocks.add(occurrenceId);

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

    const expired = await expireIfPastDeadline(occ, userId, new Date());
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
    inFlightLocks.delete(occurrenceId);
  }
}

export async function approveAlternative(
  userId,
  occurrenceId,
  { now = new Date() } = {}
) {
  if (inFlightLocks.has(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }
  inFlightLocks.add(occurrenceId);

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

    const [catalogue, preferences] = await Promise.all([
      scheduleStore.listCatalogue(),
      scheduleStore.getFoodPreferences(userId),
    ]);

    const altFood = catalogue.food_items.find(
      (f) => f.id === occ.alternative_food_item_id
    );
    if (!altFood || !altFood.availability_status || !altFood.restaurant_available) {
      throw new ValidationError('Alternative meal is also unavailable', 400);
    }

    const pricing = calculatePricing(altFood);
    if (pricing.total_payable > Number(preferences.daily_budget || 0)) {
      throw new ValidationError(
        `Alternative total ₹${pricing.total_payable} exceeds your daily budget of ₹${preferences.daily_budget}`,
        400
      );
    }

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
    });

    return {
      status: 'confirmed',
      occurrence: confirmed,
      history,
      pricing,
      is_simulated: true,
      message: `Approved ${altFood.name} (₹${pricing.total_payable}) and placed simulated order.`,
    };
  } finally {
    inFlightLocks.delete(occurrenceId);
  }
}

export async function unskipOccurrence(userId, occurrenceId, { now = new Date() } = {}) {
  if (inFlightLocks.has(occurrenceId)) {
    throw new ValidationError('Action already in progress for this occurrence', 409);
  }
  inFlightLocks.add(occurrenceId);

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
    inFlightLocks.delete(occurrenceId);
  }
}
