import { PLATFORM_FEE } from './constants.js';
import {
  addDaysToDateStr,
  getSundayOfWeek,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from './istDate.js';

function isScheduleActiveOnDate(schedule, dateStr, weekday) {
  if (!schedule || !schedule.active) return false;
  if (!Array.isArray(schedule.weekdays) || !schedule.weekdays.includes(weekday)) return false;
  if (schedule.startDate && dateStr < schedule.startDate) return false;
  if (schedule.endDate && dateStr > schedule.endDate) return false;
  return true;
}

function resolveScheduleEstimatedMealCost(schedule, getCatalogueItemById, aiPreferences) {
  if (!schedule) return 0;
  if (schedule.selectionMode === 'fixed') {
    const live =
      getCatalogueItemById && schedule.fixedFoodId
        ? getCatalogueItemById(schedule.fixedFoodId)
        : null;
    const raw = live || schedule.fixedFoodItem;
    if (!raw) return 0;
    const deliveryFee = schedule.campusBatch ? 0 : Number(raw.delivery_fee ?? 15);
    return (
      (schedule.campusBatch
        ? Number(raw.price || 0) + deliveryFee + PLATFORM_FEE
        : live?.totalPayable ??
          raw.total_payable ??
          Number(raw.price || 0) + deliveryFee + PLATFORM_FEE)
    );
  }
  return Number(schedule.aiBudget || aiPreferences?.dailyBudget || 150);
}

function resolveScheduleDeliverySavings(schedule, getCatalogueItemById) {
  if (!schedule?.campusBatch) return 0;
  if (schedule.selectionMode === 'fixed' && schedule.fixedFoodId && getCatalogueItemById) {
    const live = getCatalogueItemById(schedule.fixedFoodId);
    if (live?.delivery_fee !== undefined) return Number(live.delivery_fee);
  }
  return Number(schedule.fixedFoodItem?.delivery_fee ?? 15);
}

/**
 * Computes weekly overview metrics, skipped count, estimated weekly spend,
 * and chronological upcoming meals using Asia/Kolkata week boundaries (Sunday..Saturday).
 */
export function computeWeeklyOverview({
  schedules = [],
  confirmations = [],
  aiPreferences = null,
  getCatalogueItemById = null,
  now = new Date(),
}) {
  const todayStr = getTodayIstDateStr(now);
  const weekStartStr = getSundayOfWeek(todayStr);
  const weekEndStr = addDaysToDateStr(weekStartStr, 6);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStartStr, i));

  const uniqueOccurrences = Array.from(
    new Map((confirmations || []).map((c) => [c.id, c])).values()
  );

  const weekOccurrences = uniqueOccurrences.filter(
    (c) => c.scheduled_date >= weekStartStr && c.scheduled_date <= weekEndStr
  );

  let projectedUpcomingCount = 0;
  let projectedSkippedCount = 0;
  let projectedSpend = 0;
  let projectedSavings = 0;

  for (const dateStr of weekDates) {
    if (dateStr < todayStr) continue;
    const weekday = getWeekdayFromDateStr(dateStr);
    const existingSchedIds = new Set(
      weekOccurrences
        .filter((o) => o.scheduled_date === dateStr)
        .map((o) => o.schedule_id)
    );

    for (const s of schedules) {
      if (!isScheduleActiveOnDate(s, dateStr, weekday)) continue;
      if (existingSchedIds.has(s.id)) continue;

      const isSkipped = Array.isArray(s.skippedDates) && s.skippedDates.includes(dateStr);
      if (isSkipped) {
        projectedSkippedCount += 1;
      } else {
        projectedUpcomingCount += 1;
        projectedSpend += resolveScheduleEstimatedMealCost(
          s,
          getCatalogueItemById,
          aiPreferences
        );
        projectedSavings += resolveScheduleDeliverySavings(s, getCatalogueItemById);
      }
    }
  }

  const confirmedOccurrences = weekOccurrences.filter((o) => o.status === 'confirmed');
  const actionableOccurrences = weekOccurrences.filter(
    (o) => o.status === 'pending_confirmation' || o.status === 'unavailable'
  );
  const skippedOccurrences = weekOccurrences.filter((o) => o.status === 'skipped');

  const confirmedCount = confirmedOccurrences.length;
  const actionableCount = actionableOccurrences.length;
  const skippedCount = skippedOccurrences.length + projectedSkippedCount;
  const upcomingCount = actionableCount + projectedUpcomingCount;

  const totalScheduledThisWeek = confirmedCount + upcomingCount;
  const remainingThisWeek = upcomingCount;
  const completionPercent =
    totalScheduledThisWeek > 0
      ? Math.round((confirmedCount / totalScheduledThisWeek) * 100)
      : 0;

  const confirmedSpend = confirmedOccurrences.reduce(
    (sum, o) => sum + Number(o.pricing?.total_payable ?? o.total_amount ?? 0),
    0
  );
  const actionableSpend = actionableOccurrences.reduce(
    (sum, o) => sum + Number(o.pricing?.total_payable ?? o.total_amount ?? 0),
    0
  );
  const confirmedSavings = confirmedOccurrences.reduce(
    (sum, o) => sum + Number(o.student_rewards_savings || o.pricing?.student_rewards_savings || 0),
    0
  );
  const actionableSavings = actionableOccurrences.reduce(
    (sum, o) => sum + Number(o.student_rewards_savings || o.pricing?.student_rewards_savings || 0),
    0
  );
  const studentRewardsSavedThisWeek = Math.round(
    confirmedSavings + actionableSavings + projectedSavings
  );
  const estimatedWeeklySpend = Math.round(confirmedSpend + actionableSpend + projectedSpend);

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
    upcomingCount,
    skippedCount,
    remainingThisWeek,
    studentRewardsSavedThisWeek,
    completionPercent,
    estimatedWeeklySpend,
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
