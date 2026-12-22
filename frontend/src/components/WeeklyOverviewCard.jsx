import React, { useMemo } from 'react';
import { CalendarDays, IndianRupee } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { computeWeeklyOverview } from '../utils/weeklyMetrics.js';
import { formatShortIstDate, getTodayIstDateStr } from '../utils/istDate.js';

/**
 * Reusable Weekly Overview card summarizing this IST week's confirmed,
 * upcoming, skipped meals, and estimated weekly spend.
 */
export default function WeeklyOverviewCard({ compact = false, className = '' }) {
  const {
    schedules,
    confirmations,
    aiPreferences,
    getCatalogueItemById,
    schedulesLoading,
    confirmationsLoading,
  } = useMealPlanner();

  const overview = useMemo(
    () =>
      computeWeeklyOverview({
        schedules,
        confirmations,
        aiPreferences,
        getCatalogueItemById,
      }),
    [schedules, confirmations, aiPreferences, getCatalogueItemById]
  );

  const todayLabel = useMemo(
    () => formatShortIstDate(getTodayIstDateStr()),
    []
  );

  const isLoading = (schedulesLoading || confirmationsLoading) && schedules.length === 0;

  if (isLoading) {
    return (
      <section aria-label="Weekly overview" className={className}>
        <div className="savor-eyebrow">Weekly Overview</div>
        <div className="mt-2.5 h-36 animate-pulse rounded-savor border border-savor-border bg-savor-subtle" />
      </section>
    );
  }

  return (
    <section aria-label="Weekly overview" className={className}>
      <div className="flex items-center justify-between gap-2">
        <div className="savor-eyebrow whitespace-nowrap">Weekly Overview</div>
        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-savor-muted tabular-nums">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {todayLabel}
        </span>
      </div>

      <div className="mt-2.5 rounded-savor border border-savor-border bg-savor-surface p-4 shadow-savor-sm">
        <div className="flex items-baseline justify-between gap-2 tabular-nums">
          <span className="text-2xl font-bold tracking-tight text-savor-fg">
            {overview.confirmedCount}
            <span className="text-sm font-semibold text-savor-muted">
              {' '}
              / {overview.totalScheduledThisWeek}
            </span>
          </span>
          <span className="text-xs font-semibold text-savor-primary">
            {overview.completionPercent}% confirmed
          </span>
        </div>

        {/* Progress Track */}
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-savor-mutedBg">
          <div
            className="h-full rounded-full bg-savor-primary transition-[width] duration-300"
            style={{ width: `${overview.completionPercent}%` }}
          />
        </div>

        {/* Key Metrics */}
        <div
          className={`mt-3.5 grid gap-2 border-t border-savor-border pt-3 tabular-nums ${
            compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          <div className="rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-center">
            <div className="text-sm font-bold text-savor-primary">
              {overview.upcomingCount}
            </div>
            <div className="text-xs font-semibold text-savor-muted">Upcoming</div>
          </div>

          <div className="rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-center">
            <div className="text-sm font-bold text-savor-aiFg">
              {overview.confirmedCount}
            </div>
            <div className="text-xs font-semibold text-savor-muted">Confirmed</div>
          </div>

          <div className="rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-center">
            <div className="text-sm font-bold text-savor-fg">
              {overview.skippedCount}
            </div>
            <div className="text-xs font-semibold text-savor-muted">Skipped</div>
          </div>

          <div className="rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-center">
            <div className="inline-flex items-center justify-center gap-0.5 text-sm font-bold text-savor-fg">
              <IndianRupee className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              {overview.estimatedWeeklySpend.toLocaleString('en-IN')}
            </div>
            <div className="text-xs font-semibold text-savor-muted">Est. Weekly</div>
          </div>
        </div>

        {overview.studentRewardsSavedThisWeek > 0 && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-savor-sm border border-savor-successBorder bg-savor-successBg px-3 py-1.5 text-xs font-semibold text-savor-successFg tabular-nums">
            <span>Student Rewards · Campus Batch</span>
            <span>Saved ₹{overview.studentRewardsSavedThisWeek} delivery</span>
          </div>
        )}
      </div>
    </section>
  );
}
