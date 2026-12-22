import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Sun,
  Moon,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  addDaysToDateStr,
  formatFriendlyDate,
  formatTime12h,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from '../utils/istDate.js';
import { getHolidayForDate } from '../utils/holidays.js';
import { Card } from './ui/Card.jsx';
import Button, { buttonClasses } from './ui/Button.jsx';
import { StatusBadge } from './ui/Badge.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import RescheduleMealModal from './RescheduleMealModal.jsx';
import SwapDishModal from './SwapDishModal.jsx';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseDateUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function getWeekDates(anchorDateStr) {
  const wd = getWeekdayFromDateStr(anchorDateStr);
  const startStr = addDaysToDateStr(anchorDateStr, -wd);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateStr(startStr, i));
}

function getMonthCells(anchorDateStr) {
  const [y, m] = anchorDateStr.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const startWeekday = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

function formatRangeLabel(viewMode, anchorDateStr, weekDates) {
  if (viewMode === 'day') {
    return formatFriendlyDate(anchorDateStr);
  }
  if (viewMode === 'week') {
    const startDt = parseDateUtc(weekDates[0]);
    const endDt = parseDateUtc(weekDates[6]);
    const startLabel = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(startDt);
    const endLabel = new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(endDt);
    return `${startLabel} to ${endLabel}`;
  }
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseDateUtc(anchorDateStr));
}

function getStatusDotClass(status) {
  if (status === 'confirmed') return 'bg-savor-successFg';
  if (status === 'skipped') return 'bg-savor-muted';
  if (status === 'expired' || status === 'missed') return 'bg-savor-errorFg';
  return 'bg-savor-warningFg';
}

function matchesStatusFilter(occ, statusFilter) {
  if (statusFilter === 'all') return true;
  if (statusFilter === 'pending') {
    return occ.status === 'pending_confirmation' || occ.status === 'unavailable';
  }
  if (statusFilter === 'confirmed') return occ.status === 'confirmed';
  if (statusFilter === 'skipped') return occ.status === 'skipped';
  return true;
}

function getPrice(occ) {
  return Number(occ.pricing?.total_payable ?? occ.total_amount ?? 0);
}

function getShortDishName(name) {
  const clean = String(name || 'Scheduled Meal').trim();
  return clean.replace(/\s+Combo$/i, '').replace(/\s+Bowl$/i, ' Bowl');
}

function MealActionCard({
  occ,
  food,
  busyId,
  todayIst,
  onConfirm,
  onSkip,
  onUnskip,
  onOpenReschedule,
  onOpenSwap,
}) {
  const isPending = occ.status === 'pending_confirmation';
  const isConfirmed = occ.status === 'confirmed';
  const isSkipped = occ.status === 'skipped';
  const isPast = occ.scheduled_date < todayIst || occ.status === 'expired';
  const canMove = !isPast && (isPending || isConfirmed);
  const price = getPrice(occ);
  const isBusy = busyId === occ.id;

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-savor-border bg-savor-surface p-3.5 transition-colors hover:border-savor-softBorder sm:flex-row sm:items-center sm:p-4">
      <DishPhoto
        dish={food || occ.schedule_title}
        className="h-[72px] w-[72px] shrink-0 rounded-xl sm:h-20 sm:w-20"
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={occ.status} />
          <span className="inline-flex items-center gap-1 rounded-full bg-savor-subtle px-2 py-0.5 text-xs font-medium capitalize text-savor-secondary">
            {occ.meal_type === 'dinner' ? 'Dinner' : 'Lunch'}
          </span>
          {occ.is_rescheduled && (
            <span className="inline-flex items-center rounded-full border border-savor-softBorder bg-savor-softBg px-2 py-0.5 text-xs font-semibold text-savor-softFg">
              Moved
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <FoodTypeBadge dish={food} />
          <h3 className="truncate text-sm font-bold text-savor-fg sm:text-base">
            {food?.name || occ.schedule_title || 'Scheduled Meal'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-savor-secondary tabular-nums">
          <span>{food?.restaurantName || 'Partner Kitchen'}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            {formatTime12h(occ.preferred_time)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-bold text-savor-fg">₹{price}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
        {isPending && (
          <Button
            size="sm"
            loading={isBusy}
            disabled={isBusy}
            onClick={() => onConfirm(occ.id)}
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm
          </Button>
        )}
        {canMove && (
          <Button
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => onOpenReschedule(occ)}
          >
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            Reschedule
          </Button>
        )}
        {isPending && (
          <Button
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => onOpenSwap(occ)}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Swap dish
          </Button>
        )}
        {isPending || isConfirmed ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => onSkip(occ.id)}
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            Skip
          </Button>
        ) : isSkipped && !isPast ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => onUnskip(occ.id)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Add back
          </Button>
        ) : null}
      </div>
    </article>
  );
}

