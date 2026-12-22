import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Heart } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { computeWeeklyOverview } from '../utils/weeklyMetrics.js';
import { formatFriendlyMealTime } from '../utils/istDate.js';
import { StatusBadge } from './ui/Badge.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import SmoothArrow from './ui/SmoothArrow.jsx';
import WeeklyOverviewCard from './WeeklyOverviewCard.jsx';

export default function DashboardRightRail() {
  const navigate = useNavigate();
  const {
    schedules,
    confirmations,
    aiPreferences,
    getCatalogueItemById,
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

  const visibleUpcoming = overview.upcomingMeals.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* A. Weekly Overview Card */}
      <WeeklyOverviewCard compact />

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
            <div className="h-16 rounded-2xl bg-savor-mutedBg savor-shimmer" />
            <div className="h-16 rounded-2xl bg-savor-mutedBg savor-shimmer" />
          </div>
        ) : visibleUpcoming.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-savor-borderStrong bg-savor-subtle p-4 text-center">
            <p className="text-xs text-savor-secondary">
              No meals lined up just yet.
            </p>
            <Link
              to="/create-schedule"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
            >
              Add a meal plan <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {visibleUpcoming.map((item) => {
              const total = item.pricing?.total_payable ?? item.total_amount ?? 0;
              const friendlyTime = formatFriendlyMealTime(
                item.scheduled_date,
                item.preferred_time
              );

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate('/confirmations')}
                  className="group flex w-full items-start gap-2.5 rounded-2xl border border-savor-border bg-savor-surface p-2.5 text-left transition-colors hover:border-savor-softBorder hover:bg-savor-subtle"
                >
                  <DishPhoto
                    dish={item.food_item || item.schedule_title}
                    className="h-11 w-11 rounded-xl"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <FoodTypeBadge dish={item.food_item} />
                      <span className="truncate text-xs font-bold text-savor-fg">
                        {item.food_item?.name || item.schedule_title}
                      </span>
                    </div>

                    <div className="mt-0.5 truncate text-xs text-savor-secondary">
                      {item.food_item?.restaurant_name || 'Partner Restaurant'}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-xs tabular-nums">
                      <span className="text-savor-secondary">
                        {friendlyTime}
                        {total > 0 && (
                          <strong className="ml-1 font-bold text-savor-fg">· ₹{total}</strong>
                        )}
                      </span>
                      <StatusBadge status={item.status} className="px-2 py-0" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between text-xs font-semibold">
          <Link to="/create-schedule" className="text-savor-primary hover:underline">
            New plan
          </Link>
          <Link
            to="/history"
            className="group inline-flex items-center gap-1 text-savor-secondary hover:text-savor-fg hover:underline"
          >
            <span>Order history</span>
            <SmoothArrow size="xs" />
          </Link>
        </div>
      </section>

      <div className="border-t border-savor-border" />

      {/* C. Preferences Tip Card */}
      <section
        aria-label="Food preferences tip"
        className="rounded-2xl border border-savor-border bg-savor-subtle p-4"
      >
        <div className="mb-2.5 grid h-8 w-8 place-items-center rounded-xl bg-savor-softBg text-savor-softFg">
          <Heart className="h-4 w-4" aria-hidden="true" />
        </div>
        <strong className="block text-xs font-bold text-savor-fg">
          Tell us what you love eating.
        </strong>
        <p className="mt-1 text-xs leading-relaxed text-savor-secondary">
          Pick your spice level, favourite cuisines, and budget so every suggestion feels spot-on.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs font-semibold">
          <Link
            to="/ai-config"
            className="inline-flex items-center gap-0.5 text-savor-primary hover:underline"
          >
            Update food prefs <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
