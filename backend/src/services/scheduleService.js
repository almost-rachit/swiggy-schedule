import { scheduleStore } from '../db/scheduleStore.js';
import { getHolidayForDate } from '../config/holidays.js';
import { sanitizeText } from '../utils/sanitize.js';
import {
  calculatePricing,
  PLATFORM_FEE,
  recommendMealForUser,
} from './aiRecommendationService.js';
import {
  buildConflictDetails,
  detectScheduleConflicts,
  hasMatchingOccurrenceInRange,
} from './scheduleConflicts.js';
import { skipOccurrence, unskipOccurrence } from './confirmationService.js';
import {
  addDaysToDateStr,
  computeScheduleTimeline,
  getLocalDatePartsInTimezone,
  getWeekdayFromDateStr,
  isValidDateString,
  isValidTimeString,
  isValidTimezone,
} from '../utils/timezone.js';

export class ValidationError extends Error {
  constructor(message, statusCode = 400, code = null, details = null) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
    this.code =
      code ||
      (statusCode === 404
        ? 'NOT_FOUND'
        : statusCode === 409
        ? 'CONFLICT'
        : 'VALIDATION_ERROR');
    if (details) {
      this.details = details;
    }
  }
}

export function validateScheduleInput(
  payload,
  { partial = false, isCreate = false, referenceDate = new Date() } = {}
) {
  if (!payload || typeof payload !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }

  if (payload.title !== undefined && typeof payload.title === 'string') {
    const trimmed = sanitizeText(payload.title, { maxLength: 100 });
    if (trimmed.length > 80) {
      throw new ValidationError('Schedule title must be 80 characters or fewer');
    }
  }

  if (!partial || payload.meal_type !== undefined) {
    if (!['lunch', 'dinner'].includes(payload.meal_type)) {
      throw new ValidationError("meal_type must be 'lunch' or 'dinner'");
    }
  }

  if (!partial || payload.preferred_time !== undefined) {
    if (!isValidTimeString(payload.preferred_time)) {
      throw new ValidationError(
        "preferred_time must be a valid 24h time in HH:MM format (e.g. '13:00')"
      );
    }
  }

  if (!partial || payload.selection_mode !== undefined) {
    if (!['fixed', 'ai'].includes(payload.selection_mode)) {
      throw new ValidationError("selection_mode must be 'fixed' or 'ai'");
    }
  }

  const effectiveMode = payload.selection_mode;
  if (effectiveMode === 'fixed' && !payload.fixed_food_item_id) {
    throw new ValidationError('fixed_food_item_id is required when selection_mode is fixed');
  }

  if (!partial || payload.weekdays !== undefined) {
    if (!Array.isArray(payload.weekdays) || payload.weekdays.length === 0) {
      throw new ValidationError('weekdays must be a non-empty array of integers (0=Sun..6=Sat)');
    }
    const invalid = payload.weekdays.some(
      (d) => !Number.isInteger(Number(d)) || Number(d) < 0 || Number(d) > 6
    );
    if (invalid) {
      throw new ValidationError('weekdays values must be integers between 0 (Sun) and 6 (Sat)');
    }
  }

  const tz = payload.timezone || 'Asia/Kolkata';
  if (payload.timezone !== undefined && !isValidTimezone(payload.timezone)) {
    throw new ValidationError(`Invalid IANA timezone: '${payload.timezone}'`);
  }

  if (
    payload.payment_method !== undefined &&
    !['upi', 'cod'].includes(payload.payment_method)
  ) {
    throw new ValidationError("payment_method must be 'upi' or 'cod'");
  }

  if (payload.start_date !== undefined && payload.start_date !== null && payload.start_date !== '') {
    if (!isValidDateString(payload.start_date)) {
      throw new ValidationError("start_date must be a valid YYYY-MM-DD date");
    }
    if (isCreate) {
      const todayInTz = getLocalDatePartsInTimezone(referenceDate, tz).dateStr;
      if (payload.start_date < todayInTz) {
        throw new ValidationError(
          `start_date (${payload.start_date}) cannot be in the past for ${tz}`
        );
      }
    }
  }

  if (payload.end_date !== undefined && payload.end_date !== null && payload.end_date !== '') {
    if (!isValidDateString(payload.end_date)) {
      throw new ValidationError("end_date must be a valid YYYY-MM-DD date");
    }
    const compareStart =
      payload.start_date && payload.start_date !== ''
        ? payload.start_date
        : getLocalDatePartsInTimezone(new Date(), tz).dateStr;
    if (payload.end_date < compareStart) {
      throw new ValidationError('end_date must be on or after start_date');
    }
    if (
      Array.isArray(payload.weekdays) &&
      payload.weekdays.length > 0 &&
      !hasMatchingOccurrenceInRange({
        startDateStr: compareStart,
        endDateStr: payload.end_date,
        weekdays: payload.weekdays,
        skippedDates: Array.isArray(payload.skipped_dates) ? payload.skipped_dates : [],
      })
    ) {
      throw new ValidationError(
        'No scheduled weekdays match between start_date and end_date',
        400,
        'ZERO_MATCHING_OCCURRENCES'
      );
    }
  }

  if (
    payload.ai_budget !== undefined &&
    payload.ai_budget !== null &&
    payload.ai_budget !== ''
  ) {
    const budgetNum = Number(payload.ai_budget);
    if (!Number.isFinite(budgetNum) || budgetNum < 50) {
      throw new ValidationError('ai_budget must be a number of at least 50');
    }
  }

  if (payload.skipped_dates !== undefined) {
    if (!Array.isArray(payload.skipped_dates)) {
      throw new ValidationError('skipped_dates must be an array of YYYY-MM-DD strings');
    }
    for (const dt of payload.skipped_dates) {
      if (!isValidDateString(dt)) {
        throw new ValidationError(`Invalid date in skipped_dates: '${dt}'`);
      }
    }
  }
}

