import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Pause,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  fetchAutomationStatus,
  runAutomationCycleNow,
} from '../services/automationService.js';
import { PLATFORM_FEE } from '../utils/constants.js';
import { getTodayIstDateStr } from '../utils/istDate.js';
import { computeSchedulePreview } from '../utils/schedulePreview.js';
import Button from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { Badge } from './ui/Badge.jsx';

export function computeScheduleAlertsSummary(
  schedules = [],
  { getCatalogueItemById, aiPreferences } = {}
) {
  let priceDriftCount = 0;
  let unavailableCount = 0;
  let holidayWarningCount = 0;
  const affectedIds = new Set();

  for (const sched of schedules) {
    let hasAlert = false;
    if (sched.selectionMode === 'fixed') {
      const liveFood =
        sched.fixedFoodId && getCatalogueItemById
          ? getCatalogueItemById(sched.fixedFoodId)
          : null;
      const rawFood = liveFood || sched.fixedFoodItem || null;
      const foodTotal = rawFood
        ? liveFood?.totalPayable ??
          rawFood.total_payable ??
          Number(rawFood.price || 0) + Number(rawFood.delivery_fee ?? 15) + PLATFORM_FEE
        : 0;
      const isDishAvailable = rawFood
        ? liveFood
          ? liveFood.available
          : Boolean(rawFood.availability_status) && Boolean(rawFood.restaurant_available)
        : false;

      if (!rawFood || !isDishAvailable) {
        unavailableCount += 1;
        hasAlert = true;
      }
      if (
        sched.savedDishPrice !== null &&
        sched.savedDishPrice !== undefined &&
        foodTotal > 0 &&
        Math.abs(foodTotal - sched.savedDishPrice) > 0.01
      ) {
        priceDriftCount += 1;
        hasAlert = true;
      }
    }

    if (sched.active) {
      const preview = computeSchedulePreview({
        startDate: sched.startDate,
        endDate: sched.endDate,
        noEndDate: !sched.endDate,
        weekdays: sched.weekdays,
        preferredTime: sched.preferredTime,
        perMealPrice: sched.aiBudget || aiPreferences?.dailyBudget || 150,
        skippedDates: sched.skippedDates,
        occurrences: sched.upcomingOccurrences,
        previewLimit: 5,
      });
      if (preview.holidaysInPreview.some((h) => !h.isSkipped)) {
        holidayWarningCount += 1;
        hasAlert = true;
      }
    }

    if (hasAlert) {
      affectedIds.add(sched.id);
    }
  }

  return {
    affectedIds,
    totalAlertSchedules: affectedIds.size,
    priceDriftCount,
    unavailableCount,
    holidayWarningCount,
  };
}

/**
 * Calm, scannable Autopilot status strip with progressive disclosure for
 * engine telemetry and recent automation activity logs.
 */
