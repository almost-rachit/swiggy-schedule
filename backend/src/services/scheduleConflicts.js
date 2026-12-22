import { getWeekdayFromDateStr } from '../utils/timezone.js';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FIRST_RANK = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };

export const MEAL_TIME_BOUNDS = {
  lunch: { min: '11:00', max: '16:00', recommendedLabel: '11:30 to 15:30 IST' },
  dinner: { min: '18:00', max: '23:30', recommendedLabel: '18:30 to 23:00 IST' },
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
 * Ignores paused/deleted schedules and never self-conflicts when editing.
 * Detects & deduplicates:
 * 1. Same-time overlap: overlapping dates + shared weekday + delivery within < 60 mins
 * 2. Lunch & Dinner proximity overlap: shared weekday + opposite meal types within < 120 mins
 */
export function detectScheduleConflicts(candidate, existingSchedules = []) {
  const conflicts = [];
  const seenKeys = new Set();
  const candidateId = candidate.id || null;
  const candidateWeekdays = new Set((candidate.weekdays || []).map(Number));
  const candidateMins = timeToMinutes(candidate.preferred_time);
  const candidateStart = candidate.start_date || null;
  const candidateEnd = candidate.end_date || null;

  for (const other of existingSchedules) {
    if (!other || !other.active || other.deleted_at) continue;
    if (candidateId && other.id === candidateId) continue;

    const otherStart = other.start_date || null;
    const otherEnd = other.end_date || null;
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

    const otherMins = timeToMinutes(other.preferred_time);
    const diffMins = Math.abs(candidateMins - otherMins);
    const otherTime = String(other.preferred_time).slice(0, 5);
    const otherTitle = other.title || `${other.meal_type} Schedule`;
    const sharedWeekdayLabels = sharedWeekdays.map((wd) => WEEKDAY_SHORT[wd]);
    const sharedLabels = sharedWeekdayLabels.join(', ');

    if (diffMins < 60) {
      const dedupeKey = `same_time_conflict:${other.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      conflicts.push({
        type: 'same_time_conflict',
        severity: 'blocking',
        conflicting_schedule_id: other.id,
        conflicting_schedule_title: otherTitle,
        conflicting_time: otherTime,
        conflicting_meal_type: other.meal_type,
        shared_weekdays: sharedWeekdays,
        shared_weekday_labels: sharedWeekdayLabels,
        diff_minutes: diffMins,
        message: `Overlaps with "${otherTitle}" (${other.meal_type} at ${otherTime}) on ${sharedLabels}`,
      });
    } else if (other.meal_type !== candidate.meal_type && diffMins < 120) {
      const dedupeKey = `lunch_dinner_overlap:${other.id}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      conflicts.push({
        type: 'lunch_dinner_overlap',
        severity: 'blocking',
        conflicting_schedule_id: other.id,
        conflicting_schedule_title: otherTitle,
        conflicting_time: otherTime,
        conflicting_meal_type: other.meal_type,
        shared_weekdays: sharedWeekdays,
        shared_weekday_labels: sharedWeekdayLabels,
        diff_minutes: diffMins,
        message: `Too close to "${otherTitle}" (${other.meal_type} at ${otherTime}) on ${sharedLabels}`,
      });
    }
  }

  return conflicts;
}

/**
 * Returns structured conflict payload details with a single consolidated rule note
 * so clients never have to repeat rule boilerplate per bullet.
 */
export function buildConflictDetails(conflicts = []) {
  const hasProximity = conflicts.some((c) => c.type === 'lunch_dinner_overlap');
  const rule = hasProximity
    ? 'Keep schedules at least 60 minutes apart (2 hours between Lunch and Dinner).'
    : 'Schedules need to be at least 60 minutes apart.';
  return {
    count: conflicts.length,
    rule,
    conflicts,
  };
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
