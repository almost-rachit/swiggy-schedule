import { HOLIDAYS } from '../config/holidays.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { getBudgetSummaryForUser } from './budgetService.js';
import { swiggyMcpService } from './swiggyMcpService.js';
import { ValidationError } from './scheduleService.js';
import { sanitizeText } from '../utils/sanitize.js';
import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
  isValidDateString,
} from '../utils/timezone.js';

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function detectSkipPatterns({
  occurrences = [],
  upcomingPending = [],
  todayIst,
  dismissedSet = new Set(),
}) {
  // Count past/existing skipped occurrences grouped by (weekday, meal_type)
  const skipCounts = new Map();
  for (const occ of occurrences) {
    if (occ.status !== 'skipped' || !occ.scheduled_date) continue;
    // Only count historical skips (strictly before today, or marked manually/pattern)
    if (occ.scheduled_date >= todayIst) continue;
    const wd = getWeekdayFromDateStr(occ.scheduled_date);
    const mealType = occ.meal_type || occ.schedule?.meal_type || 'meal';
    const key = `${wd}:${mealType}`;
    skipCounts.set(key, (skipCounts.get(key) || 0) + 1);
  }

  const patterns = [];
  const suggestions = [];
  const seenUpcomingKey = new Set();

  for (const [key, count] of skipCounts.entries()) {
    if (count < 2) continue;
    const [wdStr, mealType] = key.split(':');
    const weekday = Number(wdStr);
    const dayName = WEEKDAY_NAMES[weekday] || 'this day';
    const mealLabel = mealType === 'meal' ? 'meal' : mealType;

    patterns.push({
      weekday,
      dayName,
      mealType: mealLabel,
      skipCount: count,
      confidence: count >= 3 ? 'high' : 'medium',
    });

    const target = upcomingPending
      .filter((o) => {
        const occWd = getWeekdayFromDateStr(o.scheduled_date);
        const occMeal = o.meal_type || o.schedule?.meal_type || 'meal';
        return occWd === weekday && occMeal === mealType;
      })
      .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))[0];

    if (!target) continue;
    const uniqueKey = `${key}:${target.scheduled_date}`;
    if (seenUpcomingKey.has(uniqueKey)) continue;
    seenUpcomingKey.add(uniqueKey);

    const suggestionId = `pattern:${weekday}:${mealLabel}:${target.scheduled_date}`;
    if (dismissedSet.has(suggestionId)) continue;

    const estimatedSavings = Math.max(0, Math.round(Number(target.total_amount || 120)));
    const countWord = count === 2 ? '2' : String(count);

    suggestions.push({
      suggestionId,
      label: `${dayName} ${mealLabel} pattern`,
      reason: 'skip_pattern',
      decisionType: 'flag',
      requiresConfirmation: true,
      confidence: count >= 3 ? 'high' : 'medium',
      evidenceCount: count,
      explanation: `You skipped ${mealLabel} on ${countWord} previous ${dayName}s. Would you like to keep this ${dayName}'s ${mealLabel} order?`,
      startDate: target.scheduled_date,
      endDate: target.scheduled_date,
      affectedOccurrenceIds: [target.id],
      mealCount: 1,
      estimatedSavings,
      estimatedFoodSavedGrams: FOOD_SAVED_GRAMS_PER_MEAL,
    });
  }

  return { patterns, suggestions };
}

export const FOOD_SAVED_GRAMS_PER_MEAL = 350;
export const VALID_AVAILABILITY_REASONS = [
  'travel',
  'holiday',
  'exam_break',
  'campus_event',
  'eating_out',
  'away',
];

// Default campus exam break window (kept clear of Dec 22-23 so default Hero & E2E remain untouched)
export const CAMPUS_EXAM_BREAKS = [
  {
    id: 'exam-break-dec-2026',
    start_date: '2026-12-28',
    end_date: '2026-12-30',
    reason: 'exam_break',
    label: 'End-Sem Exam Break',
  },
];

function computeWasteStats(occurrences = [], orderHistory = []) {
  let mealsSkippedEarly = 0;
  let moneySaved = 0;

  for (const occ of occurrences) {
    if (occ.status !== 'skipped') continue;
    mealsSkippedEarly += 1;
    moneySaved += Math.max(0, Math.round(Number(occ.total_amount || 120)));
  }

  // Fallback if occurrences were archived cleanly to order_history
  if (mealsSkippedEarly === 0) {
    for (const h of orderHistory || []) {
      if (h.order_status !== 'skipped') continue;
      mealsSkippedEarly += 1;
      moneySaved += 120;
    }
  }

  return {
    mealsSkippedEarly,
    moneySaved,
    estimatedFoodSavedGrams: mealsSkippedEarly * FOOD_SAVED_GRAMS_PER_MEAL,
  };
}

