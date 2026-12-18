import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarCheck,
  CalendarOff,
  Check,
  Clock,
  Info,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE, WEEKDAYS } from '../utils/constants.js';
import { getTodayIstDateStr } from '../utils/istDate.js';
import {
  computeSchedulePreview,
  detectFrontendScheduleConflicts,
  isTimeInMealWindow,
  MEAL_TIME_BOUNDS,
} from '../utils/schedulePreview.js';
import { ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { FieldLabel, SelectInput, TextInput } from '../components/ui/Input.jsx';

const TIMEZONES = [
  { id: 'Asia/Kolkata', label: 'IST (Asia/Kolkata)' },
  { id: 'Asia/Singapore', label: 'SGT (Asia/Singapore)' },
  { id: 'UTC', label: 'UTC' },
  { id: 'Europe/London', label: 'GMT/BST (Europe/London)' },
  { id: 'America/New_York', label: 'EST/EDT (America/New_York)' },
];

// Mon -> Sun display order for weekday chips
const ORDERED_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map((id) =>
  WEEKDAYS.find((w) => w.id === id)
);

const WEEKDAY_PRESETS = [
  { id: 'weekdays', label: 'Weekdays (Mon–Fri)', days: [1, 2, 3, 4, 5] },
  { id: 'weekends', label: 'Weekends (Sat–Sun)', days: [0, 6] },
  { id: 'everyday', label: 'Every Day (Mon–Sun)', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'mwf', label: 'MWF', days: [1, 3, 5] },
];

function sameDaySet(a = [], b = []) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((d) => setA.has(d));
}