export async function listUserSchedules(userId, { dbClient } = {}) {
  const [schedules, catalogue] = await Promise.all([
    scheduleStore.listSchedules(userId, { dbClient }),
    scheduleStore.listCatalogue(),
  ]);

  if (schedules.length === 0) {
    return [];
  }

  // Batched occurrence lookup (1 query instead of N per-schedule queries)
  const scheduleIds = schedules.map((s) => s.id);
  const allOccurrences = await scheduleStore.listScheduledOrdersForSchedules(scheduleIds, {
    dbClient,
  });

  const occsBySchedule = new Map();
  for (const occ of allOccurrences) {
    if (!occ.schedule_id) continue;
    if (!occsBySchedule.has(occ.schedule_id)) {
      occsBySchedule.set(occ.schedule_id, []);
    }
    occsBySchedule.get(occ.schedule_id).push(occ);
  }

  const foodById = new Map((catalogue.food_items || []).map((f) => [f.id, f]));

  return schedules.map((s) => {
    const food = s.fixed_food_item_id ? foodById.get(s.fixed_food_item_id) || null : null;
    const occurrences = occsBySchedule.get(s.id) || [];
    const campusBatch = Boolean(s.campus_batch);
    const autoConfirm = Boolean(s.auto_confirm);
    const fixedPricing = food ? calculatePricing(food, { campusBatch }) : null;
    const currentDishPrice = fixedPricing ? fixedPricing.total_payable : null;
    const savedDishPrice =
      s.saved_dish_price !== null && s.saved_dish_price !== undefined
        ? Number(s.saved_dish_price)
        : null;
    const priceChanged =
      s.selection_mode === 'fixed' &&
      currentDishPrice !== null &&
      savedDishPrice !== null &&
      Math.abs(currentDishPrice - savedDishPrice) > 0.01;
    const dishUnavailable =
      s.selection_mode === 'fixed' &&
      (!food || !food.availability_status || !food.restaurant_available);

    const holidayWarnings = occurrences
      .filter((o) => o.status !== 'skipped' && o.status !== 'expired')
      .map((o) => {
        const hol = getHolidayForDate(o.scheduled_date);
        return hol ? { date: o.scheduled_date, ...hol, occurrence_id: o.id } : null;
      })
      .filter(Boolean);

    return {
      ...s,
      campus_batch: campusBatch,
      auto_confirm: autoConfirm,
      student_rewards_savings: fixedPricing?.student_rewards_savings || 0,
      fixed_food_item: food
        ? {
            ...food,
            total_payable: currentDishPrice,
          }
        : null,
      current_dish_price: currentDishPrice,
      price_changed: priceChanged,
      dish_unavailable: dishUnavailable,
      holiday_warnings: holidayWarnings,
      upcoming_occurrences: occurrences,
      upcoming_occurrences_count: occurrences.filter(
        (o) => o.status === 'pending_confirmation' || o.status === 'unavailable'
      ).length,
    };
  });
}