export async function getAvailabilityOverviewForUser(
  userId,
  { now = new Date(), dbClient } = {}
) {
  const todayIst = getTodayIstDateStr(now);
  const horizonEnd = addDaysToDateStr(todayIst, 30);

  const [periods, occurrences, schedules, orderHistory, dismissedKeys] = await Promise.all([
    scheduleStore.listAvailabilityPeriods(userId, { dbClient }),
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId, { dbClient }),
    scheduleStore.listOrderHistory(userId, { dbClient }),
    scheduleStore.listDismissedSuggestionKeys(userId),
  ]);

  const dismissedSet = new Set(dismissedKeys);
  const activeScheduleMap = new Map(schedules.map((s) => [s.id, Boolean(s.active)]));

  const upcomingPending = occurrences.filter((occ) => {
    if (occ.status !== 'pending_confirmation') return false;
    if (!occ.scheduled_date || occ.scheduled_date < todayIst || occ.scheduled_date > horizonEnd) {
      return false;
    }
    if (occ.schedule_id && activeScheduleMap.get(occ.schedule_id) === false) return false;
    return true;
  });

  const upcomingHolidays = HOLIDAYS.filter(
    (h) => h.date >= todayIst && h.date <= horizonEnd
  );
  const upcomingExamBreaks = CAMPUS_EXAM_BREAKS.filter(
    (b) => b.end_date >= todayIst && b.start_date <= horizonEnd
  );

  const suggestions = [];

  // 1. Holidays with overlapping pending meals
  for (const h of upcomingHolidays) {
    const suggestionId = `holiday:${h.date}`;
    if (dismissedSet.has(suggestionId)) continue;
    const colliding = upcomingPending.filter((o) => o.scheduled_date === h.date);
    if (colliding.length === 0) continue;
    const estimatedSavings = colliding.reduce(
      (sum, o) => sum + Math.max(0, Math.round(Number(o.total_amount || 120))),
      0
    );
    suggestions.push({
      suggestionId,
      label: h.name,
      reason: 'holiday',
      decisionType: 'flag',
      requiresConfirmation: true,
      confidence: 'high',
      evidenceCount: colliding.length,
      explanation: `${h.name} overlaps with ${colliding.length} scheduled meal${colliding.length === 1 ? '' : 's'}. Confirm if you'd like to skip and avoid wastage.`,
      startDate: h.date,
      endDate: h.date,
      affectedOccurrenceIds: colliding.map((o) => o.id),
      mealCount: colliding.length,
      estimatedSavings,
      estimatedFoodSavedGrams: colliding.length * FOOD_SAVED_GRAMS_PER_MEAL,
    });
  }

  // 2. Campus exam breaks with overlapping pending meals
  for (const br of upcomingExamBreaks) {
    const suggestionId = `exam_break:${br.id}`;
    if (dismissedSet.has(suggestionId)) continue;
    const colliding = upcomingPending.filter(
      (o) => o.scheduled_date >= br.start_date && o.scheduled_date <= br.end_date
    );
    if (colliding.length === 0) continue;
    const estimatedSavings = colliding.reduce(
      (sum, o) => sum + Math.max(0, Math.round(Number(o.total_amount || 120))),
      0
    );
    suggestions.push({
      suggestionId,
      label: br.label,
      reason: 'exam_break',
      decisionType: 'flag',
      requiresConfirmation: true,
      confidence: 'high',
      evidenceCount: colliding.length,
      explanation: `${br.label} overlaps with ${colliding.length} scheduled meal${colliding.length === 1 ? '' : 's'}. Would you like to pause these orders?`,
      startDate: br.start_date,
      endDate: br.end_date,
      affectedOccurrenceIds: colliding.map((o) => o.id),
      mealCount: colliding.length,
      estimatedSavings,
      estimatedFoodSavedGrams: colliding.length * FOOD_SAVED_GRAMS_PER_MEAL,
    });
  }

  // 3. User-marked availability periods with overlapping pending meals
  for (const p of periods) {
    const suggestionId = `period:${p.id}`;
    if (dismissedSet.has(suggestionId)) continue;
    const targetSchedIds =
      Array.isArray(p.schedule_ids) && p.schedule_ids.length > 0
        ? new Set(p.schedule_ids)
        : null;
    const colliding = upcomingPending.filter(
      (o) =>
        o.scheduled_date >= p.start_date &&
        o.scheduled_date <= p.end_date &&
        (!targetSchedIds || targetSchedIds.has(o.schedule_id))
    );
    if (colliding.length === 0) continue;
    const estimatedSavings = colliding.reduce(
      (sum, o) => sum + Math.max(0, Math.round(Number(o.total_amount || 120))),
      0
    );
    suggestions.push({
      suggestionId,
      label: p.label,
      reason: p.reason,
      decisionType: 'flag',
      requiresConfirmation: true,
      confidence: 'high',
      evidenceCount: colliding.length,
      explanation: `You marked yourself unavailable (${p.label}). Confirm to skip ${colliding.length} overlapping meal${colliding.length === 1 ? '' : 's'}.`,
      startDate: p.start_date,
      endDate: p.end_date,
      affectedOccurrenceIds: colliding.map((o) => o.id),
      mealCount: colliding.length,
      estimatedSavings,
      estimatedFoodSavedGrams: colliding.length * FOOD_SAVED_GRAMS_PER_MEAL,
    });
  }

  // 4. Contextual skipping-pattern predictions based on past skipped occurrences
  const { patterns: skipPatterns, suggestions: patternSuggestions } = detectSkipPatterns({
    occurrences,
    upcomingPending,
    todayIst,
    dismissedSet,
  });
  suggestions.push(...patternSuggestions);

  const wasteStats = computeWasteStats(occurrences, orderHistory);

  return {
    periods,
    holidays: upcomingHolidays,
    examBreaks: upcomingExamBreaks,
    skipPatterns,
    suggestions,
    wasteStats,
    contextualCapabilities: [
      { id: 'skip_patterns', label: 'Skipping patterns', active: true },
      { id: 'holidays', label: 'Holidays & exam breaks', active: true },
      { id: 'availability', label: 'Your availability', active: true },
      { id: 'price_stock', label: 'Stock & price changes', active: true },
    ],
  };
}

