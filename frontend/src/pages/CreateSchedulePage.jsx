import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarCheck,
  CalendarOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  GraduationCap,
  Info,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  Wand2,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { fetchPersonalizedRecommendationsApi } from '../services/aiService.js';
import {
  DIETARY_OPTIONS,
  PLATFORM_FEE,
  SPICE_LEVEL_OPTIONS,
  WEEKDAYS,
} from '../utils/constants.js';
import { addDaysToDateStr, formatTime12h, getTodayIstDateStr } from '../utils/istDate.js';
import {
  computeSchedulePreview,
  detectFrontendScheduleConflicts,
  findNextFreeSlot,
  isTimeInMealWindow,
  MEAL_TIME_BOUNDS,
  pickSmartInitialSlot,
} from '../utils/schedulePreview.js';
import { ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import SmoothArrow from '../components/ui/SmoothArrow.jsx';
import { FieldLabel, SelectInput, TextInput } from '../components/ui/Input.jsx';

// Mon -> Sun display order for weekday chips
const ORDERED_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map((id) =>
  WEEKDAYS.find((w) => w.id === id)
);

const WEEKDAY_PRESETS = [
  { id: 'weekdays', label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { id: 'weekends', label: 'Weekends', days: [0, 6] },
  { id: 'everyday', label: 'Every Day', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'mwf', label: 'MWF', days: [1, 3, 5] },
];

const COLLEGE_STUDENT_PRESETS = [
  {
    id: 'weekday-class-lunch',
    label: 'Weekday Class Lunch',
    title: 'Weekday Class Lunch',
    mealType: 'lunch',
    preferredTime: '13:00',
    weekdays: [1, 2, 3, 4, 5],
    selectionMode: 'fixed',
    aiBudget: '',
    durationDays: null,
  },
  {
    id: 'hostel-mess-skip',
    label: 'Hostel Mess-Skip',
    title: 'Hostel Mess-Skip Variety',
    mealType: 'lunch',
    preferredTime: '13:30',
    weekdays: [3, 5, 0],
    selectionMode: 'ai',
    aiBudget: '130',
    durationDays: null,
  },
  {
    id: 'late-night-study',
    label: 'Late-Night Study',
    title: 'Late-Night Study Fuel',
    mealType: 'dinner',
    preferredTime: '22:00',
    weekdays: [1, 2, 3, 4],
    selectionMode: 'ai',
    aiBudget: '140',
    durationDays: null,
  },
  {
    id: 'exam-week-autopilot',
    label: 'Exam Week Autopilot',
    title: 'Exam Week Dinner Autopilot',
    mealType: 'dinner',
    preferredTime: '20:00',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    selectionMode: 'ai',
    aiBudget: '150',
    durationDays: 7,
  },
];

const SHORT_DATE_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatShortDate(dateStr) {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateStr;
  return `${SHORT_DATE_MONTHS[parts[1] - 1]} ${parts[2]}`;
}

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
  const preselectedDishId = searchParams.get('dish');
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
    updateAiPreferences,
    showToast,
  } = useMealPlanner();

  const [quickPrefSaving, setQuickPrefSaving] = useState(false);
  const [aiPreviewDishes, setAiPreviewDishes] = useState([]);
  const [showAllPreviewDates, setShowAllPreviewDates] = useState(false);
  const smartInitAppliedRef = useRef(false);

  const sourceId = editId || duplicateId;
  const sourceSchedule = sourceId ? schedules.find((s) => s.id === sourceId) : null;
  const isEditing = Boolean(editId);
  const isDuplicating = Boolean(!editId && duplicateId);

  const [title, setTitle] = useState('');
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
  const [campusBatch, setCampusBatch] = useState(true);
  const [autoConfirm, setAutoConfirm] = useState(false);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [skippedDates, setSkippedDates] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Populate Edit / Duplicate fields OR pick a calm conflict-free default slot on fresh Create load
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
      setEndDate(isDuplicating ? '' : sourceSchedule.endDate || '');
      setWeekdays(sourceSchedule.weekdays || [1, 2, 3, 4, 5]);
      setSelectionMode(sourceSchedule.selectionMode || 'fixed');
      setAiBudgetInput(
        sourceSchedule.aiBudget ? String(sourceSchedule.aiBudget) : ''
      );
      setPaymentMethod(sourceSchedule.paymentMethod || 'upi');
      setCampusBatch(Boolean(sourceSchedule.campusBatch));
      setAutoConfirm(Boolean(sourceSchedule.autoConfirm));
      setTimezone(sourceSchedule.timezone || 'Asia/Kolkata');
      setSkippedDates(isDuplicating ? [] : sourceSchedule.skippedDates || []);
      if (sourceSchedule.fixedFoodId) {
        setSelectedFixedFoodId(sourceSchedule.fixedFoodId);
        setRestaurantFilter('all');
      }
      return;
    }

    if (sourceId || schedulesLoading || smartInitAppliedRef.current) return;

    smartInitAppliedRef.current = true;
    const validPreselectedDate =
      preselectedDateParam && preselectedDateParam >= todayIst
        ? preselectedDateParam
        : todayIst;
    if (preselectedDateParam && preselectedDateParam >= todayIst) {
      setStartDate(preselectedDateParam);
    }

    let weekdaysOverride = null;
    if (preselectedWeekdayParam !== null) {
      const wd = Number(preselectedWeekdayParam);
      if (Number.isInteger(wd) && wd >= 0 && wd <= 6) {
        weekdaysOverride = [wd];
      }
    }

    if (preselectedDishId) {
      setSelectedFixedFoodId(preselectedDishId);
      setSelectionMode('fixed');
    }

    const smartSlot = pickSmartInitialSlot(schedules, {
      startDate: validPreselectedDate,
      weekdaysOverride,
    });
    setMealType(smartSlot.mealType);
    setPreferredTime(smartSlot.preferredTime);
    setWeekdays(smartSlot.weekdays);
  }, [
    sourceId,
    sourceSchedule,
    isDuplicating,
    schedules,
    schedulesLoading,
    preselectedDishId,
    preselectedWeekdayParam,
    preselectedDateParam,
    todayIst,
    setSelectedFixedFoodId,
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

  useEffect(() => {
    if (selectionMode !== 'ai') return;
    let cancelled = false;
    fetchPersonalizedRecommendationsApi({
      mealType,
      limit: 3,
      dietaryType: aiPreferences.dietaryType,
      spiceLevel: aiPreferences.spiceLevel || 'medium',
      nutritionFocus: aiPreferences.nutritionFocus || 'balanced',
      maxBudget: effectiveAiBudget,
    })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.recommendations)) {
          setAiPreviewDishes(res.recommendations);
        }
      })
      .catch(() => {
        if (!cancelled) setAiPreviewDishes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectionMode,
    mealType,
    aiPreferences.dietaryType,
    aiPreferences.spiceLevel,
    aiPreferences.nutritionFocus,
    effectiveAiBudget,
  ]);

  const perMealDeliverySavings =
    campusBatch && selectionMode === 'fixed' && selectedFood
      ? Number(selectedFood.deliveryFee ?? 15)
      : campusBatch && selectionMode === 'ai'
      ? 15
      : 0;

  const perMealPrice =
    selectionMode === 'fixed'
      ? Math.max(0, Number(selectedFood?.totalPayable ?? 0) - perMealDeliverySavings)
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
        previewLimit: 8,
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

  const nextFreeSlot = useMemo(() => {
    if (conflicts.length === 0) return null;
    return findNextFreeSlot(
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
    );
  }, [
    conflicts.length,
    isEditing,
    sourceSchedule,
    mealType,
    preferredTime,
    weekdays,
    startDate,
    endDate,
    noEndDate,
    schedules,
  ]);

  const conflictRuleText = useMemo(() => {
    const hasProximity = conflicts.some((c) => c.type === 'lunch_dinner_overlap');
    return hasProximity
      ? 'Keep schedules at least 60 min apart (2 hrs between Lunch and Dinner).'
      : 'Schedules need to be at least 60 minutes apart.';
  }, [conflicts]);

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
    setError('');
  }

  function applyPreset(days) {
    setWeekdays([...days].sort((a, b) => a - b));
    setError('');
  }

  function applyNextFreeSlot() {
    if (!nextFreeSlot) return;
    setMealType(nextFreeSlot.mealType);
    setPreferredTime(nextFreeSlot.preferredTime);
    setError('');
    showToast(
      `Moved to next free slot: ${nextFreeSlot.mealType} at ${nextFreeSlot.preferredTime} IST`,
      'info'
    );
  }

  function applyCollegePreset(preset) {
    const existingTitles = new Set(
      schedules.map((s) => String(s.title || '').trim().toLowerCase())
    );
    const nextTitle = existingTitles.has(preset.title.toLowerCase())
      ? `${preset.title} (${weekdays.length}d)`
      : preset.title;
    const boundedEnd = preset.durationDays
      ? addDaysToDateStr(startDate || todayIst, preset.durationDays)
      : '';

    const candidate = {
      id: isEditing ? sourceSchedule?.id : null,
      mealType: preset.mealType,
      preferredTime: preset.preferredTime,
      weekdays: preset.weekdays,
      startDate: startDate || todayIst,
      endDate: boundedEnd || null,
      noEndDate: !boundedEnd,
    };
    const presetConflicts = detectFrontendScheduleConflicts(candidate, schedules);
    let resolvedMealType = preset.mealType;
    let resolvedTime = preset.preferredTime;
    if (presetConflicts.length > 0) {
      const free = findNextFreeSlot(candidate, schedules);
      if (free) {
        resolvedMealType = free.mealType;
        resolvedTime = free.preferredTime;
      }
    }

    setTitle(nextTitle);
    setMealType(resolvedMealType);
    setPreferredTime(resolvedTime);
    setWeekdays(preset.weekdays);
    setSelectionMode(preset.selectionMode);
    setAiBudgetInput(preset.aiBudget || '');
    if (boundedEnd) {
      setNoEndDate(false);
      setEndDate(boundedEnd);
    } else {
      setNoEndDate(true);
      setEndDate('');
    }
    setCampusBatch(true);
    setError('');
    showToast(
      `Loaded "${preset.label}" · Campus Batch ₹0 delivery active`,
      'success'
    );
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
      setError(`${conflicts[0].message}. ${conflictRuleText}`);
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
          `"${selectedFood.name}" is currently unavailable. Please choose another dish.`
        );
        return;
      }
    } else if (
      aiBudgetInput !== '' &&
      (!Number.isFinite(Number(aiBudgetInput)) || Number(aiBudgetInput) < 50)
    ) {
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
        campusBatch,
        auto_confirm: autoConfirm,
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

  const visiblePreviewDates = showAllPreviewDates
    ? preview.upcomingDates
    : preview.upcomingDates.slice(0, 3);
  const hiddenDatesCount = Math.max(0, preview.upcomingDates.length - 3);

  const previewTitle =
    title.trim() || `New ${mealType === 'dinner' ? 'Dinner' : 'Lunch'} Schedule`;

  if (sourceId && schedulesLoading) {
    return (
      <main className="w-full min-w-0 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <LoadingState message="Loading schedule details..." />
      </main>
    );
  }

  if (sourceId && schedulesError) {
    return (
      <main className="w-full min-w-0 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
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
      <main className="w-full min-w-0 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <ErrorState
          title="Schedule not found"
          description="This meal schedule may have been deleted."
          onRetry={() => navigate('/')}
        />
      </main>
    );
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div>
        <h1 className="savor-page-title">
          {isEditing
            ? 'Edit Schedule'
            : isDuplicating
            ? 'Duplicate Schedule'
            : 'New Schedule'}
        </h1>
        <p className="mt-1 text-sm text-savor-secondary">
          Pick timing, days, and a meal mode.
        </p>
      </div>

      {/* Spacious 2-column layout (global right rail hidden on this route) */}
      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(290px,1fr)] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card as="form" onSubmit={handleSave} className="min-w-0 space-y-7 p-5 sm:p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Calm, Actionable Conflict Card (only rendered when a real overlap exists) */}
          {conflicts.length > 0 && (
            <div
              role="alert"
              data-testid="conflict-card"
              className="space-y-3 rounded-savor border border-savor-warningBorder bg-savor-warningBg p-4 text-xs text-savor-warningFg"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-savor-fg">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 text-savor-warningFg"
                      aria-hidden="true"
                    />
                    <span>
                      Time overlaps with {conflicts.length} schedule
                      {conflicts.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="text-xs text-savor-warningFg">{conflictRuleText}</p>
                </div>

                {nextFreeSlot && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={applyNextFreeSlot}
                    className="shrink-0 bg-savor-surface"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                    Use next free slot
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {conflicts.map((c) => (
                  <span
                    key={`${c.type}:${c.conflictingScheduleId}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-savor-warningBorder bg-savor-surface px-3 py-1 text-xs font-semibold tabular-nums text-savor-fg"
                  >
                    <span className="truncate max-w-[180px]">{c.conflictingScheduleTitle}</span>
                    <span className="text-savor-muted">·</span>
                    <span className="text-savor-warningFg">{c.conflictingTime}</span>
                    <span className="text-savor-muted">·</span>
                    <span className="text-savor-secondary">{c.sharedLabels}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Guided 3-Step Flow Indicator (#19) */}
          <nav aria-label="Schedule creation steps" className="grid grid-cols-3 gap-2 border-b border-savor-border pb-5">
            {[
              { step: '1', label: 'Meal & time', target: 'schedule-title' },
              { step: '2', label: 'Days & duration', target: 'schedule-start-date' },
              { step: '3', label: 'Budget & confirm', target: 'schedule-preview' },
            ].map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => {
                  const el = document.getElementById(s.target);
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                  idx === 0
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-savor-border bg-savor-subtle text-savor-secondary hover:bg-savor-hover hover:text-savor-fg'
                }`}
              >
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-savor-surface text-[11px] font-bold text-savor-primary">
                  {s.step}
                </span>
                <span className="truncate font-semibold">{s.label}</span>
              </button>
            ))}
          </nav>

          {/* 1-Tap College Student Routine Presets */}
          {!isEditing && (
            <section className="space-y-2.5 border-b border-savor-border pb-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                <GraduationCap className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                <span>1-Tap College Routine Presets</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {COLLEGE_STUDENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCollegePreset(preset)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-savor-border bg-savor-subtle px-3.5 py-1.5 text-xs font-semibold text-savor-fg transition-colors hover:border-savor-softBorder hover:bg-savor-softBg hover:text-savor-softFg"
                  >
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Section 1: Basics (Name, Meal Type & Delivery Time) */}
          <section className="space-y-5">
            <div>
              <FieldLabel htmlFor="schedule-title" className="mb-2">
                Schedule Name
              </FieldLabel>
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

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                  Meal Type
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {['lunch', 'dinner'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={mealType === type}
                      onClick={() => {
                        setMealType(type);
                        if (!isEditing) {
                          setPreferredTime(MEAL_TIME_BOUNDS[type].defaultTime);
                        }
                        setError('');
                      }}
                      className={`h-10 rounded-savor-sm border text-sm font-semibold capitalize transition-colors ${
                        mealType === type
                          ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                          : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="preferred-time" className="mb-0">
                    Delivery Time
                  </FieldLabel>
                  <span className="text-xs text-savor-muted">
                    {timezone === 'Asia/Kolkata' ? 'IST' : timezone}
                  </span>
                </div>
                <TextInput
                  id="preferred-time"
                  type="time"
                  value={preferredTime}
                  onChange={(e) => {
                    setPreferredTime(e.target.value);
                    setError('');
                  }}
                  className="tabular-nums"
                />
                <p className="text-xs text-savor-muted tabular-nums">
                  Typical window: {MEAL_TIME_BOUNDS[mealType]?.recommended}
                </p>
              </div>
            </div>

            {mealTimeWarning && (
              <div className="flex items-start gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg px-3.5 py-2.5 text-xs text-savor-warningFg">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {preferredTime} is outside the typical {mealType} window (
                  {MEAL_TIME_BOUNDS[mealType].recommended}).
                </span>
              </div>
            )}
          </section>

          {/* Section 2: Schedule Days & Dates */}
          <section className="space-y-6 border-t border-savor-border pt-7">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                  Repeat Days
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_PRESETS.map((preset) => {
                    const active = sameDaySet(weekdays, preset.days);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.days)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                            : 'border-transparent bg-savor-mutedBg text-savor-secondary hover:bg-savor-hover hover:text-savor-fg'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 pt-0.5">
                {ORDERED_WEEKDAYS.map((day) => {
                  const selected = weekdays.includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleDay(day.id)}
                      className={`min-h-[42px] rounded-savor-sm border py-2.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                          : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                      }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <div className="w-full space-y-2 sm:max-w-[240px]">
                  <FieldLabel htmlFor="schedule-start-date" className="mb-0">
                    Start Date (IST)
                  </FieldLabel>
                  <TextInput
                    id="schedule-start-date"
                    type="date"
                    min={isEditing ? undefined : todayIst}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="tabular-nums"
                  />
                </div>

                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-savor-sm border border-savor-border bg-savor-subtle px-3.5 text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-mutedBg">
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

              {!noEndDate && (
                <div className="w-full space-y-2 sm:max-w-[240px]">
                  <FieldLabel htmlFor="schedule-end-date" className="mb-0">
                    End Date (IST)
                  </FieldLabel>
                  <TextInput
                    id="schedule-end-date"
                    type="date"
                    min={startDate || todayIst}
                    value={endDate}
                    error={dateRangeInvalid}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="tabular-nums"
                  />
                  {dateRangeInvalid && (
                    <p className="text-xs font-semibold text-savor-errorFg">
                      End date must be on or after the start date.
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Section 3: Food Selection Mode */}
          <section className="space-y-5 border-t border-savor-border pt-7">
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Food Selection Mode
              </span>
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={selectionMode === 'fixed'}
                  onClick={() => setSelectionMode('fixed')}
                  className={`flex items-start gap-3.5 rounded-savor border p-4 text-left transition-colors ${
                    selectionMode === 'fixed'
                      ? 'border-savor-softBorder bg-savor-softBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <UtensilsCrossed
                    className="mt-0.5 h-5 w-5 shrink-0 text-savor-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-semibold text-savor-fg">Fixed Food Mode</div>
                    <div className="mt-1 text-xs leading-relaxed text-savor-secondary">
                      Repeat one chosen dish on every scheduled day.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={selectionMode === 'ai'}
                  onClick={() => setSelectionMode('ai')}
                  className={`flex items-start gap-3.5 rounded-savor border p-4 text-left transition-colors ${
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
                    <div className="mt-1 text-xs leading-relaxed text-savor-secondary tabular-nums">
                      Rotate eligible meals under ₹{effectiveAiBudget}.
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {selectionMode === 'fixed' ? (
              <div
                className={`space-y-5 rounded-savor border p-5 ${
                  selectedFood && !selectedFood.available
                    ? 'border-savor-warningBorder bg-savor-warningBg'
                    : 'border-savor-border bg-savor-subtle'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                    Dish Selection
                  </span>
                  <Link
                    to="/fixed-food"
                    className="group inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
                  >
                    <span>Browse Full Menu</span>
                    <SmoothArrow size="xs" />
                  </Link>
                </div>

                {catalogueLoading ? (
                  <div className="text-xs text-savor-secondary">Loading live menu...</div>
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
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel htmlFor="restaurant-filter" className="mb-0">
                        Restaurant
                      </FieldLabel>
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
                        <option value="all">All ({catalogueItems.length} dishes)</option>
                        {restaurants.map((rest) => (
                          <option key={rest} value={rest}>
                            {rest}
                          </option>
                        ))}
                      </SelectInput>
                    </div>

                    <div className="space-y-2">
                      <FieldLabel htmlFor="dish-picker" className="mb-0">
                        Dish
                      </FieldLabel>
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
                            {item.name} · ₹{item.totalPayable}
                            {!item.available ? ' (Unavailable)' : ''}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                  </div>
                )}

                {priceChangedOnEdit && (
                  <div className="flex items-start gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-surface px-3.5 py-2.5 text-xs font-semibold text-savor-warningFg tabular-nums">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Price changed: ₹{sourceSchedule.savedDishPrice}{' '}
                      <SmoothArrow size="xs" className="mx-0.5" /> ₹{selectedFood.totalPayable}.
                      Past confirmed orders are untouched.
                    </span>
                  </div>
                )}

                {selectedFood ? (
                  <div className="group rounded-2xl border border-savor-border bg-savor-surface p-3.5 text-xs tabular-nums">
                    <div className="flex items-center gap-3">
                      <DishPhoto dish={selectedFood} className="h-14 w-14 rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-bold text-savor-fg">
                          <FoodTypeBadge dish={selectedFood} />
                          <span className="truncate text-sm">{selectedFood.name}</span>
                          {!selectedFood.available && <Badge tone="warning">Sold out</Badge>}
                        </div>
                        <div className="mt-0.5 truncate text-savor-secondary">
                          {selectedFood.restaurantName}
                        </div>
                        <div className="mt-1 text-savor-muted">
                          ₹{selectedFood.price} dish + ₹{selectedFood.deliveryFee + selectedFood.platformFee} fees
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-bold text-savor-primary">
                        ₹{selectedFood.totalPayable}
                        <div className="text-xs font-normal text-savor-muted">/ meal</div>
                      </div>
                    </div>

                    {!selectedFood.available && (
                      <div className="mt-2 font-semibold text-savor-warningFg">
                        Currently sold out. Pick another dish to save.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs font-semibold text-savor-errorFg">
                    No dish selected.
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5 rounded-savor border border-savor-aiBorder bg-savor-aiBg p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-savor-aiFg">
                      AI Meal Profile
                    </div>
                    <div className="mt-1 text-sm font-semibold text-savor-fg tabular-nums">
                      {aiPreferences.dietaryType.toUpperCase()} •{' '}
                      {(aiPreferences.spiceLevel || 'medium').toUpperCase()} • Default cap ₹
                      {aiPreferences.dailyBudget}
                    </div>
                  </div>
                  <Link
                    to="/ai-config"
                    className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                  >
                    Edit Preferences
                  </Link>
                </div>

                <div className="grid gap-4 border-t border-savor-aiBorder pt-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-savor-secondary">
                      Diet
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {DIETARY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={quickPrefSaving}
                          onClick={async () => {
                            if (opt.id === aiPreferences.dietaryType || quickPrefSaving) return;
                            setQuickPrefSaving(true);
                            try {
                              await updateAiPreferences({
                                ...aiPreferences,
                                dietaryType: opt.id,
                              });
                            } finally {
                              setQuickPrefSaving(false);
                            }
                          }}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            aiPreferences.dietaryType === opt.id
                              ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                              : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-savor-secondary">
                      Spice Level
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SPICE_LEVEL_OPTIONS.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          disabled={quickPrefSaving}
                          onClick={async () => {
                            if (
                              sp.id === (aiPreferences.spiceLevel || 'medium') ||
                              quickPrefSaving
                            )
                              return;
                            setQuickPrefSaving(true);
                            try {
                              await updateAiPreferences({
                                ...aiPreferences,
                                spiceLevel: sp.id,
                              });
                            } finally {
                              setQuickPrefSaving(false);
                            }
                          }}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            (aiPreferences.spiceLevel || 'medium') === sp.id
                              ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                              : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                          }`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-savor-aiBorder pt-4">
                  <FieldLabel htmlFor="schedule-ai-budget" className="mb-0">
                    Custom Per-Meal Budget Cap (₹)
                  </FieldLabel>
                  <div className="flex flex-wrap items-center gap-3">
                    <TextInput
                      id="schedule-ai-budget"
                      type="number"
                      min={50}
                      placeholder={`Default (₹${aiPreferences.dailyBudget})`}
                      value={aiBudgetInput}
                      onChange={(e) => setAiBudgetInput(e.target.value)}
                      className="w-44 tabular-nums"
                    />
                    <span className="text-xs text-savor-secondary">
                      Optional, defaults to ₹{aiPreferences.dailyBudget}.
                    </span>
                  </div>
                </div>

                {aiPreviewDishes.length > 0 && (
                  <div className="space-y-2.5 border-t border-savor-aiBorder pt-4">
                    <span className="block text-xs font-semibold text-savor-secondary">
                      Preview picks matching your taste
                    </span>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {aiPreviewDishes.map((dish) => (
                        <div
                          key={dish.id}
                          className="flex items-center gap-2.5 rounded-xl border border-savor-border bg-savor-surface p-2"
                        >
                          <DishPhoto dish={dish} className="h-11 w-11 shrink-0 rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <FoodTypeBadge dish={dish} />
                              <span className="truncate text-xs font-bold text-savor-fg">
                                {dish.name}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                              ₹{dish.total_payable}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Section 4: Auto-Confirm, Campus Batch, Payment & Save */}
          <section className="space-y-6 border-t border-savor-border pt-7">
            <button
              type="button"
              role="switch"
              aria-checked={autoConfirm}
              onClick={() => setAutoConfirm((prev) => !prev)}
              className={`flex w-full items-start justify-between gap-4 rounded-savor border p-4 text-left transition-colors ${
                autoConfirm
                  ? 'border-savor-softBorder bg-savor-softBg'
                  : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-savor-fg">
                    Auto-confirm this meal
                  </span>
                  {autoConfirm && <Badge tone="primary">On</Badge>}
                </div>
                <p className="text-xs leading-relaxed text-savor-secondary">
                  Confirms automatically if price stays in budget.
                </p>
              </div>
              <span
                className={`mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
                  autoConfirm
                    ? 'border-savor-primary bg-savor-primary'
                    : 'border-savor-borderStrong bg-savor-mutedBg'
                }`}
                aria-hidden="true"
              >
                <span
                  className={`h-4 w-4 rounded-full bg-savor-surface shadow-sm transition-transform ${
                    autoConfirm ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={campusBatch}
              onClick={() => setCampusBatch((prev) => !prev)}
              className={`flex w-full items-start justify-between gap-4 rounded-savor border p-4 text-left transition-colors ${
                campusBatch
                  ? 'border-savor-successBorder bg-savor-successBg'
                  : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-savor-fg">
                    Campus Batch Delivery
                  </span>
                  <Badge tone={campusBatch ? 'success' : 'neutral'}>
                    ₹0 delivery · Student Rewards
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-savor-secondary">
                  Group hostel gate drops for ₹0 student delivery, predictable kitchen prep, and 1-trip campus rider drops.
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
                  campusBatch
                    ? 'border-savor-successFg bg-savor-successFg justify-end'
                    : 'border-savor-borderStrong bg-savor-mutedBg justify-start'
                }`}
              >
                <span className="h-4 w-4 rounded-full bg-savor-surface shadow-sm" />
              </span>
            </button>

            <div className="space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Payment Method
              </span>
              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'upi'}
                  onClick={() => setPaymentMethod('upi')}
                  className={`flex items-start gap-3.5 rounded-savor border p-4 text-left transition-colors ${
                    paymentMethod === 'upi'
                      ? 'border-savor-softBorder bg-savor-softBg'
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
                    <div className="mt-1 text-xs text-savor-secondary">
                      Pay via UPI or card when confirming.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={paymentMethod === 'cod'}
                  onClick={() => setPaymentMethod('cod')}
                  className={`flex items-start gap-3.5 rounded-savor border p-4 text-left transition-colors ${
                    paymentMethod === 'cod'
                      ? 'border-savor-softBorder bg-savor-softBg'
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
                    <div className="mt-1 text-xs text-savor-secondary">
                      Pay when your meal arrives.
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Link to="/" className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
                Cancel
              </Link>
              <Button
                type="submit"
                size="lg"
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
          </section>
        </Card>

        {/* Sticky, Decluttered Live Schedule Preview */}
        <Card as="aside" className="h-fit min-w-0 space-y-6 p-5 sm:p-6 lg:sticky lg:top-24">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-savor-primary">
              <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Live Schedule Preview</span>
            </div>
            <h2 className="pt-1 text-lg font-bold leading-snug text-savor-fg">
              {previewTitle}
            </h2>
            <p className="text-xs text-savor-secondary tabular-nums">
              <span className="capitalize">{mealType}</span> · {formatTime12h(preferredTime)} ·{' '}
              {selectedDayLabels || 'No days selected'}
            </p>
          </div>

          {selectionMode === 'fixed' && selectedFood && (
            <div className="group flex items-center gap-3 rounded-2xl border border-savor-border bg-savor-subtle p-2.5">
              <DishPhoto dish={selectedFood} className="h-14 w-14 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <FoodTypeBadge dish={selectedFood} />
                  <span className="truncate text-sm font-bold text-savor-fg">
                    {selectedFood.name}
                  </span>
                </div>
                <div className="truncate text-xs text-savor-secondary">
                  {selectedFood.restaurantName}
                </div>
              </div>
            </div>
          )}

          {/* 2 Crisp Metric Tiles + Calm Monthly Note */}
          <div className="space-y-2.5 tabular-nums">
            <div className="grid grid-cols-2 gap-3">
              <SubtleCard className="p-3.5">
                <div className="whitespace-nowrap text-xs font-medium text-savor-secondary">
                  Per Meal
                </div>
                <div className="mt-1 whitespace-nowrap text-lg font-bold text-savor-fg">
                  {selectionMode === 'ai' ? `≤ ₹${perMealPrice}` : `₹${perMealPrice}`}
                </div>
              </SubtleCard>

              <SubtleCard className="p-3.5">
                <div className="whitespace-nowrap text-xs font-medium text-savor-secondary">
                  Est. Weekly
                </div>
                <div className="mt-1 whitespace-nowrap text-lg font-bold text-savor-fg">
                  ₹{preview.estimatedWeeklyCost.toLocaleString('en-IN')}
                </div>
              </SubtleCard>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-savor-secondary">
              <span className="whitespace-nowrap">
                {preview.isOngoing ? 'Est. Monthly (~4.3 wks)' : 'Est. Monthly (30d)'}:{' '}
                <strong className="font-semibold text-savor-primary">
                  ₹{preview.estimatedMonthlyCost.toLocaleString('en-IN')}
                </strong>
              </span>
              <span className="whitespace-nowrap font-medium text-savor-fg">
                {preview.isOngoing
                  ? `Ongoing · ${weekdays.length}/wk`
                  : `${preview.totalOccurrencesCount} meals`}
              </span>
            </div>
          </div>

          {/* Compact Food & Payment Summary */}
          <dl className="space-y-2.5 border-t border-savor-border pt-5 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <dt className="shrink-0 text-savor-secondary">Food Mode</dt>
              <dd className="truncate text-right font-semibold text-savor-fg">
                {selectionMode === 'fixed'
                  ? selectedFood?.name || 'Select a dish'
                  : `AI Picks (≤ ₹${effectiveAiBudget})`}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="shrink-0 text-savor-secondary">Delivery</dt>
              <dd
                className={`whitespace-nowrap font-semibold ${
                  campusBatch ? 'text-savor-successFg' : 'text-savor-fg'
                }`}
              >
                {campusBatch
                  ? `Campus Batch · ₹0 (save ₹${weekdays.length * 15}/wk)`
                  : 'Standard delivery fees'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="shrink-0 text-savor-secondary">Payment</dt>
              <dd className="whitespace-nowrap font-semibold text-savor-fg">
                {paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}
              </dd>
            </div>
            {!noEndDate && (
              <div className="flex items-center justify-between gap-3">
                <dt className="shrink-0 text-savor-secondary">Dates</dt>
                <dd className="whitespace-nowrap font-semibold text-savor-fg">
                  {formatShortDate(startDate)}{' '}
                  <SmoothArrow size="xs" className="mx-0.5" />{' '}
                  {endDate ? formatShortDate(endDate) : 'Pick date'}
                </dd>
              </div>
            )}
          </dl>

          {/* Progressive Disclosure: Next 3 Upcoming Dates + Expand Toggle */}
          <div className="space-y-3 border-t border-savor-border pt-5">
            <div className="flex items-center justify-between gap-2">
              <span className="savor-eyebrow">Next Dates</span>
              <span className="text-xs text-savor-muted tabular-nums">
                {preview.upcomingDates.length > 0
                  ? `Showing ${visiblePreviewDates.length} of ${preview.upcomingDates.length}`
                  : 'None'}
              </span>
            </div>

            {zeroOccurrencesInRange || preview.upcomingDates.length === 0 ? (
              <div className="rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg p-3 text-xs text-savor-warningFg">
                No matching dates in the selected range.
              </div>
            ) : (
              <div className="space-y-2 tabular-nums">
                {visiblePreviewDates.map((item) => (
                  <div
                    key={item.dateStr}
                    className={`flex items-center justify-between gap-2 rounded-savor-sm border px-3 py-2.5 text-xs ${
                      item.isSkipped
                        ? 'border-savor-border bg-savor-mutedBg/50 opacity-70'
                        : item.holiday
                        ? 'border-savor-warningBorder bg-savor-warningBg/50'
                        : 'border-savor-border bg-savor-subtle'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Clock
                        className="h-3.5 w-3.5 shrink-0 text-savor-primary"
                        aria-hidden="true"
                      />
                      <span className="truncate font-semibold text-savor-fg">
                        {item.weekdayShort}, {formatShortDate(item.dateStr)} · {item.preferredTime}
                      </span>
                      {item.holiday && (
                        <Badge
                          tone="warning"
                          title={item.holiday.name}
                          className="px-1.5 py-0 text-xs"
                        >
                          Holiday
                        </Badge>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSkipPreviewDate(item.dateStr)}
                      aria-label={
                        item.isSkipped ? `Add back ${item.dateStr}` : `Skip ${item.dateStr}`
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-savor-sm border border-savor-border bg-savor-surface px-2 py-1 text-xs font-semibold text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
                    >
                      <CalendarOff className="h-3 w-3" aria-hidden="true" />
                      <span>{item.isSkipped ? 'Add back' : 'Skip'}</span>
                    </button>
                  </div>
                ))}

                {hiddenDatesCount > 0 && (
                  <button
                    type="button"
                    aria-expanded={showAllPreviewDates}
                    onClick={() => setShowAllPreviewDates((prev) => !prev)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-savor-sm border border-savor-border bg-savor-surface py-2 text-xs font-semibold text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
                  >
                    {showAllPreviewDates ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Show fewer</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Show all {preview.upcomingDates.length} dates / Skip dates</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </main>
  );
}