export async function createUserSchedule(
  userId,
  payload,
  { dbClient, referenceDate = new Date() } = {}
) {
  validateScheduleInput(payload, { partial: false, isCreate: true, referenceDate });

  const campusBatch = Boolean(payload.campus_batch);
  const autoConfirm = Boolean(payload.auto_confirm);
  let savedDishPrice = null;
  if (payload.selection_mode === 'fixed') {
    const food = await scheduleStore.getFoodItemById(payload.fixed_food_item_id);
    if (!food) {
      throw new ValidationError(
        'Selected fixed_food_item_id does not exist in catalogue',
        404,
        'DISH_NOT_FOUND'
      );
    }
    if (!food.availability_status || !food.restaurant_available) {
      throw new ValidationError(
        `Selected dish '${food.name}' is currently unavailable`,
        409,
        'DISH_UNAVAILABLE'
      );
    }
    savedDishPrice = calculatePricing(food, { campusBatch }).total_payable;
  }

  const title =
    typeof payload.title === 'string' && sanitizeText(payload.title, { maxLength: 80 })
      ? sanitizeText(payload.title, { maxLength: 80 })
      : `${payload.meal_type === 'lunch' ? 'Lunch' : 'Dinner'} Schedule`;

  const isActive = payload.active !== undefined ? Boolean(payload.active) : true;
  const candidate = {
    title,
    meal_type: payload.meal_type,
    preferred_time: payload.preferred_time,
    selection_mode: payload.selection_mode,
    fixed_food_item_id: payload.selection_mode === 'fixed' ? payload.fixed_food_item_id : null,
    payment_method: payload.payment_method || 'upi',
    weekdays: payload.weekdays,
    active: isActive,
    timezone: payload.timezone || 'Asia/Kolkata',
    start_date: payload.start_date || null,
    end_date: payload.end_date || null,
    ai_budget:
      payload.selection_mode === 'ai' &&
      payload.ai_budget !== undefined &&
      payload.ai_budget !== null &&
      payload.ai_budget !== ''
        ? Number(payload.ai_budget)
        : null,
    saved_dish_price: savedDishPrice,
    skipped_dates: Array.isArray(payload.skipped_dates)
      ? Array.from(new Set(payload.skipped_dates)).slice(0, 120)
      : [],
    campus_batch: campusBatch,
  };

  if (isActive) {
    const existingSchedules = await scheduleStore.listSchedules(userId, { dbClient });
    const conflicts = detectScheduleConflicts(candidate, existingSchedules);
    if (conflicts.length > 0) {
      const details = buildConflictDetails(conflicts);
      throw new ValidationError(
        `${conflicts[0].message}. ${details.rule}`,
        409,
        'SCHEDULE_CONFLICT',
        details
      );
    }
  }

  const schedule = await scheduleStore.createSchedule(userId, candidate, { dbClient });

  const generated = await generateOccurrencesForSchedule(schedule, { referenceDate });
  return { schedule, generated_occurrences: generated };
}

