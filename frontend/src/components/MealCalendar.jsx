import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Pencil,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE } from '../utils/constants.js';
import { getHolidayForDate } from '../utils/holidays.js';
import {
  addDaysToDateStr,
  addMonthsToYearMonth,
  formatIstTime,
  formatMonthYearLabel,
  formatReadableDate,
  formatTime12h,
  formatWeekRangeLabel,
  getDayNumber,
  getMonthCalendarCells,
  getSundayOfWeek,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
  getYearMonthFromDateStr,
} from '../utils/istDate.js';
import Button from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { Badge, MealSlotBadge, ModeBadge, StatusBadge } from './ui/Badge.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import AiRecommendationCard from './AiRecommendationCard.jsx';

const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const WEEKDAY_SHORT_UPPER = {
  0: 'SUN',
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: 'SAT',
};

function shortHolidayName(name = '') {
  return String(name)
    .replace(/\s+Day$/i, '')
    .trim();
}

function resolveMealItem({
  schedule,
  occurrence,
  getCatalogueItemById,
  aiPreferences,
}) {
  if (occurrence) {
    const isAi = occurrence.selection_mode === 'ai';
    const dishName =
      occurrence.food_item?.name ||
      occurrence.schedule_title ||
      (isAi ? 'AI Curated Meal' : 'Scheduled Meal');
    const restaurantName =
      occurrence.food_item?.restaurant_name ||
      (isAi ? 'AI Selected Restaurant' : 'Partner Restaurant');
    const totalPayable = Number(
      occurrence.pricing?.total_payable ?? occurrence.total_amount ?? 0
    );

    return {
      key: occurrence.id,
      occurrenceId: occurrence.id,
      scheduleId: occurrence.schedule_id || schedule?.id || '',
      scheduleTitle: occurrence.schedule_title || schedule?.title || dishName,
      mealType: occurrence.meal_type || schedule?.mealType || 'lunch',
      preferredTime: occurrence.preferred_time || schedule?.preferredTime || '13:00',
      selectionMode: occurrence.selection_mode || schedule?.selectionMode || 'fixed',
      dishName,
      restaurantName,
      totalPayable,
      aiBudget:
        occurrence.ai_budget || schedule?.aiBudget || aiPreferences?.dailyBudget || 150,
      foodItem: occurrence.food_item || null,
      pricing: occurrence.pricing || null,
      aiExplanation: occurrence.ai_explanation || '',
      aiReasoning: Array.isArray(occurrence.ai_reasoning) ? occurrence.ai_reasoning : [],
      aiSource: occurrence.ai_source || null,
      status: occurrence.status || 'pending_confirmation',
      confirmationDeadline: occurrence.confirmation_deadline || null,
      isMaterialized: true,
    };
  }

  const isAi = schedule.selectionMode === 'ai';
  const liveFood =
    !isAi && schedule.fixedFoodId && getCatalogueItemById
      ? getCatalogueItemById(schedule.fixedFoodId)
      : null;
  const rawFood = liveFood || schedule.fixedFoodItem || null;

  const isAvailable = isAi
    ? true
    : liveFood
    ? Boolean(liveFood.available)
    : rawFood
    ? Boolean(rawFood.availability_status) && Boolean(rawFood.restaurant_available)
    : false;

  const price = isAi
    ? Number(schedule.aiBudget || aiPreferences?.dailyBudget || 150)
    : rawFood
    ? liveFood?.totalPayable ??
      rawFood.total_payable ??
      Number(rawFood.price || 0) + Number(rawFood.delivery_fee ?? 15) + PLATFORM_FEE
    : 0;

  return {
    key: `${schedule.id}-${schedule.mealType}-${schedule.preferredTime}`,
    occurrenceId: null,
    scheduleId: schedule.id,
    scheduleTitle: schedule.title,
    mealType: schedule.mealType || 'lunch',
    preferredTime: schedule.preferredTime || '13:00',
    selectionMode: schedule.selectionMode || 'fixed',
    dishName: isAi
      ? `AI ${schedule.mealType === 'dinner' ? 'Dinner' : 'Lunch'}`
      : rawFood?.name || schedule.title,
    restaurantName: isAi
      ? `Within ₹${Number(schedule.aiBudget || aiPreferences?.dailyBudget || 150)} budget`
      : rawFood?.restaurant_name || 'Unknown Restaurant',
    totalPayable: Math.round(price),
    aiBudget: Number(schedule.aiBudget || aiPreferences?.dailyBudget || 150),
    status: isAvailable ? 'scheduled_routine' : 'unavailable',
    confirmationDeadline: null,
    isMaterialized: false,
  };
}

