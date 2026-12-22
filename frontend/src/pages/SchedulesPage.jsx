import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import AvailabilityModal from '../components/AvailabilityModal.jsx';
import AutoSkipSuggestionBar from '../components/AutoSkipSuggestionBar.jsx';
import {
  applySkipSuggestionApi,
  deleteAvailabilityApi,
  dismissSkipSuggestionApi,
  fetchAvailabilityApi,
  pauseDateRangeApi,
} from '../services/availabilityService.js';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE, WEEKDAYS } from '../utils/constants.js';
import {
  formatFriendlyDate,
  formatTime12h,
  getTodayIstDateStr,
} from '../utils/istDate.js';
import { computeSchedulePreview } from '../utils/schedulePreview.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { MealSlotBadge, ModeBadge, StatusBadge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import SmoothArrow from '../components/ui/SmoothArrow.jsx';
import Modal from '../components/ui/Modal.jsx';
import AutomationStatusSection, {
  computeScheduleAlertsSummary,
} from '../components/AutomationStatusSection.jsx';

export default function SchedulesPage() {
  const navigate = useNavigate();
  const {
    schedules,
    schedulesLoading,
    schedulesError,
    refreshSchedules,
    toggleScheduleActive,
    toggleScheduleAutoConfirm,
    deleteSchedule,
    skipDateForSchedule,
    unskipDateForSchedule,
    confirmations,
    refreshConfirmations,
    aiPreferences,
    getCatalogueItemById,
    pauseAllSchedules,
    resumeAllSchedules,
    refreshBudget,
    showToast,
  } = useMealPlanner();

  const [togglingId, setTogglingId] = useState('');
  const [confirmDeleteSchedule, setConfirmDeleteSchedule] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedScheduleId, setExpandedScheduleId] = useState('');
  const [openMenuId, setOpenMenuId] = useState('');
  const [skippingKey, setSkippingKey] = useState('');
  const [availability, setAvailability] = useState({ periods: [], suggestions: [] });
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const [busySuggestion, setBusySuggestion] = useState(false);

  const loadAvailability = useCallback(async () => {
    try {
      const data = await fetchAvailabilityApi();
      setAvailability(data);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);
  const [scheduleFilter, setScheduleFilter] = useState('all');

  const todayIst = getTodayIstDateStr();

  useEffect(() => {
    if (!openMenuId) return undefined;
    const closeOnClick = (e) => {
      if (e.target instanceof Element && e.target.closest('[data-schedule-menu]')) return;
      setOpenMenuId('');
    };
    const closeOnEsc = (e) => {
      if (e.key === 'Escape') setOpenMenuId('');
    };
    document.addEventListener('mousedown', closeOnClick);
    document.addEventListener('keydown', closeOnEsc);
    return () => {
      document.removeEventListener('mousedown', closeOnClick);
      document.removeEventListener('keydown', closeOnEsc);
    };
  }, [openMenuId]);

  const alertsSummary = useMemo(
    () =>
      computeScheduleAlertsSummary(schedules, {
        getCatalogueItemById,
        aiPreferences,
      }),
    [schedules, getCatalogueItemById, aiPreferences]
  );

  const filterCounts = useMemo(() => {
    const active = schedules.filter((s) => s.active).length;
    const paused = schedules.filter((s) => !s.active).length;
    return {
      all: schedules.length,
      active,
      paused,
      alerts: alertsSummary.totalAlertSchedules,
    };
  }, [schedules, alertsSummary.totalAlertSchedules]);

  const filteredSchedules = useMemo(() => {
    if (scheduleFilter === 'active') return schedules.filter((s) => s.active);
    if (scheduleFilter === 'paused') return schedules.filter((s) => !s.active);
    if (scheduleFilter === 'alerts') {
      return schedules.filter((s) => alertsSummary.affectedIds.has(s.id));
    }
    return schedules;
  }, [schedules, scheduleFilter, alertsSummary.affectedIds]);

  function handleJumpToAlerts() {
    setScheduleFilter('alerts');
    const el = document.getElementById('schedules-list');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleRefreshAll() {
    await Promise.all([refreshSchedules(), refreshConfirmations()]);
  }

  async function handleToggle(scheduleId) {
    if (togglingId) return;
    setTogglingId(scheduleId);
    try {
      await toggleScheduleActive(scheduleId);
    } catch {
      // Toast already surfaced
    } finally {
      setTogglingId('');
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteSchedule || deleting) return;
    setDeleting(true);
    try {
      await deleteSchedule(confirmDeleteSchedule.id);
      setConfirmDeleteSchedule(null);
    } catch {
      // Toast already surfaced
    } finally {
      setDeleting(false);
    }
  }

  async function handleSkipToggle(scheduleId, dateStr, isCurrentlySkipped) {
    const key = `${scheduleId}:${dateStr}`;
    if (skippingKey) return;
    setSkippingKey(key);
    try {
      if (isCurrentlySkipped) {
        await unskipDateForSchedule(scheduleId, dateStr);
      } else {
        await skipDateForSchedule(scheduleId, dateStr);
      }
    } catch {
      // Toast already surfaced
    } finally {
      setSkippingKey('');
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="savor-page-title">My Schedules</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Manage recurring meals, pause rules, and autopilot status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPauseModalOpen(true)}
            className="min-h-[40px]"
          >
            <CalendarOff className="h-4 w-4" aria-hidden="true" />
            <span>Pause for dates</span>
          </Button>
          <Link
            to="/create-schedule"
            className={buttonClasses({ className: 'min-h-[40px] shrink-0 px-4' })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Schedule</span>
          </Link>
        </div>
      </div>

      {availability.suggestions?.[0] && (
        <AutoSkipSuggestionBar
          suggestion={availability.suggestions[0]}
          busy={busySuggestion}
          onSkip={async (suggestion) => {
            setBusySuggestion(true);
            try {
              const res = await applySkipSuggestionApi(suggestion);
              setAvailability(res.overview);
              await Promise.all([refreshConfirmations(), refreshBudget()]);
              showToast(
                `Skipped ${res.skippedCount} meal${res.skippedCount === 1 ? '' : 's'} · ₹${res.estimatedSavings} & ~${res.estimatedFoodSavedGrams}g food saved`,
                'success'
              );
            } finally {
              setBusySuggestion(false);
            }
          }}
          onDismiss={async (suggestionId) => {
            const res = await dismissSkipSuggestionApi(suggestionId);
            setAvailability(res.overview);
          }}
        />
      )}

      {availability.periods?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {availability.periods.map((p) => (
            <div
              key={p.id}
              className="inline-flex items-center gap-2 rounded-full border border-savor-softBorder bg-savor-softBg px-3 py-1 text-xs font-semibold text-savor-softFg tabular-nums"
            >
              <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Paused {p.start_date === p.end_date ? p.start_date : `${p.start_date} to ${p.end_date}`}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await deleteAvailabilityApi(p.id);
                  setAvailability(res.overview);
                  await Promise.all([refreshConfirmations(), refreshBudget()]);
                  showToast('Resumed early!', 'info');
                }}
                className="underline hover:opacity-80"
              >
                Resume early
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Autopilot Controls Strip */}
      <AutomationStatusSection
        schedules={schedules}
        confirmations={confirmations}
        aiPreferences={aiPreferences}
        getCatalogueItemById={getCatalogueItemById}
        schedulesLoading={schedulesLoading}
        onJumpToAlerts={handleJumpToAlerts}
        onPauseAll={pauseAllSchedules}
        onResumeAll={resumeAllSchedules}
        onRefreshAll={handleRefreshAll}
      />

      {/* Schedules List */}
      <section id="schedules-list" aria-label="Active schedules" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${filterCounts.all})` },
              { id: 'active', label: `Active (${filterCounts.active})` },
              { id: 'paused', label: `Paused (${filterCounts.paused})` },
              ...(filterCounts.alerts > 0
                ? [{ id: 'alerts', label: `Alerts (${filterCounts.alerts})` }]
                : []),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={scheduleFilter === tab.id}
                onClick={() => setScheduleFilter(tab.id)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  scheduleFilter === tab.id
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefreshAll}
            disabled={schedulesLoading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${schedulesLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>

        {schedulesLoading ? (
          <LoadingState message="Loading your schedules..." />
        ) : schedulesError ? (
          <ErrorState
            title="Could not load schedules"
            description={schedulesError}
            onRetry={refreshSchedules}
          />
        ) : schedules.length === 0 ? (
          <EmptyState
            title="No meal plans yet"
            description="Create a recurring lunch or dinner schedule to get started."
            actionLabel="New Schedule"
            onAction={() => navigate('/create-schedule')}
          />
        ) : filteredSchedules.length === 0 ? (
          <EmptyState
            title={`No ${scheduleFilter} plans`}
            description="Switch back to All to see the rest of your lineup."
            actionLabel="Show All Plans"
            onAction={() => setScheduleFilter('all')}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredSchedules.map((sched) => {
              const liveFood =
                sched.selectionMode === 'fixed' && sched.fixedFoodId
                  ? getCatalogueItemById(sched.fixedFoodId)
                  : null;
              const rawFood = liveFood || sched.fixedFoodItem || null;
              const foodTotal = rawFood
                ? liveFood?.totalPayable ??
                  rawFood.total_payable ??
                  Number(rawFood.price || 0) +
                    Number(rawFood.delivery_fee ?? 15) +
                    PLATFORM_FEE
                : 0;
              const isDishAvailable = rawFood
                ? liveFood
                  ? liveFood.available
                  : Boolean(rawFood.availability_status) &&
                    Boolean(rawFood.restaurant_available)
                : false;
              const effectiveBudget = sched.aiBudget || aiPreferences.dailyBudget;
              const priceDriftDetected =
                sched.selectionMode === 'fixed' &&
                sched.savedDishPrice !== null &&
                sched.savedDishPrice !== undefined &&
                foodTotal > 0 &&
                Math.abs(foodTotal - sched.savedDishPrice) > 0.01;

              const isToggling = togglingId === sched.id;
              const isExpanded = expandedScheduleId === sched.id;

              const schedPreview = computeSchedulePreview({
                startDate: sched.startDate,
                endDate: sched.endDate,
                noEndDate: !sched.endDate,
                weekdays: sched.weekdays,
                preferredTime: sched.preferredTime,
                perMealPrice: sched.selectionMode === 'fixed' ? foodTotal : effectiveBudget,
                skippedDates: sched.skippedDates,
                occurrences: sched.upcomingOccurrences,
                previewLimit: 5,
              });

              const holidayMatches = schedPreview.holidaysInPreview;

              return (
                <Card
                  key={sched.id}
                  as="article"
                  interactive
                  className={`group flex min-w-0 flex-col justify-between p-5 ${
                    sched.active ? '' : 'opacity-80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <MealSlotBadge mealType={sched.mealType} />
                          <ModeBadge mode={sched.selectionMode} />
                        </div>
                        <h3 className="mt-2 truncate savor-card-title">{sched.title}</h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={sched.active}
                          aria-label={sched.active ? `Pause ${sched.title}` : `Resume ${sched.title}`}
                          disabled={isToggling}
                          onClick={() => handleToggle(sched.id)}
                          title={sched.active ? 'Active (click to pause)' : 'Paused (click to resume)'}
                          className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors disabled:opacity-50 ${
                            sched.active
                              ? 'justify-end border-savor-successFg bg-savor-successFg'
                              : 'justify-start border-savor-borderStrong bg-savor-mutedBg'
                          }`}
                        >
                          <span className="h-4 w-4 rounded-full bg-savor-surface shadow-sm transition-transform" />
                        </button>

                        <div className="relative" data-schedule-menu>
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={openMenuId === sched.id}
                            aria-label={`More actions for ${sched.title}`}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === sched.id ? '' : sched.id))
                            }
                            className="grid h-8 w-8 place-items-center rounded-lg text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </button>

                          {openMenuId === sched.id && (
                            <div
                              role="menu"
                              className="savor-popover-in absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-savor-border bg-savor-surface p-1 shadow-savor-popover"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId('');
                                  navigate(`/create-schedule?edit=${sched.id}`);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-savor-fg hover:bg-savor-subtle"
                              >
                                <Pencil className="h-3.5 w-3.5 text-savor-secondary" aria-hidden="true" />
                                Edit schedule
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId('');
                                  navigate(`/create-schedule?duplicate=${sched.id}`);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-savor-fg hover:bg-savor-subtle"
                              >
                                <Copy className="h-3.5 w-3.5 text-savor-secondary" aria-hidden="true" />
                                Duplicate
                              </button>
                              <div className="my-1 border-t border-savor-border" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId('');
                                  setConfirmDeleteSchedule(sched);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-savor-errorFg hover:bg-savor-errorBg"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-savor-secondary tabular-nums">
                      <span className="inline-flex items-center gap-1 font-medium text-savor-fg">
                        <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        {formatTime12h(sched.preferredTime)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {sched.endDate ? `Until ${formatFriendlyDate(sched.endDate)}` : 'Ongoing'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {WEEKDAYS.filter((day) => sched.weekdays.includes(day.id)).map((day) => (
                        <span
                          key={day.id}
                          className="rounded-lg bg-savor-mutedBg px-2 py-0.5 text-xs font-semibold text-savor-fg"
                        >
                          {day.short}
                        </span>
                      ))}
                    </div>

                    <SubtleCard className="mt-4 p-3 text-xs">
                      {sched.selectionMode === 'fixed' ? (
                        rawFood ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2.5">
                              <DishPhoto dish={rawFood} className="h-12 w-12 rounded-xl" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <FoodTypeBadge dish={rawFood} />
                                  <span className="truncate font-bold text-savor-fg">
                                    {rawFood.name}
                                  </span>
                                </div>
                                <div className="truncate text-xs text-savor-secondary">
                                  {rawFood.restaurantName || rawFood.restaurant_name}
                                </div>
                              </div>
                              <div className="shrink-0 text-right font-bold tabular-nums text-savor-fg">
                                ₹{foodTotal}
                              </div>
                            </div>
                            {!isDishAvailable && (
                              <div className="inline-flex items-center gap-1.5 rounded-lg bg-savor-warningBg px-2 py-1 text-xs font-semibold text-savor-warningFg">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Sold out · edit plan to pick another dish
                              </div>
                            )}
                            {priceDriftDetected && (
                              <div className="inline-flex items-center gap-1.5 rounded-lg bg-savor-warningBg px-2 py-1 text-xs font-semibold text-savor-warningFg tabular-nums">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Price updated: ₹{sched.savedDishPrice}{' '}
                                <SmoothArrow size="xs" className="mx-0.5" /> ₹{foodTotal}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-warningFg">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            That dish left the menu. Edit to pick a replacement.
                          </div>
                        )
                      ) : (
                        (() => {
                          const nextAiOcc = confirmations.find(
                            (c) =>
                              c.schedule_id === sched.id &&
                              c.scheduled_date >= todayIst &&
                              (c.status === 'pending_confirmation' ||
                                c.status === 'confirmed')
                          );

                          return (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-savor-fg capitalize">
                                    {aiPreferences.dietaryType} ·{' '}
                                    {aiPreferences.spiceLevel || 'medium'} spice
                                  </div>
                                  <div className="truncate text-xs text-savor-secondary">
                                    {aiPreferences.preferredCuisines.join(', ') || 'All cuisines'}
                                  </div>
                                </div>
                                <div className="shrink-0 text-right font-bold tabular-nums text-savor-primary">
                                  ≤ ₹{effectiveBudget}
                                </div>
                              </div>

                              {nextAiOcc?.food_item && (
                                <div className="flex items-center gap-2.5 rounded-xl border border-savor-aiBorder bg-savor-aiBg/70 p-2">
                                  <DishPhoto
                                    dish={nextAiOcc.food_item}
                                    className="h-10 w-10 rounded-lg"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <FoodTypeBadge dish={nextAiOcc.food_item} />
                                      <span className="truncate text-xs font-bold text-savor-fg">
                                        {nextAiOcc.food_item.name}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-savor-secondary tabular-nums">
                                      Next up · ₹{nextAiOcc.pricing?.total_payable ?? nextAiOcc.total_amount}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </SubtleCard>

                    {sched.active && holidayMatches.length > 0 && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-savor-warningBorder bg-savor-warningBg px-2.5 py-0.5 text-[11px] font-semibold text-savor-warningFg tabular-nums">
                          <span>{formatFriendlyDate(holidayMatches[0].dateStr)} holiday</span>
                          {!holidayMatches[0].isSkipped && (
                            <button
                              type="button"
                              disabled={Boolean(skippingKey)}
                              onClick={() =>
                                handleSkipToggle(sched.id, holidayMatches[0].dateStr, false)
                              }
                              className="font-bold underline hover:opacity-80 disabled:opacity-50"
                            >
                              · Skip
                            </button>
                          )}
                        </span>
                      </div>
                    )}

                    {sched.active && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedScheduleId(isExpanded ? '' : sched.id)
                          }
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-savor-secondary hover:text-savor-fg"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          )}
                          {isExpanded
                            ? 'Hide upcoming meals'
                            : `Upcoming dates (${schedPreview.upcomingDates.length})`}
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-1.5 rounded-xl border border-savor-border bg-savor-subtle p-2.5 tabular-nums">
                            {schedPreview.upcomingDates.length === 0 ? (
                              <div className="text-xs text-savor-muted">
                                No upcoming dates in this range.
                              </div>
                            ) : (
                              schedPreview.upcomingDates.map((item) => {
                                const isConfirmed = item.status === 'confirmed';
                                const isSkipped = item.isSkipped;
                                const key = `${sched.id}:${item.dateStr}`;
                                const isBusy = skippingKey === key;

                                return (
                                  <div
                                    key={item.dateStr}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-savor-surface px-2.5 py-1.5 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-semibold text-savor-fg">
                                        {formatFriendlyDate(item.dateStr)}
                                      </span>
                                      {item.holiday && (
                                        <span className="ml-1.5 text-xs font-semibold text-savor-warningFg">
                                          · {item.holiday.name}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <StatusBadge status={item.status} />
                                      {!isConfirmed && (
                                        <button
                                          type="button"
                                          disabled={Boolean(skippingKey)}
                                          onClick={() =>
                                            handleSkipToggle(sched.id, item.dateStr, isSkipped)
                                          }
                                          className="text-xs font-semibold text-savor-primary hover:underline disabled:opacity-50"
                                        >
                                          {isBusy
                                            ? '...'
                                            : isSkipped
                                            ? 'Add back'
                                            : 'Skip'}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-savor-muted">
                        {sched.active ? 'Active' : 'Paused'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(sched.autoConfirm)}
                        aria-label={`Auto-confirm for ${sched.title}`}
                        onClick={() =>
                          toggleScheduleAutoConfirm(sched.id, !sched.autoConfirm)
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold transition-colors ${
                          sched.autoConfirm
                            ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                            : 'border-savor-border bg-savor-surface text-savor-muted hover:text-savor-fg'
                        }`}
                      >
                        {sched.autoConfirm ? 'Auto' : 'Auto off'}
                      </button>
                    </div>
                    <Link
                      to={sched.selectionMode === 'fixed' ? '/fixed-food' : '/ai-config'}
                      className="font-semibold text-savor-primary hover:underline"
                    >
                      {sched.selectionMode === 'fixed' ? 'Browse menu' : 'Food prefs'}
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      <AvailabilityModal
        open={pauseModalOpen}
        onClose={() => setPauseModalOpen(false)}
        mode="pause"
        periods={availability.periods || []}
        schedules={schedules}
        onSavePeriod={async (payload) => {
          const res = await pauseDateRangeApi(payload);
          setAvailability(res.overview);
          await Promise.all([refreshConfirmations(), refreshBudget()]);
          showToast(
            res.skippedCount > 0
              ? `Paused dates · Skipped ${res.skippedCount} meal${res.skippedCount === 1 ? '' : 's'} (~${res.estimatedFoodSavedGrams}g saved)`
              : 'Pause window saved.',
            'success'
          );
        }}
        onDeletePeriod={async (periodId) => {
          const res = await deleteAvailabilityApi(periodId);
          setAvailability(res.overview);
          await Promise.all([refreshConfirmations(), refreshBudget()]);
          showToast('Resumed early!', 'info');
        }}
      />

      <Modal
        open={Boolean(confirmDeleteSchedule)}
        onClose={() => setConfirmDeleteSchedule(null)}
        disabled={deleting}
        titleId="delete-schedule-title"
      >
        <h2 id="delete-schedule-title" className="text-base font-bold text-savor-fg">
          Delete schedule?
        </h2>
        <p className="mt-2 text-sm text-savor-secondary">
          Are you sure you want to delete{' '}
          <strong className="text-savor-fg">{confirmDeleteSchedule?.title}</strong>? Past
          confirmed orders will remain safely in Order History.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => setConfirmDeleteSchedule(null)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={deleting}
            onClick={handleConfirmDelete}
          >
            Delete Schedule
          </Button>
        </div>
      </Modal>
    </main>
  );
}