export async function updateUserSchedule(userId, scheduleId, updates, { dbClient } = {}) {
  const existing = await scheduleStore.getScheduleById(scheduleId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Schedule not found', 404);
  }

  const nextMode = updates.selection_mode ?? existing.selection_mode;
  const merged = {
    ...existing,
    ...updates,
    selection_mode: nextMode,
    fixed_food_item_id:
      nextMode === 'ai'
        ? null
        : updates.fixed_food_item_id ?? existing.fixed_food_item_id,
    start_date:
      updates.start_date !== undefined ? updates.start_date : existing.start_date ?? null,
    end_date:
      updates.end_date !== undefined ? updates.end_date : existing.end_date ?? null,
    ai_budget:
      nextMode === 'fixed'
        ? null
        : updates.ai_budget !== undefined
        ? updates.ai_budget
        : existing.ai_budget ?? null,
    skipped_dates:
      updates.skipped_dates !== undefined
        ? updates.skipped_dates
        : existing.skipped_dates ?? [],
    campus_batch:
      updates.campus_batch !== undefined
        ? Boolean(updates.campus_batch)
        : Boolean(existing.campus_batch),
    auto_confirm:
      updates.auto_confirm !== undefined
        ? Boolean(updates.auto_confirm)
        : Boolean(existing.auto_confirm),
  };
  validateScheduleInput(merged, { partial: false, isCreate: false });

  let savedDishPrice = null;
  if (merged.selection_mode === 'fixed') {
    const food = await scheduleStore.getFoodItemById(merged.fixed_food_item_id);
    if (!food) {
      throw new ValidationError(
        'Selected fixed_food_item_id does not exist in catalogue',
        404,
        'DISH_NOT_FOUND'
      );
    }
    if (!food.availability_status || !food.restaurant_available) {
      throw new ValidationError(
        `Selected dish '${food.name}' is currently unavailable`,
        409,
        'DISH_UNAVAILABLE'
      );
    }
    savedDishPrice = calculatePricing(food, {
      campusBatch: Boolean(merged.campus_batch),
    }).total_payable;
  }

  if (merged.active) {
    const existingSchedules = await scheduleStore.listSchedules(userId, { dbClient });
    const conflicts = detectScheduleConflicts(
      { ...merged, id: scheduleId },
      existingSchedules
    );
    if (conflicts.length > 0) {
      const details = buildConflictDetails(conflicts);
      throw new ValidationError(
        `${conflicts[0].message}. ${details.rule}`,
        409,
        'SCHEDULE_CONFLICT',
        details
      );
    }
  }

  const updated = await scheduleStore.updateSchedule(
    scheduleId,
    userId,
    {
      title:
        typeof merged.title === 'string' && merged.title.trim()
          ? merged.title.trim()
          : existing.title,
      meal_type: merged.meal_type,
      preferred_time: merged.preferred_time,
      selection_mode: merged.selection_mode,
      fixed_food_item_id: merged.fixed_food_item_id,
      payment_method: merged.payment_method || 'upi',
      active: merged.active,
      timezone: merged.timezone,
      weekdays: merged.weekdays,
      start_date: merged.start_date || null,
      end_date: merged.end_date || null,
      ai_budget:
        merged.ai_budget !== null && merged.ai_budget !== undefined && merged.ai_budget !== ''
          ? Number(merged.ai_budget)
          : null,
      saved_dish_price: savedDishPrice,
      skipped_dates: merged.skipped_dates,
      campus_batch: Boolean(merged.campus_batch),
      auto_confirm: Boolean(merged.auto_confirm),
    },
    { dbClient }
  );

  await scheduleStore.deleteUnconfirmedOccurrencesForSchedule(scheduleId, { dbClient });
  if (updated.active) {
    await generateOccurrencesForSchedule(updated);
  }

  return updated;
}

