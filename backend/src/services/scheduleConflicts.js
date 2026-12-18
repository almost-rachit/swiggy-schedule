import { getWeekdayFromDateStr } from '../utils/timezone.js';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MEAL_TIME_BOUNDS = {
  lunch: { min: '11:00', max: '16:00', recommendedLabel: '11:30–15:30 IST' },
  dinner: { min: '18:00', max: '23:30', recommendedLabel: '18:30–23:00 IST' },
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
 * Checks whether a candidate schedule conflicts with existing active schedules.
 * Detects:
 * 1. Same-time overlap: overlapping dates + shared weekday + delivery within < 60 mins
 * 2. Lunch & Dinner proximity overlap: shared weekday + opposite meal types within < 120 mins
 */
export function detectScheduleConflicts(candidate, existingSchedules = []) {
  const conflicts = [];
  const candidateId = candidate.id || null;
  const candidateWeekdays = new Set((candidate.weekdays || []).map(Number));
  const candidateMins = timeToMinutes(candidate.preferred_time);
  const candidateStart = candidate.start_date || null;
  const candidateEnd = candidate.end_date || null;

  for (const other of existingSchedules) {
    if (!other || !other.active) continue;
    if (candidateId && other.id === candidateId) continue;

    const otherStart = other.start_date || null;
    const otherEnd = other.end_date || null;
    if (!dateRangesOverlap(candidateStart, candidateEnd, otherStart, otherEnd)) {
      continue;
    }

    const sharedWeekdays = (other.weekdays || [])
      .map(Number)
      .filter((wd) => candidateWeekdays.has(wd));
    if (sharedWeekdays.length === 0) continue;

    const otherMins = timeToMinutes(other.preferred_time);
    const diffMins = Math.abs(candidateMins - otherMins);
    const sharedLabels = sharedWeekdays.map((wd) => WEEKDAY_SHORT[wd]).join(', ');

    if (diffMins < 60) {
      conflicts.push({
        type: 'same_time_conflict',
        severity: 'blocking',
        conflicting_schedule_id: other.id,
        conflicting_schedule_title: other.title || `${other.meal_type} Schedule`,
        conflicting_time: String(other.preferred_time).slice(0, 5),
        conflicting_meal_type: other.meal_type,
        shared_weekdays: sharedWeekdays,
        message: `Overlaps with "${other.title}" (${other.meal_type} at ${String(
          other.preferred_time
        ).slice(0, 5)}) on ${sharedLabels}. Schedules must be at least 60 minutes apart.`,
      });
    } else if (other.meal_type !== candidate.meal_type && diffMins < 120) {
      conflicts.push({
        type: 'lunch_dinner_overlap',
        severity: 'blocking',
        conflicting_schedule_id: other.id,
        conflicting_schedule_title: other.title || `${other.meal_type} Schedule`,
        conflicting_time: String(other.preferred_time).slice(0, 5),
        conflicting_meal_type: other.meal_type,
        shared_weekdays: sharedWeekdays,
        message: `Lunch and Dinner schedules on ${sharedLabels} are only ${diffMins} minutes apart (conflicts with "${other.title}" at ${String(
          other.preferred_time
        ).slice(0, 5)}). Keep Lunch and Dinner at least 2 hours apart.`,
      });
    }
  }

  return conflicts;
}

/**
 * Counts how many valid non-skipped dates match within [startDateStr..endDateStr].
 * Returns 0 if endDateStr < startDateStr or no weekdays match.
 */
export function hasMatchingOccurrenceInRange({
  startDateStr,
  endDateStr,
  weekdays = [],
  skippedDates = [],
}) {
  if (!startDateStr || !endDateStr || endDateStr < startDateStr) return false;
  const wdSet = new Set(weekdays.map(Number));
  const skipSet = new Set(skippedDates);

  let [y, m, d] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const endUtc = Date.UTC(ey, em - 1, ed);
  let curUtc = Date.UTC(y, m - 1, d);
  let guard = 0;

  while (curUtc <= endUtc && guard < 400) {
    const dt = new Date(curUtc);
    const iso = dt.toISOString().slice(0, 10);
    const wd = getWeekdayFromDateStr(iso);
    if (wdSet.has(wd) && !skipSet.has(iso)) {
      return true;
    }
    curUtc += 86400000;
    guard += 1;
  }
  return false;
}
