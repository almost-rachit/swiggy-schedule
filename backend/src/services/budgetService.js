import { scheduleStore } from '../db/scheduleStore.js';
import { dispatchNotification } from './notificationService.js';
import {
  addDaysToDateStr,
  getTodayIstDateStr,
  getWeekdayFromDateStr,
} from '../utils/timezone.js';

export const DEFAULT_MEAL_ALLOCATION = {
  breakfast: 15,
  lunch: 35,
  snacks: 15,
  dinner: 35,
};

export const VALID_BUDGET_PERIODS = ['daily', 'weekly', 'monthly'];
const MEAL_SLOTS = ['breakfast', 'lunch', 'snacks', 'dinner'];

/**
 * Normalizes a 4-slot meal allocation object (percentages) so every slot is non-negative
 * and the total sums cleanly to exactly 100.
 */
export function normalizeMealAllocation(input) {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_MEAL_ALLOCATION };
  }
  const raw = {};
  let total = 0;
  for (const slot of MEAL_SLOTS) {
    const val = Number(input[slot]);
    const clean = Number.isFinite(val) && val >= 0 ? val : 0;
    raw[slot] = clean;
    total += clean;
  }
  if (total <= 0) {
    return { ...DEFAULT_MEAL_ALLOCATION };
  }
  const out = {};
  let running = 0;
  for (let i = 0; i < MEAL_SLOTS.length; i += 1) {
    const slot = MEAL_SLOTS[i];
    if (i === MEAL_SLOTS.length - 1) {
      out[slot] = Math.max(0, 100 - running);
    } else {
      const pct = Math.round((raw[slot] / total) * 100);
      out[slot] = pct;
      running += pct;
    }
  }
  return out;
}

function getPeriodBoundsIst(period, now = new Date()) {
  const todayIst = getTodayIstDateStr(now);
  const [y, m] = todayIst.split('-').map(Number);

  if (period === 'daily') {
    return {
      startDate: todayIst,
      endDate: todayIst,
      daysInPeriod: 1,
      rangeLabel: 'Today',
      periodKey: `daily:${todayIst}`,
    };
  }

  if (period === 'weekly') {
    const wd = getWeekdayFromDateStr(todayIst);
    // Week starts Sunday (0) and ends Saturday (6) to match Calendar Week view
    const startDate = addDaysToDateStr(todayIst, -wd);
    const endDate = addDaysToDateStr(startDate, 6);
    const fmt = (dStr) => {
      const [yy, mm, dd] = dStr.split('-').map(Number);
      return new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(yy, mm - 1, dd)));
    };
    return {
      startDate,
      endDate,
      daysInPeriod: 7,
      rangeLabel: `${fmt(startDate)} to ${fmt(endDate)}`,
      periodKey: `weekly:${startDate}`,
    };
  }

  // Monthly
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  const startDate = `${y}-${mm}-01`;
  const endDate = `${y}-${mm}-${String(daysInMonth).padStart(2, '0')}`;
  const rangeLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, 1)));

  return {
    startDate,
    endDate,
    daysInPeriod: daysInMonth,
    rangeLabel,
    periodKey: `monthly:${y}-${mm}`,
  };
}

function getSlotFromOccurrence(occ, sched) {
  const mt = String(
    occ.custom_meal_type || occ.meal_type_snapshot || sched?.meal_type || 'lunch'
  ).toLowerCase();
  if (mt === 'breakfast' || mt === 'lunch' || mt === 'snacks' || mt === 'dinner') {
    return mt;
  }
  return 'lunch';
}

