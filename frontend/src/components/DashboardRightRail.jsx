import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Clock3,
  Heart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  computeWeeklyOverview,
  formatShortDateBadge,
} from '../utils/weeklyMetrics.js';
import { StatusBadge } from './ui/Badge.jsx';

export default function DashboardRightRail() {
  const navigate = useNavigate();
  const { schedules, confirmations, confirmationsLoading } = useMealPlanner();

  const overview = useMemo(
    () => computeWeeklyOverview({ schedules, confirmations }),
    [schedules, confirmations]
  );

  const visibleUpcoming = overview.upcomingMeals.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* A. Weekly Overview Card */}
      <section aria-label="Weekly overview">
        <div className="savor-eyebrow">Weekly Overview</div>

        <div className="mt-2.5 rounded-savor border border-savor-border bg-savor-subtle p-4">
          <div className="flex items-baseline justify-between tabular-nums">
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

          <div
            role="progressbar"
            aria-valuenow={overview.completionPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-savor-border"
          >
            <div
              className="h-full rounded-full bg-savor-primary transition-all"
              style={{ width: `${overview.completionPercent}%` }}
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-savor-border pt-3 text-center tabular-nums">
            <div>
              <div className="text-sm font-bold text-savor-fg">
                {overview.totalScheduledThisWeek}
              </div>
              <div className="text-xs font-semibold text-savor-muted">Scheduled</div>
            </div>
            <div>
              <div className="text-sm font-bold text-savor-aiFg">
                {overview.confirmedCount}
              </div>
              <div className="text-xs font-semibold text-savor-muted">Confirmed</div>
            </div>
            <div>
              <div className="text-sm font-bold text-savor-primary">
                {overview.remainingThisWeek}
              </div>
              <div className="text-xs font-semibold text-savor-muted">Remaining</div>
            </div>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-savor-secondary tabular-nums">
            Current week in Asia/Kolkata ({overview.weekStartStr} to {overview.weekEndStr}).
          </p>
        </div>
      </section>

      <div className="border-t border-savor-border" />

      {/* B. Upcoming Meals Card */}
      <section aria-label="Upcoming meals">
        <div className="flex items-center justify-between">
          <div className="savor-eyebrow">Upcoming Meals</div>
          <Link
            to="/confirmations"
            className="text-xs font-semibold text-savor-primary hover:underline"
          >
            View all
          </Link>
        </div>

        {confirmationsLoading ? (
          <div className="mt-3 space-y-2.5">
            <div className="h-14 animate-pulse rounded-savor-sm bg-savor-mutedBg" />
            <div className="h-14 animate-pulse rounded-savor-sm bg-savor-mutedBg" />
          </div>
        ) : visibleUpcoming.length === 0 ? (
          <div className="mt-3 rounded-savor border border-dashed border-savor-borderStrong bg-savor-subtle p-4 text-center">
            <p className="text-xs text-savor-secondary">
              No upcoming meal occurrences yet.
            </p>
            <Link
              to="/create-schedule"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
            >
              Create a schedule <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {visibleUpcoming.map((item) => {
              const badge = formatShortDateBadge(item.scheduled_date);
              const isAi = item.selection_mode === 'ai';
              const total = item.pricing?.total_payable ?? item.total_amount ?? 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate('/confirmations')}
                  className="flex w-full items-start gap-2.5 rounded-savor-sm border border-savor-border bg-savor-surface p-2.5 text-left transition-colors hover:border-savor-primary/60 hover:bg-savor-subtle"
                >
                  {/* Date Badge */}
                  <div className="grid w-10 shrink-0 place-items-center rounded-savor-sm bg-savor-mutedBg py-1 text-center leading-tight tabular-nums">
                    <span className="text-xs font-semibold text-savor-muted">
                      {badge.month}
                    </span>
                    <span className="text-xs font-bold text-savor-fg">
                      {badge.day}
                    </span>
                  </div>

                  {/* Meal Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-savor-fg">
                        {item.food_item?.name || item.schedule_title}
                      </span>
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-md ${
                          isAi
                            ? 'bg-savor-aiBg text-savor-aiFg'
                            : 'bg-savor-activeBg text-savor-primary'
                        }`}
                        title={isAi ? 'AI Pick' : 'Fixed Meal'}
                      >
                        {isAi ? (
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </div>

                    <div className="mt-0.5 truncate text-xs text-savor-secondary">
                      {item.food_item?.restaurant_name || 'Partner Restaurant'} •{' '}
                      <span className="capitalize">{item.meal_type}</span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 text-savor-secondary">
                        <Clock3 className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        {item.preferred_time}
                        {total > 0 && (
                          <strong className="ml-1 font-semibold text-savor-fg">• ₹{total}</strong>
                        )}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between text-xs font-semibold">
          <Link to="/create-schedule" className="text-savor-primary hover:underline">
            My Schedule
          </Link>
          <Link to="/history" className="text-savor-secondary hover:text-savor-fg hover:underline">
            Order History →
          </Link>
        </div>
      </section>

      <div className="border-t border-savor-border" />

      {/* C. Preferences Tip Card */}
      <section
        aria-label="Food preferences tip"
        className="rounded-savor border border-savor-border bg-savor-subtle p-4"
      >
        <div className="mb-2.5 grid h-8 w-8 place-items-center rounded-savor-sm bg-savor-activeBg text-savor-primary">
          <Heart className="h-4 w-4" aria-hidden="true" />
        </div>
        <strong className="block text-xs font-bold text-savor-fg">
          Better preferences, better meal picks.
        </strong>
        <p className="mt-1 text-xs leading-relaxed text-savor-secondary">
          Set your dietary preferences, favourite cuisines and budget to improve AI
          recommendations.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-semibold">
          <Link
            to="/ai-config"
            className="inline-flex items-center gap-0.5 text-savor-primary hover:underline"
          >
            Configure AI &amp; Preferences <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
