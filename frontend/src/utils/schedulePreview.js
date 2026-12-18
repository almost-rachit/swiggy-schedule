import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from './istDate.js';
import { getHolidayForDate } from './holidays.js';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MEAL_TIME_BOUNDS = {
  lunch: { min: '11:00', max: '16:00', recommended: '11:30–15:30 IST', defaultTime: '13:00' },
  dinner: { min: '18:00', max: '23:30', recommended: '18:30–23:00 IST', defaultTime: '20:00' },
};

export function timeToMinutes(timeStr) {
  const [hh, mm] = String(timeStr || '00:00')
    .slice(0, 5)
    .split(':')
    .map(Number);
  return (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0);
}

export function isTimeInMealWindow(mealType, preferredTime) {
  const mins = timeToMinutes(preferredTime);
  const bounds = MEAL_TIME_BOUNDS[mealType];
  if (!bounds) return true;
  return mins >= timeToMinutes(bounds.min) && mins <= timeToMinutes(bounds.max);
}

export function dateRangesOverlap(startA, endA, startB, endB) {
  const sA = startA || '0000-01-01';
  const eA = endA || '9999-12-31';
  const sB = startB || '0000-01-01';
  const eB = endB || '9999-12-31';
  return sA <= eB && sB <= eA;
}

/**
 * Mirrors backend conflict validation for immediate UI feedback.
 */
export function detectFrontendScheduleConflicts(candidate, existingSchedules = []) {
  const conflicts = [];
  const candidateId = candidate.id || null;
  const candidateWeekdays = new Set((candidate.weekdays || []).map(Number));
  const candidateMins = timeToMinutes(candidate.preferredTime);
  const candidateStart = candidate.startDate || null;
  const candidateEnd = candidate.noEndDate ? null : candidate.endDate || null;

  for (const other of existingSchedules) {
    if (!other || !other.active) continue;
    if (candidateId && other.id === candidateId) continue;

    const otherStart = other.startDate || null;
    const otherEnd = other.endDate || null;
    if (!dateRangesOverlap(candidateStart, candidateEnd, otherStart, otherEnd)) {
      continue;
    }

    const sharedWeekdays = (other.weekdays || [])
      .map(Number)
      .filter((wd) => candidateWeekdays.has(wd));
    if (sharedWeekdays.length === 0) continue;

    const otherMins = timeToMinutes(other.preferredTime);
    const diffMins = Math.abs(candidateMins - otherMins);
    const sharedLabels = sharedWeekdays.map((wd) => WEEKDAY_SHORT[wd]).join(', ');

    if (diffMins < 60) {
      conflicts.push({
        type: 'same_time_conflict',
        severity: 'blocking',
        conflictingScheduleId: other.id,
        conflictingScheduleTitle: other.title,
        message: `Overlaps with "${other.title}" (${other.mealType} at ${other.preferredTime}) on ${sharedLabels}. Schedules must be at least 60 minutes apart.`,
      });
    } else if (other.mealType !== candidate.mealType && diffMins < 120) {
      conflicts.push({
        type: 'lunch_dinner_overlap',
        severity: 'blocking',
        conflictingScheduleId: other.id,
        conflictingScheduleTitle: other.title,
        message: `Lunch and Dinner on ${sharedLabels} are only ${diffMins} minutes apart (conflicts with "${other.title}" at ${other.preferredTime}). Keep Lunch and Dinner at least 2 hours apart.`,
      });
    }
  }

  return conflicts;
}

/**
 * Checks if today's IST confirmation deadline (10 mins before delivery in Asia/Kolkata) has passed.
 */
export function hasTodaySlotPassedIst(preferredTime, now = new Date()) {
  const todayIst = getTodayIstDateStr(now);
  const [y, m, d] = todayIst.split('-').map(Number);
  const [hh, mm] = String(preferredTime || '13:00')
    .slice(0, 5)
    .split(':')
    .map(Number);

  // Convert IST wall time to UTC epoch (IST = UTC+05:30)
  const istOffsetMs = 330 * 60 * 1000;
  const deliveryUtcMs = Date.UTC(y, m - 1, d, hh || 0, mm || 0, 0, 0) - istOffsetMs;
  const deadlineUtcMs = deliveryUtcMs - 10 * 60 * 1000;
  return now.getTime() >= deadlineUtcMs;
}