export async function getBudgetSummaryForUser(userId, { now = new Date(), dbClient } = {}) {
  const [prefs, occurrences, schedules, orderHistory] = await Promise.all([
    scheduleStore.getFoodPreferences(userId, { dbClient }),
    scheduleStore.listUserOccurrences(userId),
    scheduleStore.listSchedules(userId, { dbClient }),
    scheduleStore.listOrderHistory(userId, { dbClient }),
  ]);

  const period = VALID_BUDGET_PERIODS.includes(prefs.budget_period)
    ? prefs.budget_period
    : 'monthly';
  const limit = Math.max(50, Math.round(Number(prefs.budget_amount ?? 3000)));
  const allocation = normalizeMealAllocation(prefs.meal_allocation);
  const alertsEnabled = prefs.budget_alerts_enabled !== false;

  const { startDate, endDate, daysInPeriod, rangeLabel, periodKey } = getPeriodBoundsIst(
    period,
    now
  );
  const schedById = new Map(schedules.map((s) => [s.id, s]));

  let spent = 0;
  let planned = 0;
  let pendingMealsCount = 0;
  const confirmedOccIds = new Set();

  const slotTotals = {
    breakfast: { spent: 0, planned: 0 },
    lunch: { spent: 0, planned: 0 },
    snacks: { spent: 0, planned: 0 },
    dinner: { spent: 0, planned: 0 },
  };

  for (const occ of occurrences) {
    const d = occ.scheduled_date;
    if (!d || d < startDate || d > endDate) continue;
    const sched = occ.schedule_id ? schedById.get(occ.schedule_id) : null;
    if (sched && !sched.active && occ.status !== 'confirmed') continue;
    const slot = getSlotFromOccurrence(occ, sched);
    const amount = Math.max(0, Math.round(Number(occ.total_amount ?? 0)));

    if (occ.status === 'confirmed') {
      spent += amount;
      slotTotals[slot].spent += amount;
      confirmedOccIds.add(occ.id);
    } else if (occ.status === 'pending_confirmation' || occ.status === 'unavailable') {
      planned += amount;
      slotTotals[slot].planned += amount;
      pendingMealsCount += 1;
    }
  }

  // Include confirmed order_history rows inside period that aren't already counted above
  for (const h of orderHistory || []) {
    if (!h || h.order_status !== 'confirmed') continue;
    if (h.scheduled_order_id && confirmedOccIds.has(h.scheduled_order_id)) continue;
    const ts = h.ordered_at || h.created_at;
    if (!ts) continue;
    const dStr = getTodayIstDateStr(new Date(ts));
    if (dStr < startDate || dStr > endDate) continue;
    const amt = Math.max(0, Math.round(Number(h.total_amount ?? 0)));
    spent += amt;
    slotTotals.lunch.spent += amt;
  }

  const projectedTotal = spent + planned;
  const remaining = Math.max(0, limit - spent);
  const remainingAfterPlanned = limit - projectedTotal;
  const isOverBudget = projectedTotal > limit;
  const overBudgetBy = Math.max(0, projectedTotal - limit);

  // Dynamic recommended per-meal cap based on remaining cash and upcoming meals
  const basePerMeal = Number(prefs.daily_budget || 150);
  const recommendedPerMealCap =
    pendingMealsCount > 0
      ? Math.max(60, Math.round(Math.min(basePerMeal, remaining / pendingMealsCount)))
      : Math.max(60, Math.round(Math.min(basePerMeal, remaining > 0 ? remaining : basePerMeal)));

  // Per-slot breakdown summing cleanly to limit
  let allocatedRunning = 0;
  const slots = MEAL_SLOTS.map((slot, idx) => {
    const pct = allocation[slot];
    const allocatedCap =
      idx === MEAL_SLOTS.length - 1
        ? Math.max(0, limit - allocatedRunning)
        : Math.round((limit * pct) / 100);
    allocatedRunning += allocatedCap;
    const sSpent = slotTotals[slot].spent;
    const sPlanned = slotTotals[slot].planned;
    const sRemaining = allocatedCap - (sSpent + sPlanned);
    return {
      slot,
      label: slot.charAt(0).toUpperCase() + slot.slice(1),
      percentage: pct,
      allocatedCap,
      perDayEstimate: Math.round(allocatedCap / Math.max(1, daysInPeriod)),
      spent: sSpent,
      planned: sPlanned,
      remaining: sRemaining,
      isOver: sRemaining < 0,
    };
  });

  return {
    settings: {
      budget_period: period,
      budget_amount: limit,
      meal_allocation: allocation,
      budget_alerts_enabled: alertsEnabled,
    },
    period,
    periodKey,
    rangeLabel,
    startDate,
    endDate,
    daysInPeriod,
    limit,
    spent,
    planned,
    projectedTotal,
    remaining,
    remainingAfterPlanned,
    pendingMealsCount,
    isOverBudget,
    overBudgetBy,
    recommendedPerMealCap,
    slots,
  };
}

export async function maybeEmitOverBudgetAlert(userId, summary, { now = new Date() } = {}) {
  if (!summary || !summary.isOverBudget || !summary.settings?.budget_alerts_enabled) {
    return { emitted: false };
  }
  const periodLabel = summary.period;
  const res = await dispatchNotification({
    userId,
    category: 'budget',
    severity: 'warning',
    title: `Over ${periodLabel} budget`,
    message: `Planned meals are ₹${summary.overBudgetBy.toLocaleString('en-IN')} over your ₹${summary.limit.toLocaleString('en-IN')} limit`,
    actionUrl: '/budget',
    actionLabel: 'Adjust',
    dedupeKey: `budget_over:${summary.periodKey}:${Math.round(summary.overBudgetBy / 50)}`,
    critical: false,
    now,
  });
  return { emitted: Boolean(res?.dispatched) };
}

export async function updateBudgetSettingsForUser(userId, updates, { now = new Date(), dbClient } = {}) {
  const existing = await scheduleStore.getFoodPreferences(userId, { dbClient });

  const nextPeriod =
    updates.budget_period !== undefined ? String(updates.budget_period).toLowerCase() : existing.budget_period || 'monthly';
  if (!VALID_BUDGET_PERIODS.includes(nextPeriod)) {
    const err = new Error("budget_period must be 'daily', 'weekly', or 'monthly'");
    err.statusCode = 400;
    throw err;
  }

  const rawAmount = updates.budget_amount !== undefined ? Number(updates.budget_amount) : Number(existing.budget_amount ?? 3000);
  if (!Number.isFinite(rawAmount) || rawAmount < 50 || rawAmount > 200000) {
    const err = new Error('budget_amount must be between ₹50 and ₹2,00,000');
    err.statusCode = 400;
    throw err;
  }

  const nextAllocation =
    updates.meal_allocation !== undefined
      ? normalizeMealAllocation(updates.meal_allocation)
      : normalizeMealAllocation(existing.meal_allocation);

  const nextAlerts =
    updates.budget_alerts_enabled !== undefined
      ? Boolean(updates.budget_alerts_enabled)
      : existing.budget_alerts_enabled !== false;

  await scheduleStore.upsertFoodPreferences(
    userId,
    {
      ...existing,
      budget_period: nextPeriod,
      budget_amount: Math.round(rawAmount),
      meal_allocation: nextAllocation,
      budget_alerts_enabled: nextAlerts,
    },
    { dbClient }
  );

  const summary = await getBudgetSummaryForUser(userId, { now, dbClient });
  await maybeEmitOverBudgetAlert(userId, summary, { now });
  return summary;
}
