import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Moon,
  Smartphone,
  Sun,
} from 'lucide-react';
import {
  addMonthsToYearMonth,
  formatMonthYearLabel,
  formatReadableDate,
  getMonthCalendarCells,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
  getYearMonthFromDateStr,
} from '../utils/istDate.js';
import { buildMonthlyMealsMap } from '../utils/monthlyCalendar.js';
import Button from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { ModeBadge, StatusBadge } from './ui/Badge.jsx';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_DOTS = {
  planned: { label: 'Scheduled', dotClass: 'bg-savor-infoFg' },
  pending_confirmation: { label: 'Pending confirmation', dotClass: 'bg-savor-warningFg' },
  confirmed: { label: 'Confirmed', dotClass: 'bg-savor-successFg' },
  skipped: { label: 'Skipped', dotClass: 'bg-savor-muted' },
  expired: { label: 'Missed', dotClass: 'bg-savor-errorFg' },
  unavailable: { label: 'Unavailable', dotClass: 'bg-savor-warningFg' },
};

export default function MonthlyCalendar({ schedules = [], confirmations = [] }) {
  const navigate = useNavigate();
  const todayStr = useMemo(() => getTodayIstDateStr(), []);
  const initialYm = useMemo(() => getYearMonthFromDateStr(todayStr), [todayStr]);

  const [viewYearMonth, setViewYearMonth] = useState(initialYm);
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);

  const cells = useMemo(
    () => getMonthCalendarCells(viewYearMonth.year, viewYearMonth.month),
    [viewYearMonth.year, viewYearMonth.month]
  );

  const mealsByDate = useMemo(
    () => buildMonthlyMealsMap({ cells, schedules, confirmations, todayStr }),
    [cells, schedules, confirmations, todayStr]
  );

  const selectedEntry = mealsByDate[selectedDateStr] || {
    meals: [],
    statuses: [],
    hasMeals: false,
  };
  const selectedMeals = selectedEntry.meals;
  const lunchMeals = selectedMeals.filter((m) => m.meal_type === 'lunch');
  const dinnerMeals = selectedMeals.filter((m) => m.meal_type === 'dinner');
  const selectedWeekday = getWeekdayFromDateStr(selectedDateStr);

  function handlePrevMonth() {
    const nextYm = addMonthsToYearMonth(viewYearMonth.year, viewYearMonth.month, -1);
    setViewYearMonth(nextYm);
    setSelectedDateStr(
      `${nextYm.year}-${String(nextYm.month).padStart(2, '0')}-01`
    );
  }

  function handleNextMonth() {
    const nextYm = addMonthsToYearMonth(viewYearMonth.year, viewYearMonth.month, 1);
    setViewYearMonth(nextYm);
    setSelectedDateStr(
      `${nextYm.year}-${String(nextYm.month).padStart(2, '0')}-01`
    );
  }

  function handleToday() {
    setViewYearMonth(initialYm);
    setSelectedDateStr(todayStr);
  }

  function handleSelectCell(cell) {
    setSelectedDateStr(cell.dateStr);
    if (!cell.isCurrentMonth) {
      setViewYearMonth(getYearMonthFromDateStr(cell.dateStr));
    }
  }

  function renderMealCard(meal) {
    const isAi = meal.selection_mode === 'ai';

    return (
      <div
        key={meal.id}
        className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3 text-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="truncate text-sm font-semibold text-savor-fg">
                {meal.food_item?.name || meal.schedule_title}
              </strong>
              <ModeBadge
                mode={meal.selection_mode}
                label={isAi ? 'AI Food' : 'Fixed Food'}
              />
            </div>

            <div className="mt-0.5 text-xs text-savor-secondary">
              {meal.food_item?.restaurant_name ||
                (isAi ? 'AI recommendation pending generation' : 'Partner Restaurant')}
            </div>
          </div>

          <StatusBadge
            status={meal.status}
            labelOverride={
              meal.status === 'unavailable' ? 'Unavailable — Action Needed' : undefined
            }
          />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-savor-secondary tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            {meal.preferred_time}
          </span>
          <span className="inline-flex items-center gap-1">
            {meal.payment_method === 'cod' ? (
              <>
                <Banknote className="h-4 w-4 text-savor-muted" aria-hidden="true" /> Cash on
                Delivery
              </>
            ) : (
              <>
                <Smartphone className="h-4 w-4 text-savor-muted" aria-hidden="true" /> UPI /
                Online (Demo)
              </>
            )}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-savor-border pt-2 text-xs font-semibold">
          <Link
            to={`/create-schedule?edit=${meal.schedule_id}`}
            className="inline-flex items-center gap-1 text-savor-primary hover:underline"
          >
            Edit Schedule <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {meal.isOccurrence && (
            <Link
              to="/confirmations"
              className="inline-flex items-center gap-1 text-savor-secondary hover:text-savor-fg hover:underline"
            >
              Confirmation Details →
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Monthly meal planning calendar" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="savor-eyebrow">Monthly Calendar</div>
          <h2 className="mt-0.5 savor-section-title">Full Month Meal Overview</h2>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleToday}
          className="text-savor-primary hover:bg-savor-activeBg"
        >
          Today
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Calendar Grid Card */}
        <Card className="p-4 min-[761px]:p-5">
          {/* Month Navigation Header */}
          <div className="mb-3.5 flex items-center justify-between">
            <h3 className="text-sm font-bold text-savor-fg">
              {formatMonthYearLabel(viewYearMonth.year, viewYearMonth.month)}
            </h3>

            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="w-8 px-0"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="w-8 px-0"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-1 text-xs font-semibold uppercase tracking-wide text-savor-muted"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Month Days Grid */}
          <div className="grid grid-cols-7 gap-1 min-[761px]:gap-1.5">
            {cells.map((cell) => {
              const info = mealsByDate[cell.dateStr] || {
                meals: [],
                statuses: [],
                hasMeals: false,
              };
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDateStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => handleSelectCell(cell)}
                  aria-pressed={isSelected}
                  aria-label={`${formatReadableDate(cell.dateStr)}${
                    info.hasMeals ? `, ${info.meals.length} planned` : ', no meals planned'
                  }`}
                  className={`flex min-h-[50px] flex-col items-center justify-between rounded-savor-sm border px-1 py-1.5 transition-colors min-[761px]:min-h-[56px] ${
                    !cell.isCurrentMonth
                      ? 'border-transparent bg-savor-subtle/40 opacity-45 hover:border-savor-border'
                      : isSelected
                      ? 'border-savor-primary bg-savor-activeBg'
                      : isToday
                      ? 'border-savor-primary/60 bg-savor-surface'
                      : 'border-savor-border/80 bg-savor-surface hover:border-savor-primary/40'
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold tabular-nums ${
                      isToday
                        ? 'bg-savor-primary text-savor-inverse'
                        : isSelected
                        ? 'text-savor-activeFg'
                        : 'text-savor-fg'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {/* Status Indicator Dots */}
                  <div className="flex min-h-[8px] items-center justify-center gap-0.5">
                    {info.statuses.length === 0 ? (
                      <span
                        title="No plan"
                        className="h-1.5 w-1.5 rounded-full bg-savor-borderStrong"
                      />
                    ) : (
                      info.statuses.slice(0, 3).map((st) => {
                        const meta = STATUS_DOTS[st] || STATUS_DOTS.planned;
                        return (
                          <span
                            key={st}
                            title={meta.label}
                            className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                          />
                        );
                      })
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Status Legend */}
          <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-savor-border pt-3 text-xs text-savor-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-infoFg" /> Scheduled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-warningFg" /> Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-successFg" /> Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-muted" /> Skipped
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-errorFg" /> Missed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-savor-borderStrong" /> No plan
            </span>
          </div>
        </Card>

        {/* Selected-Date Details Panel */}
        <Card
          as="aside"
          aria-label="Selected date meal details"
          className="flex flex-col justify-between p-4 min-[761px]:p-5"
        >
          <div>
            <div className="flex items-start justify-between gap-2 border-b border-savor-border pb-3">
              <div>
                <div className="savor-eyebrow">Selected Date</div>
                <h3 className="mt-0.5 text-sm font-bold text-savor-fg">
                  {formatReadableDate(selectedDateStr)}
                </h3>
                <div className="text-xs text-savor-secondary tabular-nums">
                  {selectedDateStr} • Asia/Kolkata
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  navigate(`/create-schedule?weekday=${selectedWeekday}&date=${selectedDateStr}`)
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-savor-sm bg-savor-activeBg px-2.5 py-1.5 text-xs font-semibold text-savor-activeFg transition-colors hover:bg-savor-activeBgStrong"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Plan a Meal
              </button>
            </div>

            {selectedMeals.length === 0 ? (
              <div className="mt-5 flex flex-col items-center justify-center rounded-savor-sm border border-dashed border-savor-borderStrong bg-savor-subtle px-4 py-8 text-center">
                <p className="text-xs font-semibold text-savor-fg">
                  No meals planned for this date.
                </p>
                <p className="mt-1 text-xs text-savor-secondary">
                  Create a Fixed Food or AI Food routine for this weekday.
                </p>
                <Button
                  size="sm"
                  onClick={() =>
                    navigate(
                      `/create-schedule?weekday=${selectedWeekday}&date=${selectedDateStr}`
                    )
                  }
                  className="mt-4"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                  Plan a Meal
                </Button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {lunchMeals.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-secondary">
                      <Sun className="h-4 w-4 text-savor-primary" aria-hidden="true" /> Lunch
                    </div>
                    <div className="space-y-2">{lunchMeals.map(renderMealCard)}</div>
                  </div>
                )}

                {dinnerMeals.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-secondary">
                      <Moon className="h-4 w-4 text-savor-secondary" aria-hidden="true" /> Dinner
                    </div>
                    <div className="space-y-2">{dinnerMeals.map(renderMealCard)}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </section>
  );
}
