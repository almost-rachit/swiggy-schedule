import React, { useState } from 'react';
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
import { computeSchedulePreview } from '../utils/schedulePreview.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { Badge, ModeBadge, StatusBadge } from '../components/ui/Badge.jsx';
import Modal from '../components/ui/Modal.jsx';
import UpcomingMealHero from '../components/UpcomingMealHero.jsx';
import WeeklyCalendar from '../components/WeeklyCalendar.jsx';
import MonthlyCalendar from '../components/MonthlyCalendar.jsx';

export default function DashboardPage() {
  const navigate = useNavigate();
  const {
    schedules,
    schedulesLoading,
    schedulesError,
    refreshSchedules,
    getCatalogueItemById,
    aiPreferences,
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    confirmOrder,
    skipOrder,
    approveAlternative,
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

  const nextUpcoming =
    confirmations.find(
      (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
    ) || null;

  async function handleToggle(scheduleId) {
    if (togglingId) return;
    setTogglingId(scheduleId);
    try {
      await toggleScheduleActive(scheduleId);
    } catch {
      // Toast already surfaced by context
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
      // Toast already surfaced by context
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
      // Toast already surfaced by context
    } finally {
      setSkippingKey('');
    }
  }

  return (
    <main className="mx-auto max-w-[870px] space-y-8 px-[17px] pt-[27px] min-[761px]:px-[36px] min-[761px]:pt-[40px] min-[1191px]:px-[43px]">
      {/* Greeting & Create Row */}
      <section className="flex items-start justify-between gap-3 min-[761px]:items-center">
        <div>
          <div className="savor-eyebrow">Swiggy Scheduled Meals</div>
          <h1 className="mt-1 savor-page-title">Plan once. Confirm daily.</h1>
          <p className="mt-1 text-xs text-savor-secondary sm:text-sm">
            Your upcoming meal, recurring weekday plans, and budget controls in one place.
          </p>
        </div>

        <Link
          to="/create-schedule"
          aria-label="Create new meal schedule"
          className={buttonClasses({ className: 'px-3 min-[761px]:px-4' })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span className="hidden min-[761px]:inline">New Schedule</span>
        </Link>
      </section>

      {/* Upcoming Meal Hero Card */}
      <UpcomingMealHero
        occurrence={nextUpcoming}
        loading={confirmationsLoading}
        error={confirmationsError}
        onRetry={refreshConfirmations}
        onConfirm={confirmOrder}
        onSkip={skipOrder}
        onApproveAlternative={approveAlternative}
      />

      {/* Weekly Calendar */}
      <WeeklyCalendar
        schedules={schedules}
        confirmations={confirmations}
        onSelectWeekdayForCreate={(wd) => navigate(`/create-schedule?weekday=${wd}`)}
      />

      {/* Monthly Meal Planning Calendar */}
      <MonthlyCalendar schedules={schedules} confirmations={confirmations} />

      {/* Existing Active Schedules List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="savor-eyebrow">Active Plans</div>
            <h2 className="mt-0.5 savor-section-title tabular-nums">
              Your Meal Schedules ({schedules.length})
            </h2>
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

        {schedulesLoading ? (
          <LoadingState message="Loading your active schedules..." />
        ) : schedulesError ? (
          <ErrorState
            title="Could not load schedules"
            description={schedulesError}
            onRetry={refreshSchedules}
          />
        ) : schedules.length === 0 ? (
          <EmptyState
            title="No meal schedules yet"
            description="Create a recurring lunch or dinner schedule for the weekdays you want."
            actionLabel="Create Your First Schedule"
            onAction={() => navigate('/create-schedule')}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {schedules.map((sched) => {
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
                  className={`flex flex-col justify-between p-5 transition-opacity ${
                    sched.active ? '' : 'opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="primary" className="uppercase">
                            {sched.mealType}
                          </Badge>
                          <ModeBadge mode={sched.selectionMode} />
                        </div>
                        <h3 className="mt-2 truncate savor-card-title">{sched.title}</h3>
                      </div>

                      <Badge tone={sched.active ? 'success' : 'neutral'}>
                        {sched.active ? 'Active' : 'Paused'}
                      </Badge>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-savor-secondary tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                        {sched.preferredTime} ({sched.timezone || 'Asia/Kolkata'})
                      </span>
                      <span className="rounded-md bg-savor-mutedBg px-2 py-0.5 text-xs font-semibold text-savor-secondary">
                        {sched.upcomingOccurrencesCount ?? 0} upcoming
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-savor-muted tabular-nums">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {sched.startDate ? `From ${sched.startDate}` : 'Started'} •{' '}
                        {sched.endDate ? `Ends ${sched.endDate}` : 'Ongoing'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((day) => {
                        const selected = sched.weekdays.includes(day.id);
                        return (
                          <span
                            key={day.id}
                            className={`rounded-md px-2 py-1 text-xs font-semibold ${
                              selected
                                ? 'bg-savor-ink text-savor-inverse'
                                : 'bg-savor-mutedBg text-savor-muted'
                            }`}
                          >
                            {day.short}
                          </span>
                        );
                      })}
                    </div>

                    <SubtleCard className="mt-4 p-3 text-xs">
                      {sched.selectionMode === 'fixed' ? (
                        rawFood ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-savor-fg">
                                  {rawFood.name}
                                </div>
                                <div className="truncate text-xs text-savor-secondary">
                                  {rawFood.restaurantName || rawFood.restaurant_name}
                                </div>
                              </div>
                              <div className="shrink-0 text-right font-bold tabular-nums text-savor-fg">
                                ₹{foodTotal}
                                <div className="text-xs font-normal text-savor-muted">
                                  incl. fees
                                </div>
                              </div>
                            </div>
                            {!isDishAvailable && (
                              <div className="inline-flex items-center gap-1.5 rounded-md bg-savor-warningBg px-2 py-1 text-xs font-semibold text-savor-warningFg">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Currently unavailable — edit schedule to pick another dish
                              </div>
                            )}
                            {priceDriftDetected && (
                              <div className="inline-flex items-center gap-1.5 rounded-md bg-savor-warningBg px-2 py-1 text-xs font-semibold text-savor-warningFg tabular-nums">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Price updated: ₹{sched.savedDishPrice} → ₹{foodTotal}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-warningFg">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            Saved dish is no longer in the live catalogue. Edit to select a
                            replacement.
                          </div>
                        )
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-savor-fg">
                              AI Budget Meal ({aiPreferences.dietaryType.toUpperCase()})
                            </div>
                            <div className="truncate text-xs text-savor-secondary">
                              {aiPreferences.preferredCuisines.join(', ') || 'All cuisines'}
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-bold tabular-nums text-savor-primary">
                            ≤ ₹{effectiveBudget}
                          </div>
                        </div>
                      )}
                    </SubtleCard>

                    {/* Holiday Notice */}
                    {sched.active && holidayMatches.length > 0 && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg px-3 py-2 text-xs text-savor-warningFg tabular-nums">
                        <span className="truncate font-semibold">
                          Holiday ahead: {holidayMatches[0].holiday.name} (
                          {holidayMatches[0].dateStr})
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
                            Skip holiday
                          </button>
                        )}
                      </div>
                    )}

                    {/* Expandable Upcoming Occurrences & Skip Controls */}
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
                            ? 'Hide upcoming dates'
                            : `Manage upcoming dates (${schedPreview.upcomingDates.length})`}
                        </button>

                        {isExpanded && (
                          <div className="mt-2 space-y-1.5 rounded-savor-sm border border-savor-border bg-savor-subtle p-2.5 tabular-nums">
                            {schedPreview.upcomingDates.length === 0 ? (
                              <div className="text-xs text-savor-muted">
                                No upcoming dates in current range.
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
                                    className="flex items-center justify-between gap-2 rounded-savor-sm bg-savor-surface px-2.5 py-1.5 text-xs"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-semibold text-savor-fg">
                                        {item.weekdayShort}, {item.dateStr}
                                      </span>
                                      {item.holiday && (
                                        <span className="ml-1.5 text-xs font-semibold text-savor-warningFg">
                                          • {item.holiday.name}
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
                                            ? 'Unskip'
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
                        title="Edit schedule"
                        className="px-2.5"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/create-schedule?duplicate=${sched.id}`)}
                        aria-label={`Duplicate ${sched.title}`}
                        title="Duplicate schedule"
                        className="px-2.5"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmDeleteSchedule(sched)}
                        aria-label={`Delete ${sched.title}`}
                        title="Delete schedule"
                        className="px-2.5"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <Link
                      to={sched.selectionMode === 'fixed' ? '/fixed-food' : '/ai-config'}
                      className="text-xs font-semibold text-savor-primary hover:underline"
                    >
                      {sched.selectionMode === 'fixed' ? 'Browse Menu' : 'Tune AI Budget'}
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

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
                  Future unconfirmed meal reminders for this schedule will be removed. Any
                  already-confirmed and past orders will remain safely preserved in your Order
                  History.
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