export async function createAvailabilityPeriodAndPause(
  userId,
  payload = {},
  { now = new Date(), dbClient } = {}
) {
  const startDate = String(payload.startDate || payload.start_date || '').trim();
  const endDate = String(payload.endDate || payload.end_date || startDate).trim();

  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    throw new ValidationError('startDate and endDate must be valid YYYY-MM-DD dates.');
  }
  if (endDate < startDate) {
    throw new ValidationError('endDate cannot be earlier than startDate.');
  }

  const reason = VALID_AVAILABILITY_REASONS.includes(payload.reason)
    ? payload.reason
    : 'away';
  const defaultLabel =
    reason === 'travel'
      ? 'Travelling'
      : reason === 'exam_break'
      ? 'Exam break'
      : reason === 'campus_event'
      ? 'Campus event'
      : reason === 'eating_out'
      ? 'Eating out'
      : 'Away';
  const label = sanitizeText(payload.label || defaultLabel, 60) || defaultLabel;
  const autoPause = payload.autoPauseSchedules !== false && payload.auto_pause_schedules !== false;
  const scheduleIds =
    Array.isArray(payload.scheduleIds || payload.schedule_ids) &&
    (payload.scheduleIds || payload.schedule_ids).length > 0
      ? payload.scheduleIds || payload.schedule_ids
      : null;

  const period = await scheduleStore.createAvailabilityPeriod(
    userId,
    {
      start_date: startDate,
      end_date: endDate,
      reason,
      label,
      auto_pause_schedules: autoPause,
      schedule_ids: scheduleIds,
    },
    { dbClient }
  );

  let skippedCount = 0;
  if (autoPause) {
    const occurrences = await scheduleStore.listUserOccurrences(userId);
    const targetSchedSet = scheduleIds ? new Set(scheduleIds) : null;
    for (const occ of occurrences) {
      if (occ.status !== 'pending_confirmation') continue;
      if (!occ.scheduled_date || occ.scheduled_date < startDate || occ.scheduled_date > endDate) {
        continue;
      }
      if (targetSchedSet && !targetSchedSet.has(occ.schedule_id)) continue;
      await scheduleStore.updateOccurrence(occ.id, {
        status: 'skipped',
        lifecycle_stage: 'SKIPPED',
        skip_reason: reason,
      });
      skippedCount += 1;
    }

    if (skippedCount > 0) {
      await swiggyMcpService.reportDemandAdjustment({
        userId,
        skippedCount,
        dateRange: startDate === endDate ? startDate : `${startDate} to ${endDate}`,
        reason,
      });
    }
  }

  const [overview, budgetSummary] = await Promise.all([
    getAvailabilityOverviewForUser(userId, { now, dbClient }),
    getBudgetSummaryForUser(userId, { now, dbClient }),
  ]);

  return {
    period,
    skippedCount,
    estimatedFoodSavedGrams: skippedCount * FOOD_SAVED_GRAMS_PER_MEAL,
    overview,
    budgetSummary,
  };
}

