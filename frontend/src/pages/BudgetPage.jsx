import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Coffee,
  Cookie,
  Moon,
  RotateCcw,
  Sun,
  Wallet,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { fetchPersonalizedRecommendationsApi } from '../services/aiService.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';

const PERIOD_PRESETS = {
  daily: [120, 160, 220, 300],
  weekly: [600, 800, 1200, 1600],
  monthly: [2000, 3000, 4500, 6000],
};

const DEFAULT_SPLIT = {
  breakfast: 15,
  lunch: 35,
  snacks: 15,
  dinner: 35,
};

const SLOT_META = [
  { key: 'breakfast', label: 'Breakfast', icon: Coffee },
  { key: 'lunch', label: 'Lunch', icon: Sun },
  { key: 'snacks', label: 'Snacks', icon: Cookie },
  { key: 'dinner', label: 'Dinner', icon: Moon },
];

function normalizeSplit(raw) {
  const total =
    Number(raw.breakfast || 0) +
    Number(raw.lunch || 0) +
    Number(raw.snacks || 0) +
    Number(raw.dinner || 0);
  if (total <= 0) return { ...DEFAULT_SPLIT };
  const b = Math.round((Number(raw.breakfast || 0) / total) * 100);
  const l = Math.round((Number(raw.lunch || 0) / total) * 100);
  const s = Math.round((Number(raw.snacks || 0) / total) * 100);
  const d = Math.max(0, 100 - b - l - s);
  return { breakfast: b, lunch: l, snacks: s, dinner: d };
}

