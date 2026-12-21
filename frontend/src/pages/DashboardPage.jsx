import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Pencil,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE, WEEKDAYS } from '../utils/constants.js';
import {
  formatFriendlyDate,
  formatTime12h,
  getIstGreeting,
  getTodayIstDateStr,
} from '../utils/istDate.js';
import { computeSchedulePreview } from '../utils/schedulePreview.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { Badge, MealSlotBadge, ModeBadge, StatusBadge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import SwapDishModal from '../components/SwapDishModal.jsx';
import AutomationStatusSection, {
  computeScheduleAlertsSummary,
} from '../components/AutomationStatusSection.jsx';
import MealCalendar from '../components/MealCalendar.jsx';
import UpcomingMealHero from '../components/UpcomingMealHero.jsx';
import WeeklyOverviewCard from '../components/WeeklyOverviewCard.jsx';

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    schedules,
    schedulesLoading,
    schedulesError,
    refreshSchedules,
    catalogueItems,
    getCatalogueItemById,
    aiPreferences,
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    confirmOrder,
    skipOrder,
    approveAlternative,
    regenerateOccurrence,
    toggleScheduleActive,
    deleteSchedule,
    skipDateForSchedule,
    unskipDateForSchedule,
  } = useMealPlanner();

  const [togglingId, setTogglingId] = useState('');
  const [confirmDeleteSchedule, setConfirmDeleteSchedule] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedScheduleId, setExpandedScheduleId] = useState('');
  const [skippingKey, setSkippingKey] = useState('');
  const [swapTargetOcc, setSwapTargetOcc] = useState(null);
  const [swapping, setSwapping] = useState(false);
  const [scheduleFilter, setScheduleFilter] = useState('all');

  const todayIst = getTodayIstDateStr();
  const { greeting, subtitle } = useMemo(() => getIstGreeting(), []);

  const actionableQueue = useMemo(
    () =>
      confirmations.filter(
        (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
      ),
    [confirmations]
  );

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

  async function handlePickSwapDish(dish) {
    if (!swapTargetOcc || swapping) return;
    setSwapping(true);
    try {
      await regenerateOccurrence(swapTargetOcc.id, dish.id);
      setSwapTargetOcc(null);
    } catch {
      // Toast already surfaced
    } finally {
      setSwapping(false);
    }
  }

  async function handleSurpriseSwap() {
    if (!swapTargetOcc || swapping) return;
    setSwapping(true);
    try {
      await regenerateOccurrence(swapTargetOcc.id);
      setSwapTargetOcc(null);
    } catch {
      // Toast already surfaced
    } finally {
      setSwapping(false);
    }
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      {/* 1. Warm Time-of-Day Greeting & Primary CTA */}
      <section className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="savor-page-title">{greeting}</h1>
          <p className="mt-0.5 text-xs text-savor-secondary sm:text-sm">
            {subtitle}
          </p>
        </div>

        <Link
          to="/create-schedule"
          aria-label="Create new meal schedule"
          className={buttonClasses({ className: 'min-h-[40px] shrink-0 px-3.5 min-[761px]:px-4' })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span className="hidden min-[480px]:inline">New Plan</span>
        </Link>
      </section>

      {/* 2. Primary Focal Point: Stacked Swipeable Meals Deck */}
      <UpcomingMealHero
        occurrences={actionableQueue}
        loading={confirmationsLoading}
        error={confirmationsError}
        onRetry={refreshConfirmations}
        onConfirm={confirmOrder}
        onSkip={skipOrder}
        onApproveAlternative={approveAlternative}
        onOpenSwap={(occ) => setSwapTargetOcc(occ)}
      />

      {/* 3. Autopilot Status Strip with Pause All / Resume All */}
      <AutomationStatusSection
        schedules={schedules}
        confirmations={confirmations}
        aiPreferences={aiPreferences}
        getCatalogueItemById={getCatalogueItemById}
        schedulesLoading={schedulesLoading}
        onRefreshAll={handleRefreshAll}
        onFilterAlerts={handleJumpToAlerts}
      />

      {/* 4. Weekly Overview (Visible <1191px; >=1191px renders in DashboardRightRail) */}
      <WeeklyOverviewCard className="min-[1191px]:hidden" />

      {/* 5. Unified Calendar (Week / Month Toggle) */}
      <MealCalendar />

      {/* 6. Meal Plans Management List */}
      <section id="schedules-list" className="space-y-4 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="savor-section-title tabular-nums">
              Your Meal Plans ({schedules.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Filter meal plans"
              className="inline-flex rounded-xl border border-savor-border bg-savor-mutedBg p-1 tabular-nums"
            >
              {[
                { key: 'all', label: `All (${filterCounts.all})` },
                { key: 'active', label: `Active (${filterCounts.active})` },
                { key: 'paused', label: `Paused (${filterCounts.paused})` },
                ...(filterCounts.alerts > 0
                  ? [{ key: 'alerts', label: `Alerts (${filterCounts.alerts})` }]
                  : []),
              ].map((tab) => {
                const isSelected = scheduleFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setScheduleFilter(tab.key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-savor-surface text-savor-fg shadow-savor-sm'
                        : 'text-savor-secondary hover:text-savor-fg'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={refreshSchedules}
              disabled={schedulesLoading}
            >
              <RefreshCw
                className={`h-4 w-4 ${schedulesLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>
        </div>

        {schedulesLoading ? (
          <LoadingState message="Loading your meal plans..." />
        ) : schedulesError ? (
          <ErrorState
            title="Could not load meal plans"
            description={schedulesError}
            onRetry={refreshSchedules}
          />
        ) : schedules.length === 0 ? (
          <EmptyState
            title="No meal plans yet"
            description="Set up a lunch or dinner routine for the days you like."
            actionLabel="Create Your First Plan"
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
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <MealSlotBadge mealType={sched.mealType} />
                          <ModeBadge mode={sched.selectionMode} />
                        </div>
                        <h3 className="mt-2 truncate savor-card-title">{sched.title}</h3>
                      </div>

                      <Badge tone={sched.active ? 'success' : 'neutral'}>
                        {sched.active ? 'Active' : 'Paused'}
                      </Badge>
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
                              <DishPhoto
                                dish={rawFood}
                                className="h-12 w-12 rounded-xl"
                              />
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
                                Sold out — edit plan to pick another dish
                              </div>
                            )}
                            {priceDriftDetected && (
                              <div className="inline-flex items-center gap-1.5 rounded-lg bg-savor-warningBg px-2 py-1 text-xs font-semibold text-savor-warningFg tabular-nums">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Price updated: ₹{sched.savedDishPrice} → ₹{foodTotal}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-warningFg">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            That dish left the menu — edit to pick a replacement.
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
                          const nextReason =
                            (Array.isArray(nextAiOcc?.ai_reasoning) &&
                              nextAiOcc.ai_reasoning[0]) ||
                            nextAiOcc?.ai_explanation ||
                            null;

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
                                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-savor-aiBorder bg-savor-aiBg/70 p-2">
                                  <DishPhoto
                                    dish={nextAiOcc.food_item}
                                    className="h-11 w-11 rounded-lg"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-fg tabular-nums">
                                      <FoodTypeBadge dish={nextAiOcc.food_item} />
                                      <span className="truncate">
                                        {formatFriendlyDate(nextAiOcc.scheduled_date)}:{' '}
                                        {nextAiOcc.food_item.name}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 truncate text-xs text-savor-aiFg tabular-nums">
                                      ₹
                                      {nextAiOcc.pricing?.total_payable ??
                                        nextAiOcc.total_amount}
                                      {nextReason ? ` · ${nextReason}` : ''}
                                    </div>
                                  </div>
                                  {nextAiOcc.status === 'pending_confirmation' &&
                                    sched.active && (
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => setSwapTargetOcc(nextAiOcc)}
                                        className="shrink-0 border-savor-aiBorder bg-savor-surface text-savor-aiFg"
                                      >
                                        <RefreshCw
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                        Swap
                                      </Button>
                                    )}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </SubtleCard>

                    {/* Holiday Notice */}
                    {sched.active && holidayMatches.length > 0 && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-savor-warningBorder bg-savor-warningBg px-3 py-2 text-xs text-savor-warningFg tabular-nums">
                        <span className="truncate font-semibold">
                          Holiday ahead: {holidayMatches[0].holiday.name} (
                          {formatFriendlyDate(holidayMatches[0].dateStr)})
                        </span>
                        {!holidayMatches[0].isSkipped && (
                          <button
                            type="button"
                            disabled={Boolean(skippingKey)}
                            onClick={() =>
                              handleSkipToggle(sched.id, holidayMatches[0].dateStr, false)
                            }
                            className="shrink-0 font-bold underline hover:opacity-80 disabled:opacity-50"
                          >
                            Skip day
                          </button>
                        )}
                      </div>
                    )}

                    {/* Expandable Upcoming Meals & Skip Controls */}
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

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={isToggling}
                        onClick={() => handleToggle(sched.id)}
                      >
                        {!isToggling &&
                          (sched.active ? (
                            <Pause className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Play className="h-4 w-4" aria-hidden="true" />
                          ))}
                        {sched.active ? 'Pause' : 'Resume'}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/create-schedule?edit=${sched.id}`)}
                        aria-label={`Edit ${sched.title}`}
                        title="Edit plan"
                        className="px-2.5"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/create-schedule?duplicate=${sched.id}`)}
                        aria-label={`Duplicate ${sched.title}`}
                        title="Duplicate plan"
                        className="px-2.5"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmDeleteSchedule(sched)}
                        aria-label={`Delete ${sched.title}`}
                        title="Delete plan"
                        className="px-2.5"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <Link
                      to={sched.selectionMode === 'fixed' ? '/fixed-food' : '/ai-config'}
                      className="text-xs font-semibold text-savor-primary hover:underline"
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

      {/* Visual Swap Dish Modal */}
      <SwapDishModal
        open={Boolean(swapTargetOcc)}
        onClose={() => setSwapTargetOcc(null)}
        currentDish={swapTargetOcc?.food_item || null}
        catalogueItems={catalogueItems}
        budgetCap={swapTargetOcc?.ai_budget || aiPreferences.dailyBudget}
        dietaryType={aiPreferences.dietaryType}
        busy={swapping}
        onPickDish={handlePickSwapDish}
        onSurpriseMe={handleSurpriseSwap}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(confirmDeleteSchedule)}
        onClose={() => setConfirmDeleteSchedule(null)}
        disabled={deleting}
        titleId="delete-schedule-title"
      >
        {confirmDeleteSchedule && (
          <>
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-savor-errorBg text-savor-errorFg">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="delete-schedule-title"
                  className="text-base font-bold text-savor-fg"
                >
                  Delete &ldquo;{confirmDeleteSchedule.title}&rdquo;?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-savor-secondary">
                  Upcoming reminders for this plan will be removed. Already-confirmed and
                  past orders stay safely saved in your Order History.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2.5">
              <Button
                variant="secondary"
                disabled={deleting}
                onClick={() => setConfirmDeleteSchedule(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructiveSolid"
                loading={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete Schedule'}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </main>
  );
}