export async function deleteAvailabilityAndRestore(
  userId,
  periodId,
  { now = new Date(), dbClient } = {}
) {
  const removed = await scheduleStore.deleteAvailabilityPeriod(userId, periodId, { dbClient });
  if (!removed) {
    throw new ValidationError('Availability period not found.', 404);
  }

  // Restore still-future skipped occurrences that were skipped by this pause reason inside the window
  const nowMs = now.getTime();
  const occurrences = await scheduleStore.listUserOccurrences(userId);
  const targetSchedSet =
    Array.isArray(removed.schedule_ids) && removed.schedule_ids.length > 0
      ? new Set(removed.schedule_ids)
      : null;

  let restoredCount = 0;
  for (const occ of occurrences) {
    if (occ.status !== 'skipped') continue;
    if (occ.skip_reason !== removed.reason) continue;
    if (
      !occ.scheduled_date ||
      occ.scheduled_date < removed.start_date ||
      occ.scheduled_date > removed.end_date
    ) {
      continue;
    }
    if (targetSchedSet && !targetSchedSet.has(occ.schedule_id)) continue;
    const deadlineMs = new Date(occ.confirmation_deadline).getTime();
    if (Number.isFinite(deadlineMs) && deadlineMs <= nowMs) continue;

    await scheduleStore.updateOccurrence(occ.id, {
      status: 'pending_confirmation',
      lifecycle_stage: 'RECOMMENDATION_READY',
      skip_reason: null,
    });
    restoredCount += 1;
  }

  const [overview, budgetSummary] = await Promise.all([
    getAvailabilityOverviewForUser(userId, { now, dbClient }),
    getBudgetSummaryForUser(userId, { now, dbClient }),
  ]);

  return {
    removed,
    restoredCount,
    overview,
    budgetSummary,
  };
}

export async function applySkipSuggestion(
  userId,
  { suggestionId, affectedOccurrenceIds = [], reason = 'holiday', startDate, endDate },
  { now = new Date(), dbClient } = {}
) {
  const occurrences = await scheduleStore.listUserOccurrences(userId);
  const ownedById = new Map(occurrences.map((o) => [o.id, o]));
  const ids = Array.isArray(affectedOccurrenceIds) ? affectedOccurrenceIds : [];

  let skippedCount = 0;
  let savings = 0;

  for (const id of ids) {
    const occ = ownedById.get(id);
    if (!occ || occ.status !== 'pending_confirmation') continue;
    await scheduleStore.updateOccurrence(occ.id, {
      status: 'skipped',
      lifecycle_stage: 'SKIPPED',
      skip_reason: VALID_AVAILABILITY_REASONS.includes(reason) ? reason : 'holiday',
    });
    skippedCount += 1;
    savings += Math.max(0, Math.round(Number(occ.total_amount || 120)));
  }

  if (suggestionId) {
    await scheduleStore.dismissSuggestionKey(userId, suggestionId);
  }

  if (skippedCount > 0) {
    await swiggyMcpService.reportDemandAdjustment({
      userId,
      skippedCount,
      dateRange: startDate && endDate && startDate !== endDate ? `${startDate} to ${endDate}` : startDate || 'upcoming',
      reason,
    });
  }

  const [overview, budgetSummary] = await Promise.all([
    getAvailabilityOverviewForUser(userId, { now, dbClient }),
    getBudgetSummaryForUser(userId, { now, dbClient }),
  ]);

  return {
    skippedCount,
    estimatedSavings: savings,
    estimatedFoodSavedGrams: skippedCount * FOOD_SAVED_GRAMS_PER_MEAL,
    overview,
    budgetSummary,
  };
}

export async function dismissSkipSuggestion(userId, suggestionId, { now = new Date(), dbClient } = {}) {
  if (!suggestionId) {
    throw new ValidationError('suggestionId is required.');
  }
  await scheduleStore.dismissSuggestionKey(userId, suggestionId);
  const overview = await getAvailabilityOverviewForUser(userId, { now, dbClient });
  return { dismissed: true, overview };
}