function buildMealsByDateMap(
  dateStrs,
  { schedules, confirmations, aiPreferences, getCatalogueItemById, todayStr }
) {
  const byDate = {};
  const dateSet = new Set(dateStrs);
  const scheduleById = new Map((schedules || []).map((s) => [s.id, s]));

  for (const d of dateStrs) {
    byDate[d] = [];
  }

  // 1. Track materialized occurrences first
  const materializedKeys = new Set();
  for (const occ of confirmations || []) {
    const d = occ.scheduled_date;
    if (!dateSet.has(d)) continue;
    if (occ.schedule_id) {
      materializedKeys.add(`${d}::${occ.schedule_id}`);
    }
    const parentSchedule = occ.schedule_id ? scheduleById.get(occ.schedule_id) : null;
    byDate[d].push({
      ...resolveMealItem({
        schedule: parentSchedule,
        occurrence: occ,
        getCatalogueItemById,
        aiPreferences,
      }),
      scheduledDate: d,
    });
  }

  // 2. Project active schedules for today and future dates
  for (const d of dateStrs) {
    if (d < todayStr) continue;
    const weekday = getWeekdayFromDateStr(d);

    for (const s of schedules || []) {
      if (!s.active) continue;
      if (!Array.isArray(s.weekdays) || !s.weekdays.includes(weekday)) continue;
      if (s.startDate && d < s.startDate) continue;
      if (s.endDate && d > s.endDate) continue;
      if (materializedKeys.has(`${d}::${s.id}`)) continue;

      const isSkipped = Array.isArray(s.skippedDates) && s.skippedDates.includes(d);
      const item = resolveMealItem({
        schedule: s,
        occurrence: null,
        getCatalogueItemById,
        aiPreferences,
      });

      byDate[d].push({
        ...item,
        key: `${s.id}::${d}`,
        scheduledDate: d,
        status: isSkipped ? 'skipped' : item.status,
      });
    }
  }

  // 3. Sort chronologically within each day
  for (const d of dateStrs) {
    byDate[d].sort((a, b) =>
      String(a.preferredTime || '').localeCompare(String(b.preferredTime || ''))
    );
  }

  return byDate;
}

function getStatusDotClass(status) {
  switch (status) {
    case 'confirmed':
      return 'bg-savor-successFg';
    case 'pending_confirmation':
    case 'unavailable':
      return 'bg-savor-warningFg';
    case 'skipped':
      return 'bg-savor-muted';
    case 'cancelled':
    case 'expired':
      return 'bg-savor-errorFg';
    default:
      return 'bg-savor-primary';
  }
}

function getMealCardToneClass(status, isAi) {
  if (status === 'skipped') {
    return 'border-savor-border bg-savor-mutedBg/70 text-savor-muted line-through';
  }
  if (status === 'confirmed') {
    return 'border-savor-successBorder bg-savor-successBg text-savor-successFg';
  }
  if (status === 'pending_confirmation' || status === 'unavailable') {
    return 'border-savor-warningBorder bg-savor-warningBg text-savor-warningFg';
  }
  if (status === 'cancelled' || status === 'expired') {
    return 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg';
  }
  if (isAi) {
    return 'border-savor-aiBorder bg-savor-aiBg text-savor-aiFg';
  }
  return 'border-savor-border bg-savor-subtle text-savor-fg';
}

