import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  Leaf,
  PackageCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { CAMPUS_EVENTS } from '../utils/holidays.js';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';

const DAY_FORECAST = [
  { day: 'Mon', lunch: 48, dinner: 62, label: 'Normal' },
  { day: 'Tue', lunch: 54, dinner: 66, label: 'High' },
  { day: 'Wed', lunch: 51, dinner: 64, label: 'High' },
  { day: 'Thu', lunch: 56, dinner: 71, label: 'Peak' },
  { day: 'Fri', lunch: 44, dinner: 38, label: 'Low (skips)' },
  { day: 'Sat', lunch: 32, dinner: 49, label: 'Weekend' },
  { day: 'Sun', lunch: 30, dinner: 52, label: 'Weekend' },
];

const PREP_TIPS = [
  {
    id: 'prep-1',
    title: 'Prep +20% Paneer gravy on Thu',
    detail: 'Recurring orders peak Thursday 8:30 PM at Hostel Block B.',
  },
  {
    id: 'prep-2',
    title: 'Trim Friday dinner stock by ~30%',
    detail: 'Historical skip pattern shows students dine out on Fridays.',
  },
  {
    id: 'prep-3',
    title: 'Shift 2 staff to 11 PM to 1 AM (Dec 28 to 30)',
    detail: 'End-Sem Exam Break drives late-night Maggi & sandwich demand.',
  },
];

export default function PartnerDashboardPage() {
  const { catalogueItems, schedules, confirmations } = useMealPlanner();
  const [availabilityOverrides, setAvailabilityOverrides] = useState({});

  const liveStats = useMemo(() => {
    const activeRecurring = schedules.filter((s) => s.active).length;
    const confirmedCount = confirmations.filter((c) => c.status === 'confirmed').length;
    const skippedCount = confirmations.filter((c) => c.status === 'skipped').length;
    const wasteKg = ((skippedCount * 350) / 1000).toFixed(1);
    return { activeRecurring, confirmedCount, skippedCount, wasteKg };
  }, [schedules, confirmations]);

  const maxTotal = Math.max(...DAY_FORECAST.map((d) => d.lunch + d.dinner), 1);

  const popularDishes = useMemo(() => {
    return catalogueItems.slice(0, 5).map((item, idx) => {
      const overridden = availabilityOverrides[item.id];
      const available =
        overridden !== undefined
          ? overridden
          : Boolean(item.available !== false && item.availability_status !== false);
      return {
        ...item,
        available,
        forecastMeals: 46 - idx * 6,
      };
    });
  }, [catalogueItems, availabilityOverrides]);

  function toggleAvailability(id, current) {
    setAvailabilityOverrides((prev) => ({ ...prev, [id]: !current }));
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="neutral">Partner Portal · Demo View</Badge>
          <h1 className="savor-page-title mt-2">Restaurant Operations &amp; Forecasting</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Advance demand visibility, recurring order counts, and wastage signals for campus kitchens.
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Operations summary" className="grid grid-cols-2 gap-3 tabular-nums lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <CalendarClock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            Expected recurring
          </div>
          <div className="mt-1 text-2xl font-bold text-savor-fg">
            {340 + liveStats.activeRecurring * 12}
          </div>
          <div className="mt-0.5 text-xs text-savor-successFg">Meals/week (Hostel Block B)</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <CheckCircle2 className="h-3.5 w-3.5 text-savor-successFg" aria-hidden="true" />
            Pre-confirmed today
          </div>
          <div className="mt-1 text-2xl font-bold text-savor-fg">
            {82 + liveStats.confirmedCount}
          </div>
          <div className="mt-0.5 text-xs text-savor-muted">Zero guesswork before prep</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <TrendingDown className="h-3.5 w-3.5 text-savor-warningFg" aria-hidden="true" />
            Early cancellations
          </div>
          <div className="mt-1 text-2xl font-bold text-savor-fg">
            {6 + liveStats.skippedCount}
          </div>
          <div className="mt-0.5 text-xs text-savor-secondary">Flagged before cutoff</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <Leaf className="h-3.5 w-3.5 text-savor-successFg" aria-hidden="true" />
            Wastage avoided
          </div>
          <div className="mt-1 text-2xl font-bold text-savor-successFg">
            {(18.4 + Number(liveStats.wasteKg)).toFixed(1)} kg
          </div>
          <div className="mt-0.5 text-xs text-savor-muted">This month via early skips</div>
        </Card>
      </section>

      {/* 7-Day Predictive Demand Forecast */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-savor-fg">7-day demand forecast (Lunch &amp; Dinner)</h2>
          </div>
          <span className="text-xs text-savor-secondary">Predicted by campus schedule + skip history</span>
        </div>

        <div className="grid grid-cols-7 gap-2 pt-2 text-center text-xs tabular-nums">
          {DAY_FORECAST.map((d) => {
            const total = d.lunch + d.dinner;
            const heightPct = Math.max(18, Math.round((total / maxTotal) * 100));
            return (
              <div key={d.day} className="flex flex-col items-center gap-1.5">
                <span className="font-bold text-savor-fg">{total}</span>
                <div className="flex h-28 w-full max-w-[44px] items-end overflow-hidden rounded-lg bg-savor-subtle p-1">
                  <div
                    className="w-full rounded-md bg-savor-primary transition-all"
                    style={{ height: `${heightPct}%` }}
                    title={`${d.day}: ${d.lunch} lunch, ${d.dinner} dinner`}
                  />
                </div>
                <span className="font-semibold text-savor-fg">{d.day}</span>
                <span className="hidden text-[10px] text-savor-muted sm:inline">{d.label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Prep Recommendations + Live Dish Availability */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-savor-fg">Ingredient &amp; staffing guidance</h2>
          </div>
          <div className="space-y-2.5">
            {PREP_TIPS.map((tip) => (
              <div
                key={tip.id}
                className="rounded-xl border border-savor-border bg-savor-subtle p-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-savor-fg">
                  <TrendingUp className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                  {tip.title}
                </div>
                <p className="mt-0.5 text-xs text-savor-secondary">{tip.detail}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              <h2 className="text-base font-bold text-savor-fg">Popular dishes &amp; stock control</h2>
            </div>
            <span className="text-[11px] text-savor-muted">Tap to toggle</span>
          </div>
          <div className="divide-y divide-savor-border">
            {popularDishes.map((dish) => (
              <div key={dish.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-bold text-savor-fg">{dish.name}</div>
                  <div className="text-savor-secondary tabular-nums">
                    {dish.restaurant_name} · ~{dish.forecastMeals} forecast/wk
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleAvailability(dish.id, dish.available)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    dish.available
                      ? 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
                      : 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
                  }`}
                >
                  {dish.available ? 'In stock' : 'Sold out'}
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Upcoming Exam & Holiday Demand Shifts */}
      <Card className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-savor-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-savor-fg">Campus event demand alerts</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {CAMPUS_EVENTS.map((evt) => (
            <div key={evt.id} className="rounded-xl border border-savor-border bg-savor-subtle p-3 text-xs">
              <div className="font-bold text-savor-fg">{evt.title}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-savor-primary">{evt.dateRange}</div>
              <p className="mt-1 text-savor-secondary">{evt.note}</p>
            </div>
          ))}
        </div>
      </Card>
    </main>
  );
}
