import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from './istDate.js';
import { getHolidayForDate } from './holidays.js';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FIRST_RANK = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };

export const MEAL_TIME_BOUNDS = {
  lunch: { min: '11:00', max: '16:00', recommended: '11:30 to 15:30 IST', defaultTime: '13:00' },
  dinner: { min: '18:00', max: '23:30', recommended: '18:30 to 23:00 IST', defaultTime: '20:00' },
};

const CANDIDATE_SLOTS = {
  lunch: ['11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30'],
  dinner: ['18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00', '22:30', '23:00'],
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
 * Deduplicates entries and returns structured metadata + single rule copy.
 */
export function detectFrontendScheduleConflicts(candidate, existingSchedules = []) {
  const conflicts = [];
  const seenKeys = new Set();
  const candidateId = candidate.id || null;
  const candidateWeekdays = new Set((candidate.weekdays || []).map(Number));
  const candidateMins = timeToMinutes(candidate.preferredTime);
  const candidateStart = candidate.startDate || null;
  const candidateEnd = candidate.noEndDate ? null : candidate.endDate || null;

  for (const other of existingSchedules) {
    if (!other || !other.active || other.deletedAt) continue;
    if (candidateId && other.id === candidateId) continue;

    const otherStart = other.startDate || null;
    const otherEnd = other.endDate || null;
    if (!dateRangesOverlap(candidateStart, candidateEnd, otherStart, otherEnd)) {
      continue;
    }

    const sharedWeekdays = Array.from(
      new Set(
        (other.weekdays || [])
          .map(Number)
          .filter((wd) => candidateWeekdays.has(wd))
      )
    ).sort((a, b) => (MON_FIRST_RANK[a] ?? 7) - (MON_FIRST_RANK[b] ?? 7));
    if (sharedWeekdays.length === 0) continue;

    const otherMins = timeToMinutes(other.preferredTime);
    const diffMins = Math.abs(candidateMins - otherMins);
    const sharedWeekdayLabels = sharedWeekdays.map((wd) => WEEKDAY_SHORT[wd]);
    const sharedLabels = sharedWeekdayLabels.join(', ');
    const otherTime = String(other.preferredTime || '13:00').slice(0, 5);

    if (diffMins < 60) {
      const dedupeKey = `same_time_conflict:${other.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      conflicts.push({
        type: 'same_time_conflict',
        severity: 'blocking',
        conflictingScheduleId: other.id,
        conflictingScheduleTitle: other.title,
        conflictingTime: otherTime,
        conflictingMealType: other.mealType,
        sharedWeekdays,
        sharedWeekdayLabels,
        sharedLabels,
        diffMinutes: diffMins,
        message: `Overlaps with "${other.title}" (${otherTime}) on ${sharedLabels}`,
      });
    } else if (other.mealType !== candidate.mealType && diffMins < 120) {
      const dedupeKey = `lunch_dinner_overlap:${other.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      conflicts.push({
        type: 'lunch_dinner_overlap',
        severity: 'blocking',
        conflictingScheduleId: other.id,
        conflictingScheduleTitle: other.title,
        conflictingTime: otherTime,
        conflictingMealType: other.mealType,
        sharedWeekdays,
        sharedWeekdayLabels,
        sharedLabels,
        diffMinutes: diffMins,
        message: `Too close to "${other.title}" (${otherTime}) on ${sharedLabels}`,
      });
    }
  }

  return conflicts;
}

/**
 * Finds the nearest conflict-free slot for the given candidate schedule.
 * Searches the requested meal window first (closest to chosen time), then falls back
 * to the opposite meal window so "Use next free slot" resolves overlaps in 1 click.
 */
export function findNextFreeSlot(candidate, existingSchedules = []) {
  const preferredType = candidate.mealType === 'dinner' ? 'dinner' : 'lunch';
  const fallbackType = preferredType === 'lunch' ? 'dinner' : 'lunch';
  const currentMins = timeToMinutes(candidate.preferredTime || MEAL_TIME_BOUNDS[preferredType].defaultTime);

  for (const type of [preferredType, fallbackType]) {
    const slots = [...CANDIDATE_SLOTS[type]].sort((a, b) => {
      if (type === preferredType) {
        return Math.abs(timeToMinutes(a) - currentMins) - Math.abs(timeToMinutes(b) - currentMins);
      }
      const def = timeToMinutes(MEAL_TIME_BOUNDS[type].defaultTime);
      return Math.abs(timeToMinutes(a) - def) - Math.abs(timeToMinutes(b) - def);
    });

    for (const slot of slots) {
      const testConflicts = detectFrontendScheduleConflicts(
        {
          ...candidate,
          mealType: type,
          preferredTime: slot,
        },
        existingSchedules
      );
      if (testConflicts.length === 0) {
        return { mealType: type, preferredTime: slot };
      }
    }
  }

  return null;
}

/**
 * Chooses calm, conflict-free initial defaults when creating a new schedule
 * so /create-schedule never loads with a red wall of overlap errors.
 */
export function pickSmartInitialSlot(existingSchedules = [], { startDate, weekdaysOverride } = {}) {
  const weekdayPresets = weekdaysOverride
    ? [weekdaysOverride]
    : [
        [1, 2, 3, 4, 5],
        [0, 6],
        [5],
        [1, 3, 5],
        [2, 4],
        [0],
        [6],
        [1],
        [2],
        [3],
        [4],
      ];

  // 1. Prefer Lunch 13:00 on weekdays, then Dinner 20:00 on weekdays
  for (const days of weekdayPresets) {
    for (const [mealType, preferredTime] of [
      ['lunch', '13:00'],
      ['dinner', '20:00'],
    ]) {
      const test = {
        mealType,
        preferredTime,
        weekdays: days,
        startDate: startDate || getTodayIstDateStr(),
        endDate: null,
        noEndDate: true,
      };
      if (detectFrontendScheduleConflicts(test, existingSchedules).length === 0) {
        return { mealType, preferredTime, weekdays: days };
      }
    }
  }

  // 2. Fall back to nearest open hour on first preset
  const baseDays = weekdayPresets[0];
  const free = findNextFreeSlot(
    {
      mealType: 'lunch',
      preferredTime: '13:00',
      weekdays: baseDays,
      startDate: startDate || getTodayIstDateStr(),
      endDate: null,
      noEndDate: true,
    },
    existingSchedules
  );
  if (free) {
    return { ...free, weekdays: baseDays };
  }

  return { mealType: 'dinner', preferredTime: '20:00', weekdays: baseDays };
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