export default function MealCalendar() {
  const navigate = useNavigate();
  const {
    schedules,
    confirmations,
    aiPreferences,
    getCatalogueItemById,
    confirmOrder,
    skipDateForSchedule,
    unskipDateForSchedule,
    unskipOrder,
    regenerateOccurrence,
    submitMealFeedback,
    schedulesLoading,
    confirmationsLoading,
  } = useMealPlanner();

  const todayStr = getTodayIstDateStr();
  const [viewMode, setViewMode] = useState('week');
  const [weekStartStr, setWeekStartStr] = useState(() => getSundayOfWeek(todayStr));
  const [monthYear, setMonthYear] = useState(() => getYearMonthFromDateStr(todayStr));
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [busyActionKey, setBusyActionKey] = useState('');

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStartStr, i)),
    [weekStartStr]
  );

  const monthCells = useMemo(
    () => getMonthCalendarCells(monthYear.year, monthYear.month),
    [monthYear.year, monthYear.month]
  );

  const visibleDateStrs = useMemo(() => {
    const base =
      viewMode === 'week' ? weekDates : monthCells.map((cell) => cell.dateStr);
    if (!base.includes(selectedDate)) {
      return [...base, selectedDate];
    }
    return base;
  }, [viewMode, weekDates, monthCells, selectedDate]);

  const mealsByDate = useMemo(
    () =>
      buildMealsByDateMap(visibleDateStrs, {
        schedules,
        confirmations,
        aiPreferences,
        getCatalogueItemById,
        todayStr,
      }),
    [visibleDateStrs, schedules, confirmations, aiPreferences, getCatalogueItemById, todayStr]
  );

  const headerLabel =
    viewMode === 'week'
      ? formatWeekRangeLabel(weekDates)
      : formatMonthYearLabel(monthYear.year, monthYear.month);

  function handlePrev() {
    if (viewMode === 'week') {
      const nextWeekStart = addDaysToDateStr(weekStartStr, -7);
      setWeekStartStr(nextWeekStart);
      setSelectedDate(nextWeekStart);
    } else {
      const nextMY = addMonthsToYearMonth(monthYear.year, monthYear.month, -1);
      setMonthYear(nextMY);
      setSelectedDate(
        `${nextMY.year}-${String(nextMY.month).padStart(2, '0')}-01`
      );
    }
  }

  function handleNext() {
    if (viewMode === 'week') {
      const nextWeekStart = addDaysToDateStr(weekStartStr, 7);
      setWeekStartStr(nextWeekStart);
      setSelectedDate(nextWeekStart);
    } else {
      const nextMY = addMonthsToYearMonth(monthYear.year, monthYear.month, 1);
      setMonthYear(nextMY);
      setSelectedDate(
        `${nextMY.year}-${String(nextMY.month).padStart(2, '0')}-01`
      );
    }
  }

  function handleToday() {
    setWeekStartStr(getSundayOfWeek(todayStr));
    setMonthYear(getYearMonthFromDateStr(todayStr));
    setSelectedDate(todayStr);
  }

  function handleViewSwitch(nextMode) {
    setViewMode(nextMode);
    if (nextMode === 'week') {
      setWeekStartStr(getSundayOfWeek(selectedDate || todayStr));
    } else {
      setMonthYear(getYearMonthFromDateStr(selectedDate || todayStr));
    }
  }

  async function handleConfirmMeal(meal) {
    if (!meal.occurrenceId || busyActionKey) return;
    setBusyActionKey(`confirm-${meal.key}`);
    try {
      await confirmOrder(meal.occurrenceId);
    } finally {
      setBusyActionKey('');
    }
  }

  async function handleSkipOrUnskipMeal(meal) {
    if (busyActionKey) return;
    const isSkipped = meal.status === 'skipped';
    setBusyActionKey(`skip-${meal.key}`);
    try {
      if (isSkipped) {
        if (meal.scheduleId) {
          await unskipDateForSchedule(meal.scheduleId, meal.scheduledDate);
        } else if (meal.occurrenceId) {
          await unskipOrder(meal.occurrenceId);
        }
      } else if (meal.scheduleId) {
        await skipDateForSchedule(meal.scheduleId, meal.scheduledDate);
      }
    } finally {
      setBusyActionKey('');
    }
  }

  async function handleSwapMeal(meal) {
    if (!meal.occurrenceId || busyActionKey) return;
    setBusyActionKey(`swap-${meal.key}`);
    try {
      await regenerateOccurrence(meal.occurrenceId);
    } finally {
      setBusyActionKey('');
    }
  }

  async function handleFeedbackMeal(meal, action) {
    if (!meal.foodItem?.id || busyActionKey) return;
    setBusyActionKey(`feedback-${meal.key}`);
    try {
      await submitMealFeedback({
        foodItemId: meal.foodItem.id,
        action,
        occurrenceId: meal.status === 'pending_confirmation' ? meal.occurrenceId : null,
      });
    } finally {
      setBusyActionKey('');
    }
  }

  const selectedMeals = mealsByDate[selectedDate] || [];
  const selectedHoliday = getHolidayForDate(selectedDate);
  const isInitialLoading =
    (schedulesLoading || confirmationsLoading) &&
    schedules.length === 0 &&
    confirmations.length === 0;

  return (
    <Card
      id="meal-calendar"
      tabIndex={-1}
      className="scroll-mt-24 p-5 outline-none sm:p-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="savor-section-title">Calendar</h2>
          <p className="mt-0.5 text-xs font-medium text-savor-secondary tabular-nums sm:text-sm">
            {headerLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Week | Month Segmented Toggle */}
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex rounded-savor-sm border border-savor-border bg-savor-mutedBg p-1"
          >
            <button
              type="button"
              onClick={() => handleViewSwitch('week')}
              aria-pressed={viewMode === 'week'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'week'
                  ? 'bg-savor-surface text-savor-fg shadow-savor-sm'
                  : 'text-savor-secondary hover:text-savor-fg'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => handleViewSwitch('month')}
              aria-pressed={viewMode === 'month'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'month'
                  ? 'bg-savor-surface text-savor-fg shadow-savor-sm'
                  : 'text-savor-secondary hover:text-savor-fg'
              }`}
            >
              Month
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrev}
              aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="secondary" size="sm" onClick={handleToday}>
              Today
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleNext}
              aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Clean Compact Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-savor-border pb-4 text-xs text-savor-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-savor-primary" aria-hidden="true" />
          Lined up
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-savor-warningFg" aria-hidden="true" />
          Waiting on you
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-savor-successFg" aria-hidden="true" />
          Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-savor-muted" aria-hidden="true" />
          Skipped
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-savor-infoFg" aria-hidden="true" />
          Holiday
        </span>
      </div>

      {/* Calendar Grid */}
      {isInitialLoading ? (
        <div className="mt-5 h-52 animate-pulse rounded-savor bg-savor-mutedBg" />
      ) : viewMode === 'week' ? (
        <div className="mt-5 grid grid-cols-1 gap-2.5 min-[460px]:grid-cols-2 md:grid-cols-4 min-[1060px]:grid-cols-7">
          {weekDates.map((dateStr) => {
            const weekday = getWeekdayFromDateStr(dateStr);
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDate;
            const dayMeals = mealsByDate[dateStr] || [];
            const holiday = getHolidayForDate(dateStr);

            const surfaceClass = isSelected
              ? 'border-savor-borderStrong bg-savor-surface shadow-savor-card ring-1 ring-savor-softBorder'
              : isToday
              ? 'border-savor-todayBorder bg-savor-todayBg hover:border-savor-softBorder'
              : 'border-savor-border bg-savor-surface hover:border-savor-borderStrong hover:bg-savor-subtle';

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                aria-pressed={isSelected}
                aria-label={`${formatReadableDate(dateStr)}, ${dayMeals.length} meals${
                  holiday ? `, Holiday: ${holiday.name}` : ''
                }`}
                className={`flex min-h-[118px] min-w-0 flex-col rounded-xl border p-2.5 text-left transition-colors ${surfaceClass}`}
              >
                {/* Date Header */}
                <div className="flex items-center justify-between gap-1.5 tabular-nums">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`text-xs font-semibold tracking-wide ${
                        isToday ? 'text-savor-softFg' : 'text-savor-muted'
                      }`}
                    >
                      {WEEKDAY_SHORT_UPPER[weekday]}
                    </span>
                    <span
                      className={`text-base font-bold leading-none ${
                        isToday ? 'text-savor-softFg' : 'text-savor-fg'
                      }`}
                    >
                      {getDayNumber(dateStr)}
                    </span>
                  </div>
                  {isToday && (
                    <span
                      title="Today (IST)"
                      className="h-2 w-2 shrink-0 rounded-full bg-savor-primary"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {/* Holiday Strip (clean, readable, non-cramped) */}
                {holiday && (
                  <div
                    title={holiday.name}
                    className="mt-2 rounded-md bg-savor-infoBg px-2 py-1 text-xs font-medium leading-snug text-savor-infoFg"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-savor-infoFg"
                        aria-hidden="true"
                      />
                      <span>Holiday</span>
                    </div>
                    <div className="line-clamp-2 font-semibold">
                      {shortHolidayName(holiday.name)}
                    </div>
                  </div>
                )}

                {/* Meal Items (readable 2-line titles, max 2 visible) */}
                <div className="mt-2.5 flex-1 space-y-1.5">
                  {dayMeals.length === 0 ? (
                    <div className="pt-1 text-xs text-savor-muted/80">
                      No meals
                    </div>
                  ) : (
                    dayMeals.slice(0, 2).map((meal) => {
                      const isAi = meal.selectionMode === 'ai';
                      return (
                        <div
                          key={meal.key}
                          className={`rounded-md border px-2 py-1.5 text-xs ${getMealCardToneClass(
                            meal.status,
                            isAi
                          )}`}
                        >
                          <div className="flex items-center gap-1.5 text-xs opacity-85 tabular-nums">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${getStatusDotClass(
                                meal.status
                              )}`}
                              aria-hidden="true"
                            />
                            <span className="font-semibold">
                              {formatTime12h(meal.preferredTime)}
                            </span>
                          </div>
                          <div className="mt-0.5 line-clamp-2 font-semibold leading-snug">
                            {meal.dishName}
                          </div>
                        </div>
                      );
                    })
                  )}
                  {dayMeals.length > 2 && (
                    <div className="inline-flex rounded-full bg-savor-softBg px-2 py-0.5 text-xs font-semibold tabular-nums text-savor-softFg">
                      +{dayMeals.length - 2} more
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-5">
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
            {DAY_HEADERS.map((day) => (
              <div
                key={day}
                className="py-1 text-xs font-semibold uppercase tracking-wide text-savor-muted"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {monthCells.map((cell) => {
              const dayMeals = mealsByDate[cell.dateStr] || [];
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;
              const holiday = getHolidayForDate(cell.dateStr);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  aria-pressed={isSelected}
                  aria-label={`${formatReadableDate(cell.dateStr)}, ${dayMeals.length} meals${
                    holiday ? `, Holiday: ${holiday.name}` : ''
                  }`}
                  className={`flex min-h-[72px] sm:min-h-[96px] min-w-0 flex-col rounded-xl border p-1.5 sm:p-2 text-left transition-colors ${
                    !cell.isCurrentMonth
                      ? 'border-savor-border/50 bg-savor-mutedBg/40 text-savor-muted'
                      : isSelected
                      ? 'border-savor-borderStrong bg-savor-surface shadow-savor-card ring-1 ring-savor-softBorder'
                      : isToday
                      ? 'border-savor-todayBorder bg-savor-todayBg hover:border-savor-softBorder'
                      : 'border-savor-border bg-savor-surface hover:border-savor-borderStrong hover:bg-savor-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 tabular-nums">
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${
                        isToday
                          ? 'border border-savor-softBorder bg-savor-softBg text-savor-softFg'
                          : isSelected
                          ? 'text-savor-fg'
                          : ''
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      {holiday && (
                        <span
                          title={holiday.name}
                          className="h-2 w-2 shrink-0 rounded-full bg-savor-infoFg"
                          aria-label={`Holiday: ${holiday.name}`}
                        />
                      )}
                      {dayMeals.length > 0 && (
                        <span className="hidden text-xs font-semibold text-savor-muted sm:inline">
                          {dayMeals.length}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-1.5 flex-1 space-y-1 overflow-hidden">
                    {/* Desktop/Tablet concise chips */}
                    {dayMeals.slice(0, 2).map((meal) => {
                      const isAi = meal.selectionMode === 'ai';
                      return (
                        <div
                          key={meal.key}
                          className={`hidden items-center gap-1 rounded border px-1.5 py-0.5 text-xs leading-tight sm:flex ${getMealCardToneClass(
                            meal.status,
                            isAi
                          )}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${getStatusDotClass(
                              meal.status
                            )}`}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {meal.dishName}
                          </span>
                        </div>
                      );
                    })}

                    {/* Mobile status dots */}
                    {dayMeals.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 sm:hidden">
                        {dayMeals.slice(0, 3).map((meal) => (
                          <span
                            key={meal.key}
                            className={`h-2 w-2 rounded-full ${getStatusDotClass(
                              meal.status
                            )}`}
                          />
                        ))}
                      </div>
                    )}

                    {dayMeals.length > 2 && (
                      <div className="hidden text-xs font-semibold tabular-nums text-savor-softFg sm:block">
                        +{dayMeals.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Date Agenda Panel */}
      <div
        aria-label="Selected date schedule details"
        className="mt-6 rounded-savor border border-savor-border bg-savor-subtle p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h3 className="text-sm font-bold text-savor-fg tabular-nums sm:text-base">
              {formatReadableDate(selectedDate)}
            </h3>
            {selectedDate === todayStr && (
              <span className="inline-flex items-center rounded-full border border-savor-softBorder bg-savor-softBg px-2.5 py-0.5 text-xs font-semibold text-savor-softFg">
                Today
              </span>
            )}
            {selectedHoliday && (
              <Badge tone="info">Holiday · {selectedHoliday.name}</Badge>
            )}
          </div>
          <span className="text-xs font-medium text-savor-secondary tabular-nums">
            {selectedMeals.length}{' '}
            {selectedMeals.length === 1 ? 'meal scheduled' : 'meals scheduled'}
          </span>
        </div>

        {selectedMeals.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-savor-sm border border-dashed border-savor-borderStrong bg-savor-surface px-4 py-3.5">
            <p className="text-xs text-savor-secondary">
              No meals scheduled for this date.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/create-schedule')}
            >
              + Schedule a Meal
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {selectedMeals.map((meal) => {
              const isAi = meal.selectionMode === 'ai';
              const isSkipped = meal.status === 'skipped';
              const isConfirmed = meal.status === 'confirmed';
              const isPending = meal.status === 'pending_confirmation';
              const canSkipOrUnskip =
                meal.scheduledDate >= todayStr &&
                !isConfirmed &&
                meal.status !== 'cancelled' &&
                meal.status !== 'expired' &&
                Boolean(meal.scheduleId || (isSkipped && meal.occurrenceId));

              return (
                <div
                  key={meal.key}
                  className="group space-y-3 rounded-2xl border border-savor-border bg-savor-surface p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <DishPhoto
                        dish={meal.foodItem || meal.dishName}
                        className="h-14 w-14 rounded-xl"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FoodTypeBadge dish={meal.foodItem || meal.dishName} />
                          <span
                            className={`text-sm font-bold ${
                              isSkipped ? 'line-through text-savor-muted' : 'text-savor-fg'
                            }`}
                          >
                            {meal.dishName}
                          </span>
                          <MealSlotBadge mealType={meal.mealType} />
                          <ModeBadge mode={meal.selectionMode} />
                          <StatusBadge status={meal.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-savor-secondary tabular-nums">
                          <span>{meal.restaurantName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-savor-fg">
                            <Clock3 className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                            {formatTime12h(meal.preferredTime)}
                          </span>
                          {meal.totalPayable > 0 && (
                            <span className="font-bold text-savor-fg">
                              · ₹{meal.totalPayable}
                            </span>
                          )}
                          {isPending && meal.confirmationDeadline && (
                            <span className="font-medium text-savor-warningFg">
                              · Reply by{' '}
                              {formatIstTime(meal.confirmationDeadline)
                                .toUpperCase()
                                .replace(/\s+/g, ' ')
                                .trim()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {isPending && meal.occurrenceId && (
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={busyActionKey === `confirm-${meal.key}`}
                          onClick={() => handleConfirmMeal(meal)}
                        >
                          <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {busyActionKey === `confirm-${meal.key}`
                            ? 'Confirming...'
                            : 'Confirm meal'}
                        </Button>
                      )}

                      {isConfirmed && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate('/confirmations')}
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          View order
                        </Button>
                      )}

                      {canSkipOrUnskip && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busyActionKey === `skip-${meal.key}`}
                          onClick={() => handleSkipOrUnskipMeal(meal)}
                        >
                          {isSkipped ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              {busyActionKey === `skip-${meal.key}`
                                ? 'Adding...'
                                : 'Add back'}
                            </>
                          ) : (
                            <>
                              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                              {busyActionKey === `skip-${meal.key}`
                                ? 'Skipping...'
                                : 'Skip'}
                            </>
                          )}
                        </Button>
                      )}

                      {meal.scheduleId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            navigate(`/create-schedule?edit=${meal.scheduleId}`)
                          }
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>

                  {isAi && meal.isMaterialized && meal.status !== 'unavailable' && (
                    <AiRecommendationCard
                      compact
                      showDishHeader={false}
                      foodItem={meal.foodItem}
                      pricing={meal.pricing}
                      budgetCap={meal.aiBudget}
                      explanation={meal.aiExplanation}
                      reasons={meal.aiReasoning}
                      source={meal.aiSource}
                      status={meal.status}
                      isLiked={Boolean(
                        meal.foodItem?.id &&
                          (aiPreferences.likedFoodIds || []).includes(meal.foodItem.id)
                      )}
                      isDisliked={Boolean(
                        meal.foodItem?.id &&
                          (aiPreferences.dislikedFoodIds || []).includes(meal.foodItem.id)
                      )}
                      swapping={busyActionKey === `swap-${meal.key}`}
                      feedbackBusy={busyActionKey === `feedback-${meal.key}`}
                      onSwap={
                        isPending && meal.occurrenceId
                          ? () => handleSwapMeal(meal)
                          : null
                      }
                      onFeedback={
                        meal.foodItem?.id
                          ? (action) => handleFeedbackMeal(meal, action)
                          : null
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