export default function BudgetPage() {
  const navigate = useNavigate();
  const { budgetSummary, refreshBudget, updateBudget, showToast } = useMealPlanner();

  const [period, setPeriod] = useState(budgetSummary?.period || 'monthly');
  const [amount, setAmount] = useState(budgetSummary?.limit || 3000);
  const [allocation, setAllocation] = useState(
    budgetSummary?.settings?.meal_allocation || DEFAULT_SPLIT
  );
  const [alertsEnabled, setAlertsEnabled] = useState(
    budgetSummary?.settings?.budget_alerts_enabled !== false
  );
  const [saving, setSaving] = useState(false);
  const [picks, setPicks] = useState([]);

  useEffect(() => {
    if (!budgetSummary) {
      refreshBudget();
      return;
    }
    setPeriod(budgetSummary.period || 'monthly');
    setAmount(budgetSummary.limit || 3000);
    setAllocation(budgetSummary.settings?.meal_allocation || DEFAULT_SPLIT);
    setAlertsEnabled(budgetSummary.settings?.budget_alerts_enabled !== false);
  }, [budgetSummary, refreshBudget]);

  useEffect(() => {
    let cancelled = false;
    fetchPersonalizedRecommendationsApi({ limit: 4 })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.recommendations)) {
          setPicks(res.recommendations);
        }
      })
      .catch(() => {
        if (!cancelled) setPicks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [budgetSummary?.remaining, budgetSummary?.limit]);

  const numericLimit = Math.max(50, Number(amount) || 50);
  const spent = Number(budgetSummary?.spent || 0);
  const planned = Number(budgetSummary?.planned || 0);
  const projected = spent + planned;
  const remaining = Math.max(0, numericLimit - spent);
  const isOver = projected > numericLimit;
  const overBy = Math.max(0, projected - numericLimit);
  const spentPct = Math.min(100, (spent / numericLimit) * 100);
  const plannedPct = Math.min(100 - spentPct, (planned / numericLimit) * 100);
  const daysInPeriod = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;

  const normalizedAllocation = useMemo(() => normalizeSplit(allocation), [allocation]);

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      await updateBudget({
        budget_period: period,
        budget_amount: numericLimit,
        meal_allocation: normalizedAllocation,
        budget_alerts_enabled: alertsEnabled,
      });
    } catch (err) {
      showToast(err?.message || 'Could not save budget settings', 'error');
    } finally {
      setSaving(false);
    }
  }

  function handlePeriodSwitch(nextPeriod) {
    setPeriod(nextPeriod);
    const presets = PERIOD_PRESETS[nextPeriod];
    if (presets && !presets.includes(Number(amount))) {
      setAmount(presets[1]);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Food Budget</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Set a spending limit, split it across meals, and get alerts before overspending.
          </p>
        </div>
        <Button size="sm" loading={saving} disabled={saving} onClick={handleSave}>
          {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
          {saving ? 'Saving...' : 'Save budget'}
        </Button>
      </div>

      {/* Real-Time Budget Meter */}
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              <Wallet className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              <span>{budgetSummary?.rangeLabel || period}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-bold text-savor-fg">
                ₹{remaining.toLocaleString('en-IN')}
              </span>
              <span className="text-sm text-savor-secondary">
                left of ₹{numericLimit.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {isOver && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-savor-warningBorder bg-savor-warningBg px-3 py-1 text-xs font-bold text-savor-warningFg tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              ₹{overBy.toLocaleString('en-IN')} over plan
            </span>
          )}
        </div>

        {/* Segmented Progress Bar */}
        <div
          className="flex h-3 w-full overflow-hidden rounded-full bg-savor-mutedBg"
          role="progressbar"
          aria-valuenow={Math.round(spentPct + plannedPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Budget usage"
        >
          <div
            className="h-full bg-savor-primary transition-all"
            style={{ width: `${spentPct}%` }}
          />
          <div
            className={`h-full transition-all ${
              isOver ? 'bg-savor-warningFg' : 'bg-savor-softBorder'
            }`}
            style={{ width: `${plannedPct}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
          <div className="rounded-xl bg-savor-subtle p-3">
            <div className="text-savor-muted">Spent</div>
            <div className="mt-0.5 text-sm font-bold text-savor-fg">
              ₹{spent.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-savor-subtle p-3">
            <div className="text-savor-muted">Planned</div>
            <div className="mt-0.5 text-sm font-bold text-savor-fg">
              ₹{planned.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-savor-subtle p-3">
            <div className="text-savor-muted">Per meal cap</div>
            <div className="mt-0.5 text-sm font-bold text-savor-primary">
              ₹{Math.round(budgetSummary?.recommendedPerMealCap || 150)}
            </div>
          </div>
        </div>

        {isOver && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-savor-warningBorder bg-savor-warningBg px-4 py-3 text-xs font-medium text-savor-warningFg">
            <span>
              Your planned meals exceed your {period} budget by ₹{overBy.toLocaleString('en-IN')}.
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/fixed-food?filter=picked')}
            >
              See cheaper picks
            </Button>
          </div>
        )}
      </Card>

      {/* Period & Amount Controls */}
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-savor-fg">Budget period</h2>
            <p className="mt-0.5 text-xs text-savor-secondary">
              Choose how you like to track spending.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Budget period"
            className="inline-flex w-fit rounded-xl border border-savor-border bg-savor-mutedBg p-1"
          >
            {['daily', 'weekly', 'monthly'].map((p) => {
              const active = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handlePeriodSwitch(p)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    active
                      ? 'bg-savor-surface text-savor-primary shadow-sm'
                      : 'text-savor-secondary hover:text-savor-fg'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-11 items-center rounded-xl border border-savor-input bg-savor-surface px-3.5 focus-within:border-savor-primary focus-within:ring-2 focus-within:ring-savor-primary/20 sm:w-44">
            <span className="mr-1.5 text-sm font-bold text-savor-secondary">₹</span>
            <input
              type="number"
              min={50}
              max={200000}
              step={10}
              aria-label="Budget limit in rupees"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-transparent text-base font-bold tabular-nums text-savor-fg outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(PERIOD_PRESETS[period] || PERIOD_PRESETS.monthly).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                  Number(amount) === preset
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                }`}
              >
                ₹{preset.toLocaleString('en-IN')}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-savor-border pt-4">
          <span className="text-xs font-semibold text-savor-fg">
            Alert me when planned meals go over budget
          </span>
          <input
            type="checkbox"
            checked={alertsEnabled}
            onChange={(e) => setAlertsEnabled(e.target.checked)}
            className="h-4 w-4 accent-savor-primary"
          />
        </label>
      </Card>

      {/* 4-Slot Meal Distribution */}
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-savor-fg">Meal-slot split</h2>
            <p className="mt-0.5 text-xs text-savor-secondary">
              Distribute your ₹{numericLimit.toLocaleString('en-IN')} {period} budget across meals.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAllocation({ ...DEFAULT_SPLIT })}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Smart auto-split
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SLOT_META.map(({ key, label, icon: Icon }) => {
            const pct = normalizedAllocation[key];
            const rupeeCap = Math.round((numericLimit * pct) / 100);
            const perDay = Math.round(rupeeCap / daysInPeriod);
            return (
              <div
                key={key}
                className="space-y-2 rounded-2xl border border-savor-border bg-savor-subtle p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-savor-fg">
                    <Icon className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                    {label}
                  </span>
                  <span className="text-sm font-bold tabular-nums text-savor-primary">
                    ₹{rupeeCap.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={70}
                  step={5}
                  aria-label={`${label} share percentage`}
                  value={Number(allocation[key] ?? pct)}
                  onChange={(e) =>
                    setAllocation((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-savor-primary"
                />
                <div className="flex items-center justify-between text-xs text-savor-secondary tabular-nums">
                  <span>{pct}% share</span>
                  <span>~₹{perDay}/day</span>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Budget-Matched Picks */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-savor-fg">
            Fits Your Remaining Budget
          </h2>
          <span className="text-xs font-medium text-savor-secondary tabular-nums">
            Cap ₹{Math.round(budgetSummary?.recommendedPerMealCap || 150)}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {picks.map((dish) => (
            <Card key={dish.id} interactive className="flex flex-col overflow-hidden">
              <DishPhoto dish={dish} className="aspect-[4/3] w-full rounded-none" />
              <div className="flex flex-1 flex-col justify-between p-3.5">
                <div>
                  <div className="flex items-center gap-1.5">
                    <FoodTypeBadge dish={dish} />
                    <span className="truncate text-xs font-bold text-savor-fg">
                      {dish.name}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-savor-primary tabular-nums">
                    {dish.reason_tags?.[0] || 'Within budget'}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-savor-border pt-2.5">
                  <span className="text-sm font-bold tabular-nums text-savor-fg">
                    ₹{dish.total_payable}
                  </span>
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(`/create-schedule?dish=${encodeURIComponent(dish.id)}`)
                    }
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