export default function CreateSchedulePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const duplicateId = searchParams.get('duplicate');
  const preselectedWeekdayParam = searchParams.get('weekday');
  const preselectedDateParam = searchParams.get('date');

  const todayIst = useMemo(() => getTodayIstDateStr(), []);

  const {
    schedules,
    schedulesLoading,
    schedulesError,
    refreshSchedules,
    createSchedule,
    updateSchedule,
    selectedFixedFoodId,
    setSelectedFixedFoodId,
    catalogueItems,
    getCatalogueItemById,
    catalogueLoading,
    catalogueError,
    refreshCatalogue,
    aiPreferences,
    showToast,
  } = useMealPlanner();

  const sourceId = editId || duplicateId;
  const sourceSchedule = sourceId ? schedules.find((s) => s.id === sourceId) : null;
  const isEditing = Boolean(editId);
  const isDuplicating = Boolean(!editId && duplicateId);

  const [title, setTitle] = useState('Weekday Hostel Lunch');
  const [mealType, setMealType] = useState('lunch');
  const [preferredTime, setPreferredTime] = useState('13:00');
  const [startDate, setStartDate] = useState(() => preselectedDateParam || todayIst);
  const [noEndDate, setNoEndDate] = useState(true);
  const [endDate, setEndDate] = useState('');
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);
  const [selectionMode, setSelectionMode] = useState('fixed');
  const [restaurantFilter, setRestaurantFilter] = useState('all');
  const [aiBudgetInput, setAiBudgetInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [skippedDates, setSkippedDates] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (sourceSchedule) {
      setTitle(
        isDuplicating
          ? `${sourceSchedule.title} (Copy)`
          : sourceSchedule.title || ''
      );
      setMealType(sourceSchedule.mealType || 'lunch');
      setPreferredTime(sourceSchedule.preferredTime || '13:00');
      setStartDate(
        isDuplicating
          ? todayIst
          : sourceSchedule.startDate || todayIst
      );
      const hasEnd = Boolean(sourceSchedule.endDate);
      setNoEndDate(!hasEnd);
      setEndDate(
        isDuplicating
          ? ''
          : sourceSchedule.endDate || ''
      );
      setWeekdays(sourceSchedule.weekdays || [1, 2, 3, 4, 5]);
      setSelectionMode(sourceSchedule.selectionMode || 'fixed');
      setAiBudgetInput(
        sourceSchedule.aiBudget ? String(sourceSchedule.aiBudget) : ''
      );
      setPaymentMethod(sourceSchedule.paymentMethod || 'upi');
      setTimezone(sourceSchedule.timezone || 'Asia/Kolkata');
      setSkippedDates(
        isDuplicating ? [] : sourceSchedule.skippedDates || []
      );
      if (sourceSchedule.fixedFoodId) {
        setSelectedFixedFoodId(sourceSchedule.fixedFoodId);
        const matched = getCatalogueItemById(sourceSchedule.fixedFoodId);
        if (matched?.restaurantName) {
          setRestaurantFilter('all');
        }
      }
    } else if (!sourceId) {
      if (preselectedWeekdayParam !== null) {
        const wd = Number(preselectedWeekdayParam);
        if (Number.isInteger(wd) && wd >= 0 && wd <= 6) {
          setWeekdays([wd]);
        }
      }
      if (preselectedDateParam && preselectedDateParam >= todayIst) {
        setStartDate(preselectedDateParam);
      }
    }
  }, [
    sourceId,
    sourceSchedule,
    isDuplicating,
    preselectedWeekdayParam,
    preselectedDateParam,
    todayIst,
    setSelectedFixedFoodId,
    getCatalogueItemById,
  ]);

  const restaurants = useMemo(() => {
    const names = new Set();
    for (const item of catalogueItems) {
      if (item.restaurantName) names.add(item.restaurantName);
    }
    return Array.from(names).sort();
  }, [catalogueItems]);

  const filteredCatalogueDishes = useMemo(() => {
    if (restaurantFilter === 'all') return catalogueItems;
    return catalogueItems.filter((item) => item.restaurantName === restaurantFilter);
  }, [catalogueItems, restaurantFilter]);

  const liveSelectedFood = getCatalogueItemById(selectedFixedFoodId);
  const fallbackScheduleFood =
    !liveSelectedFood &&
    sourceSchedule?.fixedFoodItem &&
    sourceSchedule.fixedFoodId === selectedFixedFoodId
      ? {
          id: sourceSchedule.fixedFoodItem.id,
          name: sourceSchedule.fixedFoodItem.name,
          restaurantName: sourceSchedule.fixedFoodItem.restaurant_name || 'Partner Restaurant',
          price: Number(sourceSchedule.fixedFoodItem.price ?? 0),
          deliveryFee: Number(sourceSchedule.fixedFoodItem.delivery_fee ?? 15),
          platformFee: PLATFORM_FEE,
          totalPayable: Number(sourceSchedule.fixedFoodItem.total_payable ?? 0),
          available:
            Boolean(sourceSchedule.fixedFoodItem.availability_status) &&
            Boolean(sourceSchedule.fixedFoodItem.restaurant_available),
        }
      : null;
  const selectedFood = liveSelectedFood || fallbackScheduleFood;

  const effectiveAiBudget =
    aiBudgetInput !== '' && Number.isFinite(Number(aiBudgetInput))
      ? Number(aiBudgetInput)
      : Number(aiPreferences.dailyBudget || 150);

  const perMealPrice =
    selectionMode === 'fixed'
      ? selectedFood?.totalPayable ?? 0
      : effectiveAiBudget;

  const priceChangedOnEdit =
    isEditing &&
    selectionMode === 'fixed' &&
    sourceSchedule?.savedDishPrice !== null &&
    sourceSchedule?.savedDishPrice !== undefined &&
    selectedFood &&
    selectedFood.id === sourceSchedule.fixedFoodId &&
    Math.abs(selectedFood.totalPayable - sourceSchedule.savedDishPrice) > 0.01;

  const preview = useMemo(
    () =>
      computeSchedulePreview({
        startDate,
        endDate: noEndDate ? null : endDate,
        noEndDate,
        weekdays,
        preferredTime,
        perMealPrice,
        skippedDates,
        occurrences: isEditing ? sourceSchedule?.upcomingOccurrences || [] : [],
      }),
    [
      startDate,
      endDate,
      noEndDate,
      weekdays,
      preferredTime,
      perMealPrice,
      skippedDates,
      isEditing,
      sourceSchedule,
    ]
  );

  const conflicts = useMemo(
    () =>
      detectFrontendScheduleConflicts(
        {
          id: isEditing ? sourceSchedule?.id : null,
          mealType,
          preferredTime,
          weekdays,
          startDate,
          endDate,
          noEndDate,
        },
        schedules
      ),
    [
      isEditing,
      sourceSchedule,
      mealType,
      preferredTime,
      weekdays,
      startDate,
      endDate,
      noEndDate,
      schedules,
    ]
  );

  const mealTimeWarning = !isTimeInMealWindow(mealType, preferredTime);
  const dateRangeInvalid = Boolean(!noEndDate && endDate && startDate && endDate < startDate);
  const zeroOccurrencesInRange = Boolean(
    !noEndDate &&
      endDate &&
      !dateRangeInvalid &&
      weekdays.length > 0 &&
      preview.totalOccurrencesCount === 0
  );

  function toggleDay(dayId) {
    setWeekdays((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [...prev, dayId].sort((a, b) => a - b)
    );
  }

  function applyPreset(days) {
    setWeekdays([...days].sort((a, b) => a - b));
    setError('');
  }

  function toggleSkipPreviewDate(dateStr) {
    setSkippedDates((prev) =>
      prev.includes(dateStr)
        ? prev.filter((d) => d !== dateStr)
        : [...prev, dateStr].sort()
    );
  }

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    setError('');

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setError('Please enter a schedule name (at least 2 characters).');
      return;
    }
    if (!startDate) {
      setError('Please choose a start date.');
      return;
    }
    if (!isEditing && startDate < todayIst) {
      setError(`Start date cannot be in the past (today in IST is ${todayIst}).`);
      return;
    }
    if (!noEndDate) {
      if (!endDate) {
        setError('Please choose an end date or enable "No end date (Ongoing)".');
        return;
      }
      if (endDate < startDate) {
        setError('End date must be on or after the start date.');
        return;
      }
    }
    if (weekdays.length === 0) {
      setError('Please select at least one weekday for your schedule.');
      return;
    }
    if (zeroOccurrencesInRange) {
      setError(
        'No scheduled weekdays match between your Start Date and End Date. Adjust the dates or weekdays.'
      );
      return;
    }
    if (conflicts.length > 0) {
      setError(conflicts[0].message);
      return;
    }
    if (selectionMode === 'fixed') {
      if (catalogueLoading) {
        setError('Please wait for the live food catalogue to finish loading.');
        return;
      }
      if (!selectedFood) {
        setError('Please choose a dish from the live catalogue.');
        return;
      }
      if (!selectedFood.available) {
        setError(
          `"${selectedFood.name}" is currently unavailable in the live catalogue. Please choose an available dish.`
        );
        return;
      }
    } else if (aiBudgetInput !== '' && (!Number.isFinite(Number(aiBudgetInput)) || Number(aiBudgetInput) < 50)) {
      setError('Custom AI meal budget must be at least ₹50.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: trimmedTitle,
        mealType,
        preferredTime,
        weekdays,
        selectionMode,
        fixedFoodId: selectionMode === 'fixed' ? selectedFixedFoodId : null,
        aiBudget:
          selectionMode === 'ai' && aiBudgetInput !== ''
            ? Number(aiBudgetInput)
            : null,
        paymentMethod,
        timezone,
        startDate,
        noEndDate,
        endDate: noEndDate ? null : endDate,
        skippedDates,
      };
      if (isEditing && sourceSchedule) {
        await updateSchedule(sourceSchedule.id, payload);
      } else {
        await createSchedule(payload);
      }
      navigate('/');
    } catch (err) {
      const msg = err.message || 'Failed to save schedule';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  const selectedDayLabels = ORDERED_WEEKDAYS.filter((d) => weekdays.includes(d.id))
    .map((d) => d.short)
    .join(', ');

  if (sourceId && schedulesLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
        <LoadingState message="Loading schedule details..." />
      </main>
    );
  }

  if (sourceId && schedulesError) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
        <ErrorState
          title="Could not load schedule"
          description={schedulesError}
          onRetry={refreshSchedules}
        />
      </main>
    );
  }

  if (sourceId && !sourceSchedule) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
        <ErrorState
          title="Schedule not found"
          description="This meal schedule may have been deleted."
          onRetry={() => navigate('/')}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
      <div className="mb-6">
        <div className="savor-eyebrow">
          {isEditing
            ? 'Edit Plan'
            : isDuplicating
            ? 'Duplicate Plan'
            : 'Schedule Builder'}
        </div>
        <h1 className="mt-1 savor-page-title">
          {isEditing
            ? 'Edit Meal Schedule'
            : isDuplicating
            ? 'Duplicate Meal Schedule'
            : 'Create Meal Schedule'}
        </h1>
        <p className="mt-1 text-xs text-savor-secondary sm:text-sm">
          Configure meal timing, date bounds, recurring weekdays, and Fixed or AI Food mode with a
          live IST preview.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card as="form" onSubmit={handleSave} className="space-y-6 p-6 lg:col-span-2">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Live Conflict Banner */}
          {conflicts.length > 0 && (
            <div
              role="alert"
              className="space-y-1.5 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs text-savor-errorFg"
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Schedule Conflict Detected</span>
              </div>
              <ul className="list-disc space-y-1 pl-5">
                {conflicts.map((c, idx) => (
                  <li key={`${c.conflictingScheduleId}-${idx}`}>{c.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Schedule Name */}
          <div>
            <FieldLabel htmlFor="schedule-title">Schedule Name</FieldLabel>
            <TextInput
              id="schedule-title"
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Weekday Office Lunch"
            />
          </div>

          {/* Meal Type, Delivery Time & Timezone */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Meal Type
              </span>
              <div className="grid grid-cols-2 gap-2">
                {['lunch', 'dinner'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setMealType(type);
                      if (!isEditing) {
                        setPreferredTime(MEAL_TIME_BOUNDS[type].defaultTime);
                      }
                    }}
                    className={`h-10 rounded-savor-sm border text-sm font-semibold capitalize transition-colors ${
                      mealType === type
                        ? 'border-savor-primary bg-savor-activeBg text-savor-activeFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="preferred-time">Delivery Time (IST)</FieldLabel>
              <TextInput
                id="preferred-time"
                type="time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="tabular-nums"
              />
              <p className="mt-1 text-xs text-savor-muted tabular-nums">
                Recommended: {MEAL_TIME_BOUNDS[mealType]?.recommended}
              </p>
            </div>

            <div>
              <FieldLabel htmlFor="schedule-timezone">Timezone</FieldLabel>
              <SelectInput
                id="schedule-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.id} value={tz.id}>
                    {tz.label}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          {mealTimeWarning && (
            <div className="flex items-start gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg px-3.5 py-2.5 text-xs text-savor-warningFg">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {preferredTime} is outside the typical {mealType} window (
                {MEAL_TIME_BOUNDS[mealType].recommended}). Double-check that your meal type and
                delivery time match.
              </span>
            </div>
          )}

          {/* Date Range & Ongoing Toggle */}
          <div className="rounded-savor-sm border border-savor-border bg-savor-subtle p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="schedule-start-date">Start Date (IST)</FieldLabel>
                <TextInput
                  id="schedule-start-date"
                  type="date"
                  min={isEditing ? undefined : todayIst}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="schedule-end-date" className="mb-0">
                    End Date
                  </FieldLabel>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-savor-fg">
                    <input
                      type="checkbox"
                      checked={noEndDate}
                      onChange={(e) => {
                        setNoEndDate(e.target.checked);
                        if (e.target.checked) setEndDate('');
                      }}
                      className="h-4 w-4 rounded accent-savor-primary"
                    />
                    <span>No end date (Ongoing)</span>
                  </label>
                </div>

                {noEndDate ? (
                  <div className="flex h-10 items-center rounded-savor-sm border border-dashed border-savor-borderStrong bg-savor-surface px-3.5 text-xs font-medium text-savor-secondary">
                    Runs ongoing until paused or deleted
                  </div>
                ) : (
                  <TextInput
                    id="schedule-end-date"
                    type="date"
                    min={startDate || todayIst}
                    value={endDate}
                    error={dateRangeInvalid}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="tabular-nums"
                  />
                )}
              </div>
            </div>

            {dateRangeInvalid && (
              <p className="mt-2 text-xs font-semibold text-savor-errorFg">
                End date must be on or after the start date.
              </p>
            )}
          </div>

          {/* Weekday Selection + Quick Presets */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Select Weekdays
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_PRESETS.map((preset) => {
                  const active = sameDaySet(weekdays, preset.days);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.days)}
                      className={`rounded-savor-sm px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-savor-primary text-savor-inverse'
                          : 'bg-savor-mutedBg text-savor-secondary hover:bg-savor-hover hover:text-savor-fg'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {ORDERED_WEEKDAYS.map((day) => {
                const selected = weekdays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleDay(day.id)}
                    className={`rounded-savor-sm py-2.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-savor-primary text-savor-inverse shadow-sm'
                        : 'border border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Food Selection Mode */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Food Selection Mode
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSelectionMode('fixed')}
                className={`flex items-start gap-3 rounded-savor border p-4 text-left transition-colors ${
                  selectionMode === 'fixed'
                    ? 'border-savor-primary bg-savor-activeBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <UtensilsCrossed
                  className="mt-0.5 h-5 w-5 shrink-0 text-savor-primary"
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-savor-fg">Fixed Food Mode</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">
                    Pick a restaurant &amp; dish to repeat on every scheduled day.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectionMode('ai')}
                className={`flex items-start gap-3 rounded-savor border p-4 text-left transition-colors ${
                  selectionMode === 'ai'
                    ? 'border-savor-aiFg bg-savor-aiBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <Sparkles
                  className="mt-0.5 h-5 w-5 shrink-0 text-savor-aiFg"
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-savor-fg">AI Food Mode</div>
                  <div className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                    AI selects eligible meals within ₹{effectiveAiBudget} budget &amp; diet.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {selectionMode === 'fixed' ? (
            <div
              className={`space-y-4 rounded-savor border p-4 ${
                selectedFood && !selectedFood.available
                  ? 'border-savor-warningBorder bg-savor-warningBg'
                  : 'border-savor-border bg-savor-subtle'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                  Restaurant &amp; Dish Selection
                </span>
                <Link
                  to="/fixed-food"
                  className="text-xs font-semibold text-savor-primary hover:underline"
                >
                  Browse Full Menu →
                </Link>
              </div>

              {catalogueLoading ? (
                <div className="text-xs text-savor-secondary">Loading live catalogue...</div>
              ) : catalogueError ? (
                <div className="flex items-center gap-2 text-xs text-savor-errorFg">
                  <span>{catalogueError}</span>
                  <button
                    type="button"
                    onClick={refreshCatalogue}
                    className="font-semibold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="restaurant-filter">Filter by Restaurant</FieldLabel>
                    <SelectInput
                      id="restaurant-filter"
                      value={restaurantFilter}
                      onChange={(e) => {
                        const nextRest = e.target.value;
                        setRestaurantFilter(nextRest);
                        if (nextRest !== 'all') {
                          const firstMatch = catalogueItems.find(
                            (i) => i.restaurantName === nextRest && i.available
                          );
                          if (firstMatch) setSelectedFixedFoodId(firstMatch.id);
                        }
                      }}
                    >
                      <option value="all">All Restaurants ({catalogueItems.length} dishes)</option>
                      {restaurants.map((rest) => (
                        <option key={rest} value={rest}>
                          {rest}
                        </option>
                      ))}
                    </SelectInput>
                  </div>

                  <div>
                    <FieldLabel htmlFor="dish-picker">Select Dish</FieldLabel>
                    <SelectInput
                      id="dish-picker"
                      value={selectedFixedFoodId}
                      onChange={(e) => setSelectedFixedFoodId(e.target.value)}
                    >
                      {filteredCatalogueDishes.map((item) => (
                        <option
                          key={item.id}
                          value={item.id}
                          disabled={!item.available}
                        >
                          {item.name} — ₹{item.totalPayable}
                          {!item.available ? ' (Unavailable)' : ''}
                        </option>
                      ))}
                    </SelectInput>
                  </div>
                </div>
              )}

              {priceChangedOnEdit && (
                <div className="flex items-start gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-surface px-3 py-2 text-xs font-semibold text-savor-warningFg tabular-nums">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Price updated: ₹{sourceSchedule.savedDishPrice} → ₹{selectedFood.totalPayable}.
                    Upcoming meals will use the current catalogue price without changing past
                    confirmed orders.
                  </span>
                </div>
              )}

              {selectedFood ? (
                <div className="rounded-savor-sm border border-savor-border bg-savor-surface p-3.5 text-xs tabular-nums">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-bold text-savor-fg">
                        <span>{selectedFood.name}</span>
                        {!selectedFood.available ? (
                          <Badge tone="warning">Unavailable</Badge>
                        ) : (
                          <Badge tone={selectedFood.dietaryType === 'veg' ? 'ai' : 'error'}>
                            {selectedFood.dietaryType === 'veg' ? 'Veg' : 'Non-Veg'}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 text-savor-secondary">
                        {selectedFood.restaurantName}
                      </div>
                    </div>
                    <div className="text-right font-bold text-savor-primary">
                      ₹{selectedFood.totalPayable} / meal
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-savor-border pt-2 text-savor-secondary">
                    <span>Item: ₹{selectedFood.price}</span>
                    <span>Delivery: ₹{selectedFood.deliveryFee}</span>
                    <span>Platform fee: ₹{selectedFood.platformFee}</span>
                  </div>

                  {!selectedFood.available && (
                    <div className="mt-2 font-semibold text-savor-warningFg">
                      This dish or restaurant is currently unavailable. Select another dish to save.
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs font-semibold text-savor-errorFg">
                  No dish selected or dish removed from live catalogue.
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-savor border border-savor-aiBorder bg-savor-aiBg p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-savor-aiFg">
                    AI Food Mode Configuration
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-savor-fg tabular-nums">
                    Diet: {aiPreferences.dietaryType.toUpperCase()} • Default cap ₹
                    {aiPreferences.dailyBudget}
                  </div>
                  <div className="text-xs text-savor-secondary">
                    Cuisines: {aiPreferences.preferredCuisines.join(', ') || 'Any'}
                  </div>
                </div>
                <Link
                  to="/ai-config"
                  className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                >
                  Tune Preferences
                </Link>
              </div>

              <div className="border-t border-savor-aiBorder pt-3">
                <FieldLabel htmlFor="schedule-ai-budget">
                  Optional Per-Meal Budget Cap for This Schedule (₹)
                </FieldLabel>
                <div className="flex flex-wrap items-center gap-2">
                  <TextInput
                    id="schedule-ai-budget"
                    type="number"
                    min={50}
                    placeholder={`Default (₹${aiPreferences.dailyBudget})`}
                    value={aiBudgetInput}
                    onChange={(e) => setAiBudgetInput(e.target.value)}
                    className="w-48 tabular-nums"
                  />
                  <span className="text-xs text-savor-secondary">
                    Leave blank to use your global AI budget (₹{aiPreferences.dailyBudget}).
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* PAYMENT METHOD */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Payment Method
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={paymentMethod === 'upi'}
                onClick={() => setPaymentMethod('upi')}
                className={`flex items-start gap-3 rounded-savor border p-3.5 text-left transition-colors ${
                  paymentMethod === 'upi'
                    ? 'border-savor-primary bg-savor-activeBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <Smartphone
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    paymentMethod === 'upi' ? 'text-savor-primary' : 'text-savor-muted'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-savor-fg">Online Payment</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">
                    Pay digitally for scheduled meals (Demo preference).
                  </div>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={paymentMethod === 'cod'}
                onClick={() => setPaymentMethod('cod')}
                className={`flex items-start gap-3 rounded-savor border p-3.5 text-left transition-colors ${
                  paymentMethod === 'cod'
                    ? 'border-savor-primary bg-savor-activeBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <Banknote
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    paymentMethod === 'cod' ? 'text-savor-primary' : 'text-savor-muted'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-sm font-semibold text-savor-fg">Cash on Delivery</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">
                    Pay when your meal arrives.
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Link to="/" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
              Cancel
            </Link>
            <Button
              type="submit"
              size="md"
              loading={saving}
              disabled={
                conflicts.length > 0 ||
                dateRangeInvalid ||
                zeroOccurrencesInRange ||
                (selectionMode === 'fixed' && (!selectedFood || !selectedFood.available))
              }
            >
              {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
              {saving ? 'Saving...' : isEditing ? 'Update Schedule' : 'Save Schedule'}
            </Button>
          </div>
        </Card>

        {/* Live Schedule Preview Panel */}
        <Card as="aside" className="h-fit space-y-5 p-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-savor-primary">
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              Live Schedule Preview
            </div>
            <h2 className="mt-2 text-lg font-bold text-savor-fg">
              {title.trim() || 'Untitled Schedule'}
            </h2>
            <p className="mt-0.5 text-xs text-savor-secondary tabular-nums">
              <span className="capitalize">{mealType}</span> at {preferredTime} •{' '}
              {selectedDayLabels || 'No days selected'}
            </p>
          </div>

          {/* Cost & Occurrence Estimates */}
          <div className="grid grid-cols-2 gap-2.5 tabular-nums">
            <SubtleCard className="p-3">
              <div className="text-xs text-savor-secondary">Per Meal</div>
              <div className="mt-0.5 text-base font-bold text-savor-fg">
                {selectionMode === 'ai' ? `≤ ₹${perMealPrice}` : `₹${perMealPrice}`}
              </div>
            </SubtleCard>

            <SubtleCard className="p-3">
              <div className="text-xs text-savor-secondary">Est. Weekly</div>
              <div className="mt-0.5 text-base font-bold text-savor-fg">
                ₹{preview.estimatedWeeklyCost.toLocaleString('en-IN')}
              </div>
            </SubtleCard>

            <SubtleCard className="p-3">
              <div className="text-xs text-savor-secondary">
                {preview.isOngoing ? 'Est. Monthly (~4.3 wks)' : 'Est. Monthly (30d)'}
              </div>
              <div className="mt-0.5 text-base font-bold text-savor-primary">
                ₹{preview.estimatedMonthlyCost.toLocaleString('en-IN')}
              </div>
            </SubtleCard>

            <SubtleCard className="p-3">
              <div className="text-xs text-savor-secondary">Occurrences</div>
              <div className="mt-0.5 text-sm font-bold text-savor-fg">
                {preview.isOngoing
                  ? `Ongoing · ${weekdays.length}/wk`
                  : `${preview.totalOccurrencesCount} meals`}
              </div>
            </SubtleCard>
          </div>

          {/* Selected Food Summary */}
          <dl className="space-y-2 border-t border-savor-border pt-4 text-xs tabular-nums">
            <div className="flex justify-between gap-2">
              <dt className="text-savor-secondary">Food Mode</dt>
              <dd className="text-right font-semibold text-savor-fg">
                {selectionMode === 'fixed'
                  ? selectedFood?.name || 'Select a dish'
                  : `AI Selected Meal (≤ ₹${effectiveAiBudget})`}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-savor-secondary">Date Span</dt>
              <dd className="text-right font-semibold text-savor-fg">
                {startDate} → {noEndDate ? 'Ongoing' : endDate || 'Pick end date'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-savor-secondary">Payment</dt>
              <dd className="font-semibold text-savor-fg">
                {paymentMethod === 'cod' ? 'Cash on Delivery' : 'UPI / Online (Demo)'}
              </dd>
            </div>
          </dl>

          {/* Upcoming IST Dates */}
          <div className="border-t border-savor-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="savor-eyebrow">Upcoming IST Dates</span>
              <span className="text-xs text-savor-muted tabular-nums">
                Next {preview.upcomingDates.length}
              </span>
            </div>

            {zeroOccurrencesInRange || preview.upcomingDates.length === 0 ? (
              <div className="rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg p-3 text-xs text-savor-warningFg">
                0 matching occurrences in the selected range. Adjust your weekdays or date range.
              </div>
            ) : (
              <div className="space-y-1.5 tabular-nums">
                {preview.upcomingDates.map((item) => (
                  <div
                    key={item.dateStr}
                    className={`flex items-center justify-between gap-2 rounded-savor-sm border px-3 py-2 text-xs ${
                      item.isSkipped
                        ? 'border-savor-border bg-savor-mutedBg/50 opacity-70'
                        : item.holiday
                        ? 'border-savor-warningBorder bg-savor-warningBg/50'
                        : 'border-savor-border bg-savor-subtle'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-savor-fg">
                        <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        <span>
                          {item.weekdayShort}, {item.dateStr} • {item.preferredTime}
                        </span>
                      </div>
                      {item.holiday && (
                        <div className="mt-0.5 text-xs font-semibold text-savor-warningFg">
                          Holiday: {item.holiday.name}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSkipPreviewDate(item.dateStr)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-savor-sm border border-savor-border bg-savor-surface px-2 py-1 text-xs font-semibold text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
                    >
                      <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.isSkipped ? 'Unskip' : item.holiday ? 'Skip holiday' : 'Skip'}
                    </button>
                  </div>
                ))}

                {preview.remainingInLimitCount > 0 && (
                  <p className="pt-1 text-xs font-medium text-savor-secondary">
                    and {preview.remainingInLimitCount} more scheduled occurrence
                    {preview.remainingInLimitCount === 1 ? '' : 's'}...
                  </p>
                )}
              </div>
            )}
          </div>

          <SubtleCard className="p-3 text-xs leading-relaxed text-savor-secondary">
            Today&apos;s slot is automatically skipped if its confirmation deadline has already
            passed in {timezone}. No order is placed without your confirmation.
          </SubtleCard>
        </Card>
      </div>
    </main>
  );
}