export async function setScheduleActiveState(
  userId,
  scheduleId,
  activeState,
  { dbClient, referenceDate = new Date() } = {}
) {
  const existing = await scheduleStore.getScheduleById(scheduleId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Schedule not found', 404);
  }

  const nextActive =
    typeof activeState === 'boolean' ? activeState : !existing.active;

  // Re-run conflict checks before resuming a paused schedule
  if (nextActive) {
    const allSchedules = await scheduleStore.listSchedules(userId, { dbClient });
    const conflicts = detectScheduleConflicts(
      { ...existing, active: true, id: scheduleId },
      allSchedules
    );
    if (conflicts.length > 0) {
      const details = buildConflictDetails(conflicts);
      throw new ValidationError(
        `${conflicts[0].message}. ${details.rule}`,
        409,
        'SCHEDULE_CONFLICT',
        details
      );
    }
  }

  const updated = await scheduleStore.updateSchedule(
    scheduleId,
    userId,
    {
      active: nextActive,
    },
    { dbClient }
  );

  let generated = [];
  if (!updated.active) {
    // Pausing removes unconfirmed future reminders while keeping confirmed/past orders untouched
    await scheduleStore.deleteUnconfirmedOccurrencesForSchedule(scheduleId, { dbClient });
  } else {
    // Resuming only generates from referenceDate (now IST) onward, never retroactive missed meals
    generated = await generateOccurrencesForSchedule(updated, { referenceDate });
  }

  return { schedule: updated, generated_occurrences: generated };
}

/**
 * Atomically pauses or resumes all schedules for a user.
 * On resume, checks all target schedules for pairwise conflicts before mutating any row
 * so partial state can never occur.
 */
export async function setAllSchedulesActiveState(
  userId,
  activeState,
  { dbClient, referenceDate = new Date() } = {}
) {
  if (typeof activeState !== 'boolean') {
    throw new ValidationError('active must be a boolean');
  }

  const allSchedules = await scheduleStore.listSchedules(userId, { dbClient });
  const targets = allSchedules.filter((s) => Boolean(s.active) !== activeState);

  if (targets.length === 0) {
    return {
      active: activeState,
      updated_count: 0,
      schedules: allSchedules,
    };
  }

  if (activeState) {
    const simulatedActive = allSchedules.map((s) => ({ ...s, active: true }));
    for (const candidate of targets) {
      const conflicts = detectScheduleConflicts(
        { ...candidate, active: true, id: candidate.id },
        simulatedActive
      );
      if (conflicts.length > 0) {
        const details = buildConflictDetails(conflicts);
        throw new ValidationError(
          `Cannot resume "${candidate.title}": ${conflicts[0].message}. ${details.rule}`,
          409,
          'SCHEDULE_CONFLICT',
          details
        );
      }
    }
  }

  const updatedSchedules = [];
  for (const sched of targets) {
    const updated = await scheduleStore.updateSchedule(
      sched.id,
      userId,
      { active: activeState },
      { dbClient }
    );
    if (!activeState) {
      await scheduleStore.deleteUnconfirmedOccurrencesForSchedule(sched.id, { dbClient });
    } else {
      await generateOccurrencesForSchedule(updated, { referenceDate });
    }
    updatedSchedules.push(updated);
  }

  const finalSchedules = await scheduleStore.listSchedules(userId, { dbClient });
  return {
    active: activeState,
    updated_count: updatedSchedules.length,
    schedules: finalSchedules,
  };
}