export default function MealCalendar() {
  const {
    confirmations,
    catalogueItems,
    aiPreferences,
    confirmOrder,
    skipOrder,
    unskipOrder,
    rescheduleOrder,
    regenerateOccurrence,
    getCatalogueItemById,
  } = useMealPlanner();

  const todayIst = getTodayIstDateStr();
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'day' : 'week'
  );
  const [anchorDate, setAnchorDate] = useState(todayIst);
  const [selectedDate, setSelectedDate] = useState(todayIst);
  const [mealFilter, setMealFilter] = useState('all'); // 'all' | 'lunch' | 'dinner'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'confirmed' | 'pending' | 'skipped'
  const [busyId, setBusyId] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [swapTarget, setSwapTarget] = useState(null);
  const [swapping, setSwapping] = useState(false);

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const monthCells = useMemo(() => getMonthCells(anchorDate), [anchorDate]);
  const filtersActive = mealFilter !== 'all' || statusFilter !== 'all';

  // All meals grouped by date (unfiltered for tiny dots in date ribbon)
  const allByDate = useMemo(() => {
    const map = new Map();
    for (const occ of confirmations || []) {
      const d = occ.scheduled_date;
      if (!d) continue;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(occ);
    }
    return map;
  }, [confirmations]);

  // Filtered meals grouped by date
  const filteredByDate = useMemo(() => {
    const map = new Map();
    for (const occ of confirmations || []) {
      if (mealFilter !== 'all' && occ.meal_type !== mealFilter) continue;
      if (!matchesStatusFilter(occ, statusFilter)) continue;
      const d = occ.scheduled_date;
      if (!d) continue;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(occ);
    }
    for (const list of map.values()) {
      list.sort((a, b) =>
        String(a.preferred_time || '').localeCompare(String(b.preferred_time || ''))
      );
    }
    return map;
  }, [confirmations, mealFilter, statusFilter]);

  function resolveFood(occ) {
    return occ?.food_item || (occ?.food_item_id ? getCatalogueItemById(occ.food_item_id) : null);
  }

  function handlePrev() {
    const delta = viewMode === 'day' ? -1 : viewMode === 'week' ? -7 : -30;
    const next = addDaysToDateStr(anchorDate, delta);
    setAnchorDate(next);
    if (viewMode === 'day') setSelectedDate(next);
  }

  function handleNext() {
    const delta = viewMode === 'day' ? 1 : viewMode === 'week' ? 7 : 30;
    const next = addDaysToDateStr(anchorDate, delta);
    setAnchorDate(next);
    if (viewMode === 'day') setSelectedDate(next);
  }

  function handleToday() {
    setAnchorDate(todayIst);
    setSelectedDate(todayIst);
  }

  function handleSelectDay(dateStr) {
    setSelectedDate(dateStr);
    if (viewMode === 'day') {
      setAnchorDate(dateStr);
    }
  }

  async function runAction(id, fn) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId('');
    }
  }

  const activeDayMeals = filteredByDate.get(selectedDate) || [];
  const lunchMeals = activeDayMeals.filter((m) => m.meal_type !== 'dinner');
  const dinnerMeals = activeDayMeals.filter((m) => m.meal_type === 'dinner');
  const selectedHoliday = getHolidayForDate(selectedDate);

  const visiblePeriodMealCount = useMemo(() => {
    const dates =
      viewMode === 'day'
        ? [selectedDate]
        : viewMode === 'week'
        ? weekDates
        : monthCells.filter(Boolean);
    return dates.reduce((sum, d) => sum + (filteredByDate.get(d)?.length || 0), 0);
  }, [viewMode, selectedDate, weekDates, monthCells, filteredByDate]);

  return (
    <div id="meal-calendar" className="space-y-5">
      {/* Header Controls Card */}
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Date Range + Nav */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-savor-border bg-savor-surface p-0.5">
              <button
                type="button"
                aria-label="Previous period"
                onClick={handlePrev}
                className="grid h-8 w-8 place-items-center rounded-lg text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleToday}
                className="h-8 rounded-lg px-3 text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={handleNext}
                className="grid h-8 w-8 place-items-center rounded-lg text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <h2 className="text-base font-bold text-savor-fg tabular-nums sm:text-lg">
              {formatRangeLabel(viewMode, viewMode === 'day' ? selectedDate : anchorDate, weekDates)}
            </h2>
          </div>

          {/* Primary Day / Week / Month Switcher */}
          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="inline-flex w-fit items-center rounded-xl border border-savor-border bg-savor-mutedBg p-1"
          >
            {[
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
            ].map((mode) => {
              const active = viewMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setViewMode(mode.id);
                    if (mode.id === 'day') setAnchorDate(selectedDate);
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-savor-surface text-savor-primary shadow-sm'
                      : 'text-savor-secondary hover:text-savor-fg'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Combinable Meal Slot & Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-savor-border pt-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All meals' },
              { id: 'lunch', label: 'Lunch' },
              { id: 'dinner', label: 'Dinner' },
            ].map((pill) => {
              const active = mealFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMealFilter(pill.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}

            <span className="mx-1 h-4 w-px bg-savor-border" aria-hidden="true" />

            {[
              { id: 'all', label: 'All statuses' },
              { id: 'confirmed', label: 'Confirmed' },
              { id: 'pending', label: 'Pending' },
              { id: 'skipped', label: 'Skipped' },
            ].map((pill) => {
              const active = statusFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(pill.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                setMealFilter('all');
                setStatusFilter('all');
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-savor-primary hover:bg-savor-softBg"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </Card>

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="space-y-5">
          {/* Horizontal 7-Day Tappable Date Ribbon */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {weekDates.map((d) => {
              const dt = parseDateUtc(d);
              const dayNum = dt.getUTCDate();
              const dayShort = WEEKDAY_SHORT[dt.getUTCDay()];
              const isToday = d === todayIst;
              const isSelected = d === selectedDate;
              const dayAllMeals = allByDate.get(d) || [];

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleSelectDay(d)}
                  aria-pressed={isSelected}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 transition-colors sm:py-3 ${
                    isSelected
                      ? 'border-savor-primary bg-savor-softBg text-savor-softFg shadow-sm'
                      : isToday
                      ? 'border-savor-softBorder bg-savor-softBg/40 text-savor-fg hover:bg-savor-softBg/70'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wide">
                    {dayShort}
                  </span>
                  <span className="text-base font-bold tabular-nums leading-none text-savor-fg sm:text-lg">
                    {dayNum}
                  </span>
                  <span className="flex h-2 items-center gap-0.5" aria-hidden="true">
                    {dayAllMeals.slice(0, 3).map((m) => (
                      <span
                        key={m.id}
                        className={`h-1.5 w-1.5 rounded-full ${getStatusDotClass(m.status)}`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedHoliday && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-savor-warningBorder bg-savor-warningBg px-3 py-1 text-xs font-semibold text-savor-warningFg">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Holiday · {selectedHoliday.name}</span>
            </div>
          )}

          {filtersActive && activeDayMeals.length === 0 ? (
            <Card className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm font-semibold text-savor-fg">
                No {statusFilter !== 'all' ? `${statusFilter} ` : ''}
                {mealFilter !== 'all' ? `${mealFilter} ` : ''}meals on this day
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMealFilter('all');
                  setStatusFilter('all');
                }}
              >
                Show all meals
              </Button>
            </Card>
          ) : (
            <div className="space-y-5">
              {/* Lunch Section */}
              {(mealFilter === 'all' || mealFilter === 'lunch') && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-savor-secondary">
                    <Sun className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                    <span>Lunch</span>
                  </div>
                  {lunchMeals.length === 0 ? (
                    <Card className="flex items-center justify-between gap-3 border-dashed p-4">
                      <span className="text-xs font-medium text-savor-muted">
                        No lunch scheduled
                      </span>
                      <Link
                        to="/create-schedule"
                        className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add meal
                      </Link>
                    </Card>
                  ) : (
                    lunchMeals.map((occ) => (
                      <MealActionCard
                        key={occ.id}
                        occ={occ}
                        food={resolveFood(occ)}
                        busyId={busyId}
                        todayIst={todayIst}
                        onConfirm={(id) => runAction(id, () => confirmOrder(id))}
                        onSkip={(id) => runAction(id, () => skipOrder(id))}
                        onUnskip={(id) => runAction(id, () => unskipOrder(id))}
                        onOpenReschedule={setRescheduleTarget}
                        onOpenSwap={setSwapTarget}
                      />
                    ))
                  )}
                </section>
              )}

              {/* Dinner Section */}
              {(mealFilter === 'all' || mealFilter === 'dinner') && (
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-savor-secondary">
                    <Moon className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                    <span>Dinner</span>
                  </div>
                  {dinnerMeals.length === 0 ? (
                    <Card className="flex items-center justify-between gap-3 border-dashed p-4">
                      <span className="text-xs font-medium text-savor-muted">
                        No dinner scheduled
                      </span>
                      <Link
                        to="/create-schedule"
                        className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add meal
                      </Link>
                    </Card>
                  ) : (
                    dinnerMeals.map((occ) => (
                      <MealActionCard
                        key={occ.id}
                        occ={occ}
                        food={resolveFood(occ)}
                        busyId={busyId}
                        todayIst={todayIst}
                        onConfirm={(id) => runAction(id, () => confirmOrder(id))}
                        onSkip={(id) => runAction(id, () => skipOrder(id))}
                        onUnskip={(id) => runAction(id, () => unskipOrder(id))}
                        onOpenReschedule={setRescheduleTarget}
                        onOpenSwap={setSwapTarget}
                      />
                    ))
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="space-y-5">
          {filtersActive && visiblePeriodMealCount === 0 ? (
            <Card className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm font-semibold text-savor-fg">
                No {statusFilter !== 'all' ? `${statusFilter} ` : ''}
                {mealFilter !== 'all' ? `${mealFilter} ` : ''}meals this week
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMealFilter('all');
                  setStatusFilter('all');
                }}
              >
                Show all meals
              </Button>
            </Card>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
              {weekDates.map((d) => {
                const dt = parseDateUtc(d);
                const dayNum = dt.getUTCDate();
                const dayShort = WEEKDAY_SHORT[dt.getUTCDay()];
                const isToday = d === todayIst;
                const isSelected = d === selectedDate;
                const meals = filteredByDate.get(d) || [];
                const holiday = getHolidayForDate(d);

                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleSelectDay(d)}
                    className={`flex min-h-[132px] min-w-0 flex-col rounded-2xl border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-savor-primary bg-savor-surface shadow-sm ring-1 ring-savor-primary/30'
                        : isToday
                        ? 'border-savor-softBorder bg-savor-softBg/45 hover:bg-savor-softBg/70'
                        : 'border-savor-border bg-savor-surface hover:border-savor-softBorder hover:bg-savor-subtle'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                        {dayShort}
                      </span>
                      <span
                        className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                          isToday
                            ? 'bg-savor-primary text-savor-inverse'
                            : 'text-savor-fg'
                        }`}
                      >
                        {dayNum}
                      </span>
                    </div>

                    {holiday && (
                      <div className="mb-1.5 truncate rounded-md bg-savor-warningBg px-1.5 py-0.5 text-[11px] font-semibold text-savor-warningFg">
                        {holiday.name}
                      </div>
                    )}

                    <div className="flex flex-1 flex-col gap-1.5">
                      {meals.length === 0 ? (
                        <span className="text-xs text-savor-muted">No meals</span>
                      ) : (
                        meals.slice(0, 2).map((occ) => {
                          const food = resolveFood(occ);
                          return (
                            <div
                              key={occ.id}
                              className="flex min-w-0 items-center gap-1.5 rounded-xl border border-savor-border bg-savor-subtle p-1.5"
                            >
                              <DishPhoto
                                dish={food || occ.schedule_title}
                                className="h-6 w-6 shrink-0 rounded-md"
                              />
                              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-savor-fg">
                                {getShortDishName(food?.name || occ.schedule_title)}
                              </span>
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${getStatusDotClass(
                                  occ.status
                                )}`}
                                aria-hidden="true"
                              />
                            </div>
                          );
                        })
                      )}
                      {meals.length > 2 && (
                        <span className="text-[11px] font-semibold text-savor-primary tabular-nums">
                          +{meals.length - 2} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Photo-First Selected Day Panel */}
          <Card className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-savor-fg tabular-nums">
                  {formatFriendlyDate(selectedDate)}
                </h3>
                {selectedDate === todayIst && (
                  <span className="rounded-full bg-savor-softBg px-2.5 py-0.5 text-xs font-semibold text-savor-softFg">
                    Today
                  </span>
                )}
                {selectedHoliday && (
                  <span className="rounded-full bg-savor-warningBg px-2.5 py-0.5 text-xs font-semibold text-savor-warningFg">
                    {selectedHoliday.name}
                  </span>
                )}
              </div>
              <span className="text-xs font-medium text-savor-secondary tabular-nums">
                {activeDayMeals.length}{' '}
                {activeDayMeals.length === 1 ? 'meal' : 'meals'}
              </span>
            </div>

            {activeDayMeals.length === 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-savor-border bg-savor-subtle px-4 py-4">
                <span className="text-xs font-medium text-savor-muted">
                  Nothing lined up for this day.
                </span>
                <Link
                  to="/create-schedule"
                  className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add meal
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {activeDayMeals.map((occ) => (
                  <MealActionCard
                    key={occ.id}
                    occ={occ}
                    food={resolveFood(occ)}
                    busyId={busyId}
                    todayIst={todayIst}
                    onConfirm={(id) => runAction(id, () => confirmOrder(id))}
                    onSkip={(id) => runAction(id, () => skipOrder(id))}
                    onUnskip={(id) => runAction(id, () => unskipOrder(id))}
                    onOpenReschedule={setRescheduleTarget}
                    onOpenSwap={setSwapTarget}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="space-y-4">
          <Card className="p-3 sm:p-4">
            <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-savor-muted">
              {WEEKDAY_SHORT.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((d, idx) => {
                if (!d) return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
                const dayNum = Number(d.slice(8, 10));
                const isToday = d === todayIst;
                const isSelected = d === selectedDate;
                const meals = filteredByDate.get(d) || [];
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleSelectDay(d)}
                    className={`flex h-14 flex-col items-center justify-between rounded-xl border p-1.5 transition-colors sm:h-16 ${
                      isSelected
                        ? 'border-savor-primary bg-savor-softBg'
                        : isToday
                        ? 'border-savor-softBorder bg-savor-softBg/40'
                        : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                    }`}
                  >
                    <span className="text-xs font-bold tabular-nums text-savor-fg">
                      {dayNum}
                    </span>
                    <span className="flex items-center gap-0.5">
                      {meals.slice(0, 3).map((m) => (
                        <span
                          key={m.id}
                          className={`h-1.5 w-1.5 rounded-full ${getStatusDotClass(m.status)}`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="space-y-3 p-4 sm:p-5">
            <h3 className="text-base font-bold text-savor-fg tabular-nums">
              {formatFriendlyDate(selectedDate)}
            </h3>
            {activeDayMeals.length === 0 ? (
              <p className="text-xs text-savor-muted">No matching meals on this day.</p>
            ) : (
              activeDayMeals.map((occ) => (
                <MealActionCard
                  key={occ.id}
                  occ={occ}
                  food={resolveFood(occ)}
                  busyId={busyId}
                  todayIst={todayIst}
                  onConfirm={(id) => runAction(id, () => confirmOrder(id))}
                  onSkip={(id) => runAction(id, () => skipOrder(id))}
                  onUnskip={(id) => runAction(id, () => unskipOrder(id))}
                  onOpenReschedule={setRescheduleTarget}
                  onOpenSwap={setSwapTarget}
                />
              ))
            )}
          </Card>
        </div>
      )}

      {/* Reschedule Meal Modal */}
      <RescheduleMealModal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        occurrence={rescheduleTarget}
        food={rescheduleTarget ? resolveFood(rescheduleTarget) : null}
        onConfirmReschedule={async ({ occurrenceId, date, time, mealType, dishName }) => {
          await rescheduleOrder(occurrenceId, { date, time, mealType, dishName });
          setSelectedDate(date);
          setAnchorDate(date);
        }}
      />

      {/* Swap Dish Modal */}
      <SwapDishModal
        open={Boolean(swapTarget)}
        onClose={() => setSwapTarget(null)}
        currentDish={swapTarget ? resolveFood(swapTarget) : null}
        catalogueItems={catalogueItems}
        mealType={swapTarget?.meal_type}
        budgetCap={swapTarget?.ai_budget || aiPreferences.dailyBudget}
        dietaryType={aiPreferences.dietaryType}
        busy={swapping}
        onPickDish={async (dish) => {
          if (!swapTarget) return;
          setSwapping(true);
          try {
            await regenerateOccurrence(swapTarget.id, {
              preferredFoodItemId: dish.id,
            });
            setSwapTarget(null);
          } finally {
            setSwapping(false);
          }
        }}
        onSurpriseMe={async () => {
          if (!swapTarget) return;
          setSwapping(true);
          try {
            await regenerateOccurrence(swapTarget.id);
            setSwapTarget(null);
          } finally {
            setSwapping(false);
          }
        }}
      />
    </div>
  );
}