export default function AutomationStatusSection({
  schedules = [],
  confirmations = [],
  aiPreferences = null,
  getCatalogueItemById = null,
  schedulesLoading = false,
  onRefreshAll,
  onFilterAlerts,
}) {
  const navigate = useNavigate();
  const { refreshNotifications, pauseAllSchedules, resumeAllSchedules } = useMealPlanner();
  const [statusData, setStatusData] = useState(null);
  const [engineLoading, setEngineLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchAutomationStatus();
      setStatusData(data);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setEngineLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const todayStr = getTodayIstDateStr();

  const summary = useMemo(() => {
    const activeCount = schedules.filter((s) => s.active).length;
    const pausedCount = schedules.length - activeCount;

    const skippedKeys = new Set();
    for (const s of schedules) {
      for (const d of s.skippedDates || []) {
        if (d >= todayStr) skippedKeys.add(`${s.id}::${d}`);
      }
    }
    for (const occ of confirmations) {
      if (occ.status === 'skipped' && occ.scheduled_date >= todayStr) {
        skippedKeys.add(`${occ.schedule_id || occ.id}::${occ.scheduled_date}`);
      }
    }

    const alerts = computeScheduleAlertsSummary(schedules, {
      getCatalogueItemById,
      aiPreferences,
    });

    return {
      activeCount,
      pausedCount,
      skippedCount: skippedKeys.size,
      alerts,
    };
  }, [schedules, confirmations, aiPreferences, getCatalogueItemById, todayStr]);

  async function handleRefreshNow() {
    if (running) return;
    setRunning(true);
    setFeedback(null);
    try {
      const res = await runAutomationCycleNow();
      await Promise.all([loadStatus(), refreshNotifications()]);
      if (onRefreshAll) await onRefreshAll();
      const reminders = res.result?.reminders_sent || 0;
      const alerts = res.result?.alerts_sent || 0;
      setFeedback({
        type: 'success',
        text:
          reminders + alerts > 0
            ? `Updated: ${reminders} new reminder${reminders === 1 ? '' : 's'}, ${alerts} alert${alerts === 1 ? '' : 's'}.`
            : 'All caught up — everything looks good.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setRunning(false);
    }
  }

  async function handleToggleAll() {
    if (bulkBusy || schedules.length === 0) return;
    setBulkBusy(true);
    setFeedback(null);
    try {
      if (summary.activeCount > 0) {
        await pauseAllSchedules();
      } else {
        await resumeAllSchedules();
      }
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBulkBusy(false);
    }
  }

  const isLoading = schedulesLoading && schedules.length === 0;
  const hasNoSchedules = !schedulesLoading && schedules.length === 0;
  const allPaused = !schedulesLoading && schedules.length > 0 && summary.activeCount === 0;

  return (
    <section aria-label="Autopilot status" className="space-y-2.5">
      <Card className="p-4">
        {isLoading ? (
          <div className="h-10 animate-pulse rounded-savor-sm bg-savor-mutedBg" />
        ) : hasNoSchedules ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-savor-secondary">
              No recurring schedules active yet.
            </span>
            <Button size="sm" onClick={() => navigate('/create-schedule')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create First Schedule
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Single-row summary strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-savor-fg">
                  <Cpu className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                  <span>Autopilot</span>
                  <Badge tone={allPaused ? 'neutral' : statusData?.worker?.running ? 'success' : 'neutral'}>
                    {allPaused
                      ? 'Paused'
                      : engineLoading
                      ? 'Checking'
                      : statusData?.worker?.running
                      ? 'On'
                      : 'Ready'}
                  </Badge>
                </span>

                <span className="font-semibold text-savor-fg">
                  {summary.activeCount} Active
                  {summary.pausedCount > 0 && (
                    <span className="font-normal text-savor-secondary">
                      {' '}
                      • {summary.pausedCount} Paused
                    </span>
                  )}
                </span>

                {summary.skippedCount > 0 && (
                  <span className="text-savor-secondary">
                    {summary.skippedCount} skipped
                  </span>
                )}

                {summary.alerts.totalAlertSchedules > 0 && onFilterAlerts && (
                  <button
                    type="button"
                    onClick={onFilterAlerts}
                    className="inline-flex items-center gap-1 rounded-full border border-savor-warningBorder bg-savor-warningBg px-2.5 py-0.5 text-xs font-semibold text-savor-warningFg hover:opacity-90"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {summary.alerts.totalAlertSchedules} alert
                    {summary.alerts.totalAlertSchedules === 1 ? '' : 's'} →
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleToggleAll}
                  loading={bulkBusy}
                  disabled={running || bulkBusy}
                >
                  {!bulkBusy &&
                    (summary.activeCount > 0 ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    ))}
                  {summary.activeCount > 0 ? 'Pause all' : 'Resume all'}
                </Button>

                <Link
                  to="/notifications/preferences"
                  aria-label="Alert settings"
                  className="inline-flex h-8 items-center gap-1.5 rounded-savor-sm border border-savor-border bg-savor-surface px-2.5 text-xs font-semibold text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Alerts</span>
                </Link>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleRefreshNow}
                  loading={running}
                  disabled={engineLoading}
                >
                  {!running && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  {running ? 'Refreshing...' : 'Refresh'}
                </Button>

                <button
                  type="button"
                  aria-expanded={showDetails}
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="inline-flex h-8 items-center gap-1 rounded-savor-sm px-2 text-xs font-semibold text-savor-secondary hover:bg-savor-mutedBg hover:text-savor-fg"
                >
                  Details
                  {showDetails ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {allPaused && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-savor-warningBorder bg-savor-warningBg px-3.5 py-2.5 text-xs font-semibold text-savor-warningFg">
                <span className="inline-flex items-center gap-2">
                  <PauseCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Meals paused — enjoying a break.
                </span>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={handleToggleAll}
                  className="font-bold underline hover:opacity-80 disabled:opacity-50"
                >
                  Resume all
                </button>
              </div>
            )}

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={`rounded-savor-sm border px-3 py-2 text-xs font-medium ${
                  feedback.type === 'error'
                    ? 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
                    : 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Plain-English human summary (no raw backend tick logs) */}
            {showDetails && (
              <div className="border-t border-savor-border pt-3 text-xs leading-relaxed text-savor-secondary">
                <p>
                  {allPaused
                    ? 'Your meal plans are currently paused. Resume anytime to restart reminders before lunch or dinner.'
                    : "Your next meal check runs automatically before your scheduled delivery time. You'll always get a heads-up before anything is ordered."}
                </p>
              </div>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