export async function skipScheduleDate(userId, scheduleId, dateStr, { dbClient } = {}) {
  const existing = await scheduleStore.getScheduleById(scheduleId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Schedule not found', 404);
  }
  if (!isValidDateString(dateStr)) {
    throw new ValidationError('date must be a valid YYYY-MM-DD string');
  }

  const occ = await scheduleStore.findOccurrence(scheduleId, dateStr);
  if (occ) {
    const res = await skipOccurrence(userId, occ.id);
    const nextSkipped = Array.from(new Set([...(existing.skipped_dates || []), dateStr])).sort();
    await scheduleStore.updateSchedule(
      scheduleId,
      userId,
      { skipped_dates: nextSkipped },
      { dbClient }
    );
    return { ...res, date: dateStr };
  }

  const nextSkipped = Array.from(new Set([...(existing.skipped_dates || []), dateStr])).sort();
  const updated = await scheduleStore.updateSchedule(
    scheduleId,
    userId,
    { skipped_dates: nextSkipped },
    { dbClient }
  );
  return { status: 'skipped', date: dateStr, schedule: updated, message: `Skipped ${dateStr}.` };
}

export async function unskipScheduleDate(
  userId,
  scheduleId,
  dateStr,
  { dbClient, now = new Date() } = {}
) {
  const existing = await scheduleStore.getScheduleById(scheduleId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Schedule not found', 404);
  }
  if (!isValidDateString(dateStr)) {
    throw new ValidationError('date must be a valid YYYY-MM-DD string');
  }

  const nextSkipped = (existing.skipped_dates || []).filter((d) => d !== dateStr);
  const updated = await scheduleStore.updateSchedule(
    scheduleId,
    userId,
    { skipped_dates: nextSkipped },
    { dbClient }
  );

  const occ = await scheduleStore.findOccurrence(scheduleId, dateStr);
  if (occ && occ.status === 'skipped') {
    const res = await unskipOccurrence(userId, occ.id, { now });
    return { ...res, date: dateStr, schedule: updated };
  }

  if (updated.active) {
    await generateOccurrencesForSchedule(updated, { referenceDate: now });
  }
  return {
    status: 'scheduled',
    date: dateStr,
    schedule: updated,
    message: `Restored ${dateStr}.`,
  };
}

export async function deleteUserSchedule(userId, scheduleId, { dbClient } = {}) {
  const deleted = await scheduleStore.deleteSchedule(scheduleId, userId, { dbClient });
  if (!deleted) {
    throw new ValidationError('Schedule not found', 404);
  }
  return { deleted: true, id: scheduleId };
}

export async function listScheduleOccurrences(userId, scheduleId, { dbClient } = {}) {
  const existing = await scheduleStore.getScheduleById(scheduleId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Schedule not found', 404);
  }
  return scheduleStore.listScheduledOrdersForSchedule(scheduleId);
}

/**
 * Generates unconfirmed scheduled_orders occurrences for eligible dates in the schedule's timezone.
 * - Paused schedules never generate occurrences.
 * - Only selected weekdays within [start_date..end_date] (excluding skipped_dates) generate occurrences.
 * - Duplicate occurrences for (schedule_id, scheduled_date) are prevented idempotently.
 */
