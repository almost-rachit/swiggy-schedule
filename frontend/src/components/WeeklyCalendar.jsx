import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Moon,
  Sun,
} from 'lucide-react';
import {
  addDaysToDateStr,
  formatReadableDate,
  formatWeekRangeLabel,
  getDayNumber,
  getSundayOfWeek,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from '../utils/istDate.js';
import Button from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { ModeBadge, StatusBadge } from './ui/Badge.jsx';

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function WeeklyCalendar({
  schedules = [],
  confirmations = [],
  onSelectWeekdayForCreate,
}) {
  const todayStr = useMemo(() => getTodayIstDateStr(), []);
  const [weekStartStr, setWeekStartStr] = useState(() => getSundayOfWeek(todayStr));
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateStr(weekStartStr, i)),
    [weekStartStr]
  );

  // Map each date in the visible week to its scheduled occurrences & active routine projections
  const mealsByDate = useMemo(() => {
    const map = {};
    for (const dateStr of weekDates) {
      const weekday = getWeekdayFromDateStr(dateStr);
      const dayOccurrences = confirmations.filter((c) => c.scheduled_date === dateStr);
      const occurrenceSchedIds = new Set(dayOccurrences.map((o) => o.schedule_id));

      const recurringMatches = schedules
        .filter(
          (s) =>
            s.active &&
            Array.isArray(s.weekdays) &&
            s.weekdays.includes(weekday) &&
            !occurrenceSchedIds.has(s.id) &&
            dateStr >= todayStr
        )
        .map((s) => ({
          id: `proj-${s.id}-${dateStr}`,
          schedule_id: s.id,
          schedule_title: s.title,
          meal_type: s.mealType,
          preferred_time: s.preferredTime,
          selection_mode: s.selectionMode,
          food_item: s.fixedFoodItem || null,
          status: 'scheduled_routine',
          isProjected: true,
        }));

      map[dateStr] = [...dayOccurrences, ...recurringMatches];
    }
    return map;
  }, [weekDates, confirmations, schedules, todayStr]);

  const selectedMeals = mealsByDate[selectedDateStr] || [];
  const lunchMeals = selectedMeals.filter((m) => m.meal_type === 'lunch');
  const dinnerMeals = selectedMeals.filter((m) => m.meal_type === 'dinner');
  const selectedWeekday = getWeekdayFromDateStr(selectedDateStr);

  function handlePrevWeek() {
    const prev = addDaysToDateStr(weekStartStr, -7);
    setWeekStartStr(prev);
    setSelectedDateStr(prev);
  }

  function handleNextWeek() {
    const next = addDaysToDateStr(weekStartStr, 7);
    setWeekStartStr(next);
    setSelectedDateStr(next);
  }

  function handleJumpToday() {
    setWeekStartStr(getSundayOfWeek(todayStr));
    setSelectedDateStr(todayStr);
  }

  function renderMealItem(meal) {
    return (
      <div
        key={meal.id}
        className="flex flex-wrap items-center justify-between gap-3 rounded-savor-sm border border-savor-border bg-savor-subtle px-3.5 py-2.5 text-xs"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-savor-fg">
              {meal.food_item?.name || meal.schedule_title}
            </span>
            <ModeBadge mode={meal.selection_mode} />
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-savor-secondary tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock3 className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              {meal.preferred_time}
            </span>
            {meal.food_item?.restaurant_name && (
              <span className="truncate">• {meal.food_item.restaurant_name}</span>
            )}
          </div>
        </div>

        <StatusBadge status={meal.status} />
      </div>
    );
  }

  return (
    <section aria-label="Weekly schedule calendar" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="savor-eyebrow">Weekly Calendar</div>
          <h2 className="mt-0.5 savor-section-title">Your 7-Day Meal View</h2>
        </div>

        {weekStartStr !== getSundayOfWeek(todayStr) && (
          <button
            type="button"
            onClick={handleJumpToday}
            className="text-xs font-semibold text-savor-primary hover:underline"
          >
            Jump to Today
          </button>
        )}
      </div>

      <Card className="p-4 min-[761px]:p-5">
        {/* Month Header & Arrows */}
        <div className="mb-3.5 flex items-center justify-between">
          <span className="text-sm font-bold text-savor-fg">
            {formatWeekRangeLabel(weekDates)}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handlePrevWeek}
              aria-label="Previous week"
              className="w-8 px-0"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleNextWeek}
              aria-label="Next week"
              className="w-8 px-0"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* 7-Column Week Grid */}
        <div className="grid grid-cols-7 gap-1.5 min-[761px]:gap-2.5">
          {weekDates.map((dateStr, idx) => {
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDateStr;
            const dayMeals = mealsByDate[dateStr] || [];
            const hasMeals = dayMeals.length > 0;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDateStr(dateStr)}
                aria-pressed={isSelected}
                aria-label={`Select ${formatReadableDate(dateStr)}`}
                className={`flex min-h-[64px] flex-col items-center justify-between rounded-savor-sm border px-1 py-2 text-center transition-colors min-[761px]:min-h-[72px] min-[761px]:py-2.5 ${
                  isSelected
                    ? 'border-savor-primary bg-savor-activeBg text-savor-activeFg'
                    : hasMeals
                    ? 'border-savor-border bg-savor-subtle text-savor-fg hover:border-savor-primary/50'
                    : 'border-transparent bg-savor-subtle/60 text-savor-muted hover:border-savor-border'
                }`}
              >
                <span className="text-xs font-semibold uppercase tracking-wide">
                  {SHORT_DAYS[idx]}
                </span>
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold tabular-nums ${
                    isToday
                      ? 'bg-savor-primary text-savor-inverse'
                      : isSelected
                      ? 'text-savor-activeFg'
                      : 'text-savor-fg'
                  }`}
                >
                  {getDayNumber(dateStr)}
                </span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    hasMeals ? 'bg-savor-primary' : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-3 text-xs text-savor-secondary">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-primary" />
              Scheduled meal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-savor-primary ring-2 ring-savor-activeBg" />
              Today (IST)
            </span>
          </div>
          <span>Asia/Kolkata</span>
        </div>

        {/* Selected Day Details */}
        <div className="mt-4 border-t border-savor-border pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-savor-fg">
              {formatReadableDate(selectedDateStr)}
            </h3>
            {onSelectWeekdayForCreate && (
              <button
                type="button"
                onClick={() => onSelectWeekdayForCreate(selectedWeekday)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-savor-primary hover:underline"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Plan for {SHORT_DAYS[selectedWeekday]}
              </button>
            )}
          </div>

          {selectedMeals.length === 0 ? (
            <div className="flex flex-col items-center justify-between gap-3 rounded-savor-sm border border-dashed border-savor-borderStrong bg-savor-subtle px-4 py-4 text-center sm:flex-row sm:text-left">
              <p className="text-xs text-savor-secondary">
                No meals scheduled for {formatReadableDate(selectedDateStr)}.
              </p>
              {onSelectWeekdayForCreate && (
                <Button
                  size="sm"
                  onClick={() => onSelectWeekdayForCreate(selectedWeekday)}
                >
                  Schedule {SHORT_DAYS[selectedWeekday]}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {lunchMeals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-secondary">
                    <Sun className="h-4 w-4 text-savor-primary" aria-hidden="true" /> Lunch
                  </div>
                  <div className="space-y-2">{lunchMeals.map(renderMealItem)}</div>
                </div>
              )}

              {dinnerMeals.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-secondary">
                    <Moon className="h-4 w-4 text-savor-secondary" aria-hidden="true" /> Dinner
                  </div>
                  <div className="space-y-2">{dinnerMeals.map(renderMealItem)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>
    </section>
  );
}
