import {
  addDaysToDateStr,
  getSundayOfWeek,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from './istDate.js';

/**
 * Computes weekly overview metrics and chronological upcoming meals
 * using Asia/Kolkata week boundaries (Sunday through Saturday).
 */
export function computeWeeklyOverview({
  schedules = [],
  confirmations = [],
  now = new Date(),
}) {
  const todayStr = getTodayIstDateStr(now);
  const weekStartStr = getSundayOfWeek(todayStr);
  const weekEndStr = addDaysToDateStr(weekStartStr, 6);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStartStr, i));

  // Deduplicate occurrences by id
  const uniqueOccurrences = Array.from(
    new Map(confirmations.map((c) => [c.id, c])).values()
  );

  const weekOccurrences = uniqueOccurrences.filter(
    (c) => c.scheduled_date >= weekStartStr && c.scheduled_date <= weekEndStr
  );

  // Count projected active schedule days in [todayStr..weekEndStr] not yet materialized
  let projectedRemainingCount = 0;
  for (const dateStr of weekDates) {
    if (dateStr < todayStr) continue;
    const weekday = getWeekdayFromDateStr(dateStr);
    const existingSchedIds = new Set(
      weekOccurrences
        .filter((o) => o.scheduled_date === dateStr)
        .map((o) => o.schedule_id)
    );
    for (const s of schedules) {
      if (
        s.active &&
        Array.isArray(s.weekdays) &&
        s.weekdays.includes(weekday) &&
        !existingSchedIds.has(s.id)
      ) {
        projectedRemainingCount += 1;
      }
    }
  }

  const confirmedCount = weekOccurrences.filter((o) => o.status === 'confirmed').length;
  const actionableCount = weekOccurrences.filter(
    (o) => o.status === 'pending_confirmation' || o.status === 'unavailable'
  ).length;

  const totalScheduledThisWeek = weekOccurrences.length + projectedRemainingCount;
  const remainingThisWeek = actionableCount + projectedRemainingCount;
  const completionPercent =
    totalScheduledThisWeek > 0
      ? Math.round((confirmedCount / totalScheduledThisWeek) * 100)
      : 0;

  // Chronological upcoming meals (today onward, sorted by date then preferred_time)
  const upcomingMeals = uniqueOccurrences
    .filter((o) => o.scheduled_date >= todayStr)
    .sort((a, b) => {
      const dateCmp = String(a.scheduled_date).localeCompare(String(b.scheduled_date));
      if (dateCmp !== 0) return dateCmp;
      return String(a.preferred_time || '').localeCompare(String(b.preferred_time || ''));
    });

  return {
    todayStr,
    weekStartStr,
    weekEndStr,
    totalScheduledThisWeek,
    confirmedCount,
    remainingThisWeek,
    completionPercent,
    upcomingMeals,
  };
}

export function formatShortDateBadge(dateStr) {
  if (!dateStr) return { month: '', day: '' };
  const [y, m, d] = dateStr.split('-').map(Number);
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)));
  return { month: month.toUpperCase(), day: String(d) };
}