export async function generateOccurrencesForSchedule(
  schedule,
  { referenceDate = new Date(), startDateStr = null, daysAhead = 7, geminiClientOverride } = {}
) {
  if (!schedule || !schedule.active) {
    return [];
  }

  const daysNum = Number(daysAhead);
  if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 31) {
    throw new ValidationError('daysAhead must be an integer between 1 and 31');
  }

  const tz = schedule.timezone || 'Asia/Kolkata';
  if (!isValidTimezone(tz)) {
    throw new ValidationError(`Invalid schedule timezone: '${tz}'`);
  }

  if (startDateStr !== null) {
    if (!isValidDateString(startDateStr)) {
      throw new ValidationError(`Invalid startDate: '${startDateStr}'. Expected YYYY-MM-DD`);
    }
  }

  const localNow = getLocalDatePartsInTimezone(referenceDate, tz);
  const baseDateStr = startDateStr || localNow.dateStr;
  const skippedSet = new Set(Array.isArray(schedule.skipped_dates) ? schedule.skipped_dates : []);

  const campusBatch = Boolean(schedule.campus_batch);
  let fixedTotalAmount = 0;
  if (schedule.selection_mode === 'fixed' && schedule.fixed_food_item_id) {
    const fixedFood = await scheduleStore.getFoodItemById(schedule.fixed_food_item_id);
    if (fixedFood) {
      fixedTotalAmount = calculatePricing(fixedFood, { campusBatch }).total_payable;
    }
  }

  let catalogueItems = null;
  let preferences = null;
  let recentFoodIds = [];
  let recentRestaurantIds = [];
  if (schedule.selection_mode === 'ai') {
    const [catalogue, prefs, recentCtx] = await Promise.all([
      scheduleStore.listCatalogue(),
      scheduleStore.getFoodPreferences(schedule.user_id),
      scheduleStore.listRecentMealContext(schedule.user_id, 6),
    ]);
    catalogueItems = catalogue.food_items;
    preferences =
      schedule.ai_budget && Number(schedule.ai_budget) >= 50
        ? { ...prefs, daily_budget: Number(schedule.ai_budget) }
        : prefs;
    recentFoodIds = recentCtx.map((r) => r.food_item_id).filter(Boolean);
    recentRestaurantIds = recentCtx.map((r) => r.restaurant_id).filter(Boolean);
  }

  const createdOccurrences = [];

  for (let offset = 0; offset < daysNum; offset++) {
    const dateStr = addDaysToDateStr(baseDateStr, offset);

    if (schedule.start_date && dateStr < schedule.start_date) {
      continue;
    }
    if (schedule.end_date && dateStr > schedule.end_date) {
      continue;
    }
    if (skippedSet.has(dateStr)) {
      continue;
    }

    const weekday = getWeekdayFromDateStr(dateStr);
    if (!schedule.weekdays.includes(weekday)) {
      continue;
    }

    const timeline = computeScheduleTimeline(
      dateStr,
      schedule.preferred_time,
      tz
    );

    if (
      !startDateStr &&
      offset === 0 &&
      new Date(timeline.confirmation_deadline).getTime() <= referenceDate.getTime()
    ) {
      continue;
    }

    const existing = await scheduleStore.findOccurrence(schedule.id, dateStr);
    if (existing) {
      continue;
    }

    let foodItemId = schedule.selection_mode === 'fixed' ? schedule.fixed_food_item_id : null;
    let totalAmount = schedule.selection_mode === 'fixed' ? fixedTotalAmount : 0;
    let aiExplanation = null;
    let aiReasoning = [];
    let aiSource = null;

    if (schedule.selection_mode === 'ai') {
      const rec = await recommendMealForUser({
        catalogue: catalogueItems,
        preferences,
        mealType: schedule.meal_type,
        recentFoodIds,
        recentRestaurantIds,
        campusBatch,
        geminiClientOverride,
      });
      aiReasoning = Array.isArray(rec.reasons) ? rec.reasons : [];
      aiSource = rec.source || null;
      if (rec.recommended && rec.food_item) {
        foodItemId = rec.food_item.id;
        totalAmount = rec.pricing.total_payable;
        aiExplanation = rec.explanation;
        recentFoodIds.unshift(rec.food_item.id);
        if (rec.food_item.restaurant_id) {
          recentRestaurantIds.unshift(rec.food_item.restaurant_id);
        }
      } else {
        foodItemId = null;
        totalAmount = 0;
        aiExplanation = rec.explanation;
      }
    }

    const { created, occurrence } = await scheduleStore.createOccurrenceIdempotent({
      user_id: schedule.user_id,
      schedule_id: schedule.id,
      schedule_title_snapshot: schedule.title,
      meal_type_snapshot: schedule.meal_type,
      preferred_time_snapshot: schedule.preferred_time,
      timezone_snapshot: tz,
      scheduled_date: dateStr,
      food_item_id: foodItemId,
      confirmation_deadline: timeline.confirmation_deadline,
      preferred_delivery_at: timeline.preferred_delivery_at,
      prepare_at: timeline.prepare_at,
      order_processing_at: timeline.order_processing_at,
      payment_method: schedule.payment_method || 'upi',
      total_amount: totalAmount,
      ai_explanation: aiExplanation,
      ai_reasoning: aiReasoning,
      ai_source: aiSource,
      campus_batch: campusBatch,
      lifecycle_stage: foodItemId ? 'RECOMMENDATION_READY' : 'OCCURRENCE_GENERATED',
    });

    if (created && occurrence) {
      await scheduleStore.createNotificationIdempotent({
        user_id: schedule.user_id,
        scheduled_order_id: occurrence.id,
        notify_at: timeline.notify_at,
        expires_at: timeline.confirmation_deadline,
      });
      createdOccurrences.push(occurrence);
    }
  }

  return createdOccurrences;
}