/**
 * Computes concrete upcoming IST dates, holiday flags, occurrence count, and cost estimates.
 */
export function computeSchedulePreview({
  startDate,
  endDate = null,
  noEndDate = true,
  weekdays = [],
  preferredTime = '13:00',
  perMealPrice = 0,
  skippedDates = [],
  occurrences = [],
  now = new Date(),
  previewLimit = 8,
}) {
  const todayIst = getTodayIstDateStr(now);
  const effectiveEnd = noEndDate || !endDate ? null : endDate;
  const rawStart = startDate || todayIst;
  const effectiveStart = rawStart < todayIst ? todayIst : rawStart;

  const weekdaySet = new Set(weekdays.map(Number));
  const skippedSet = new Set(skippedDates);
  const occByDate = new Map((occurrences || []).map((o) => [o.scheduled_date, o]));

  const safePrice = Number.isFinite(Number(perMealPrice)) ? Math.max(0, Number(perMealPrice)) : 0;

  if (weekdaySet.size === 0 || (effectiveEnd && effectiveEnd < effectiveStart)) {
    return {
      todayIst,
      effectiveStart,
      effectiveEnd,
      upcomingDates: [],
      totalOccurrencesCount: effectiveEnd ? 0 : null,
      remainingInLimitCount: 0,
      perMealPrice: safePrice,
      weeklyOccurrencesCount: 0,
      estimatedWeeklyCost: 0,
      monthlyOccurrencesCount: 0,
      estimatedMonthlyCost: 0,
      isOngoing: !effectiveEnd,
      holidaysInPreview: [],
    };
  }

  const todayPassed = hasTodaySlotPassedIst(preferredTime, now);
  const upcomingDates = [];
  let totalOccurrencesCount = effectiveEnd ? 0 : null;
  let monthlyOccurrencesCount = 0;

  const maxScanDays = effectiveEnd ? 366 : 90;
  for (let offset = 0; offset < maxScanDays; offset += 1) {
    const dateStr = addDaysToDateStr(effectiveStart, offset);
    if (effectiveEnd && dateStr > effectiveEnd) break;
    if (dateStr === todayIst && todayPassed) continue;

    const wd = getWeekdayFromDateStr(dateStr);
    if (!weekdaySet.has(wd)) continue;

    const existingOcc = occByDate.get(dateStr) || null;
    const isSkipped =
      skippedSet.has(dateStr) || existingOcc?.status === 'skipped';

    if (!isSkipped) {
      if (effectiveEnd) {
        totalOccurrencesCount += 1;
      }
      if (offset < 30) {
        monthlyOccurrencesCount += 1;
      }
    }

    if (upcomingDates.length < previewLimit) {
      const holiday = getHolidayForDate(dateStr);
      upcomingDates.push({
        dateStr,
        weekday: wd,
        weekdayShort: WEEKDAY_SHORT[wd],
        preferredTime,
        holiday,
        isSkipped,
        occurrenceId: existingOcc?.id || null,
        status: isSkipped
          ? 'skipped'
          : existingOcc?.status || 'scheduled_routine',
      });
    } else if (!effectiveEnd && offset >= 30) {
      break;
    }
  }

  const activeUpcomingCount = upcomingDates.filter((u) => !u.isSkipped).length;
  const remainingCount =
    effectiveEnd && totalOccurrencesCount !== null
      ? Math.max(0, totalOccurrencesCount - activeUpcomingCount)
      : 0;

  const weeklyOccurrencesCount = effectiveEnd
    ? Math.min(weekdaySet.size, totalOccurrencesCount ?? 0)
    : weekdaySet.size;
  const estimatedWeeklyCost = weeklyOccurrencesCount * safePrice;

  const estimatedMonthlyCost = effectiveEnd
    ? monthlyOccurrencesCount * safePrice
    : Math.round(weekdaySet.size * 4.33 * safePrice);

  const holidaysInPreview = upcomingDates.filter((u) => Boolean(u.holiday));

  return {
    todayIst,
    effectiveStart,
    effectiveEnd,
    upcomingDates,
    totalOccurrencesCount,
    remainingInLimitCount: remainingCount,
    perMealPrice: safePrice,
    weeklyOccurrencesCount,
    estimatedWeeklyCost,
    monthlyOccurrencesCount,
    estimatedMonthlyCost,
    isOngoing: !effectiveEnd,
    holidaysInPreview,
  };
}
