/**
 * Derives monthly calendar meal entries and status indicators from real
 * recurring schedules and generated occurrence records without double counting.
 */
export function buildMonthlyMealsMap({
  cells = [],
  schedules = [],
  confirmations = [],
  todayStr,
}) {
  const uniqueOccurrences = Array.from(
    new Map((confirmations || []).map((c) => [c.id, c])).values()
  );

  const map = {};

  for (const cell of cells) {
    const { dateStr, weekday } = cell;
    const dayOccurrences = uniqueOccurrences
      .filter((o) => o.scheduled_date === dateStr)
      .map((o) => ({
        id: o.id,
        schedule_id: o.schedule_id,
        schedule_title: o.schedule_title || 'Scheduled Meal',
        meal_type: o.meal_type || 'lunch',
        preferred_time: o.preferred_time || '13:00',
        selection_mode: o.selection_mode || 'fixed',
        payment_method: o.payment_method || 'upi',
        food_item: o.food_item || null,
        status: o.status || 'pending_confirmation',
        isOccurrence: true,
      }));

    const occurrenceScheduleIds = new Set(dayOccurrences.map((o) => o.schedule_id));

    // Project active recurring schedules on future/today dates not yet materialized
    const projectedMeals = (schedules || [])
      .filter(
        (s) =>
          s.active &&
          Array.isArray(s.weekdays) &&
          s.weekdays.includes(weekday) &&
          !occurrenceScheduleIds.has(s.id) &&
          dateStr >= todayStr
      )
      .map((s) => ({
        id: `planned-${s.id}-${dateStr}`,
        schedule_id: s.id,
        schedule_title: s.title,
        meal_type: s.mealType || 'lunch',
        preferred_time: s.preferredTime || '13:00',
        selection_mode: s.selectionMode || 'fixed',
        payment_method: s.paymentMethod || 'upi',
        food_item: s.fixedFoodItem || null,
        status: 'planned',
        isOccurrence: false,
      }));

    const meals = [...dayOccurrences, ...projectedMeals].sort((a, b) =>
      String(a.preferred_time).localeCompare(String(b.preferred_time))
    );

    const statusSet = new Set(
      meals.map((m) => (m.status === 'unavailable' ? 'pending_confirmation' : m.status))
    );

    map[dateStr] = {
      meals,
      statuses: Array.from(statusSet),
      hasMeals: meals.length > 0,
    };
  }

  return map;
}