/**
 * Re-evaluates upcoming unconfirmed AI occurrences when a user updates
 * dietary, spice, dislike, cuisine, or budget preferences.
 * Never mutates confirmed, skipped, expired, or paused occurrences.
 */
export async function refreshPendingAiOccurrencesForUser(
  userId,
  { now = new Date(), geminiClientOverride } = {}
) {
  const [schedules, occurrences, catalogue, prefs, recentCtx] = await Promise.all([
    scheduleStore.listSchedules(userId),
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listCatalogue(),
    scheduleStore.getFoodPreferences(userId),
    scheduleStore.listRecentMealContext(userId, 6),
  ]);

  const scheduleById = new Map(schedules.map((s) => [s.id, s]));
  const recentFoodIds = [];
  const recentRestaurantIds = [];

  for (const ctx of recentCtx) {
    if (ctx.food_item_id) recentFoodIds.push(ctx.food_item_id);
    if (ctx.restaurant_id) recentRestaurantIds.push(ctx.restaurant_id);
  }

  const pendingAiOccs = occurrences
    .filter((occ) => {
      if (occ.status !== 'pending_confirmation') return false;
      if (!occ.schedule_id) return false;
      const sched = scheduleById.get(occ.schedule_id);
      if (!sched || !sched.active || sched.selection_mode !== 'ai') return false;
      if (occ.confirmation_deadline && new Date(occ.confirmation_deadline) <= now) return false;
      return true;
    })
    .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)));

  const updated = [];
  for (const occ of pendingAiOccs) {
    const sched = scheduleById.get(occ.schedule_id);
    const effectivePrefs =
      sched.ai_budget && Number(sched.ai_budget) >= 50
        ? { ...prefs, daily_budget: Number(sched.ai_budget) }
        : prefs;

    const rec = await recommendMealForUser({
      catalogue: catalogue.food_items,
      preferences: effectivePrefs,
      mealType: sched.meal_type || 'lunch',
      recentFoodIds,
      recentRestaurantIds,
      campusBatch: Boolean(sched.campus_batch),
      geminiClientOverride,
    });

    const nextFoodId = rec.recommended && rec.food_item ? rec.food_item.id : null;
    const nextAmount = rec.recommended && rec.pricing ? rec.pricing.total_payable : 0;
    const patch = {
      food_item_id: nextFoodId,
      total_amount: nextAmount,
      ai_explanation: rec.explanation,
      ai_reasoning: Array.isArray(rec.reasons) ? rec.reasons : [],
      ai_source: rec.source || null,
      cart_snapshot: null,
      lifecycle_stage: nextFoodId ? 'RECOMMENDATION_READY' : 'OCCURRENCE_GENERATED',
    };

    const saved = await scheduleStore.updateOccurrenceIfStatus(
      occ.id,
      ['pending_confirmation'],
      patch
    );
    if (saved) {
      updated.push(saved);
      if (nextFoodId) {
        recentFoodIds.unshift(nextFoodId);
        if (rec.food_item?.restaurant_id) {
          recentRestaurantIds.unshift(rec.food_item.restaurant_id);
        }
      }
    }
  }

  return updated;
}
