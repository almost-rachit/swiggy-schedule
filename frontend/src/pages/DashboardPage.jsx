import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Plus, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { getIstGreeting, getTodayIstDateStr } from '../utils/istDate.js';
import { computeWeeklyOverview } from '../utils/weeklyMetrics.js';
import { buttonClasses } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import SwapDishModal from '../components/SwapDishModal.jsx';
import UpcomingMealHero from '../components/UpcomingMealHero.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const {
    schedules,
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    catalogueItems,
    getCatalogueItemById,
    aiPreferences,
    confirmOrder,
    confirmAllOrders,
    budgetSummary,
    refreshBudget,
    skipOrder,
    approveAlternative,
    regenerateOccurrence,
  } = useMealPlanner();

  const [swapTargetOcc, setSwapTargetOcc] = useState(null);
  const [swapping, setSwapping] = useState(false);

  const todayIst = getTodayIstDateStr();
  useEffect(() => {
    refreshBudget();
  }, [refreshBudget]);
  const { greeting } = useMemo(() => getIstGreeting(), []);
  const displayName = (user?.name || '').trim() || 'Demo Student';
  const todayLabel = useMemo(() => {
    const [y, m, d] = todayIst.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }, [todayIst]);

  const actionableQueue = useMemo(
    () =>
      confirmations.filter(
        (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
      ),
    [confirmations]
  );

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
    <main className="mx-auto w-full max-w-4xl min-w-0 space-y-7 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-9">
      {/* 1. Compact Personalized Header */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="savor-page-title">
            {greeting}, {displayName}
          </h1>
          <p className="mt-1 text-sm text-savor-secondary tabular-nums">
            {todayLabel}
          </p>
        </div>

        <Link
          to="/create-schedule"
          aria-label="Create new meal schedule"
          className={buttonClasses({ className: 'min-h-[40px] shrink-0 px-4' })}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Schedule</span>
        </Link>
      </section>

      {/* 2. Today's Upcoming Meal + Prominent Confirmation Deadline */}
      <UpcomingMealHero
        occurrences={actionableQueue}
        loading={confirmationsLoading}
        error={confirmationsError}
        onRetry={refreshConfirmations}
        onConfirm={confirmOrder}
        onConfirmAll={
          actionableQueue.length >= 2
            ? () => confirmAllOrders(actionableQueue.map((o) => o.id))
            : null
        }
        onSkip={skipOrder}
        onApproveAlternative={approveAlternative}
        onOpenSwap={(occ) => setSwapTargetOcc(occ)}
      />

      {/* Live Swiggy-Style Order Status Tracker when a Today meal is confirmed (#14) */}
      {(() => {
        const confirmedToday = confirmations.find(
          (c) => c.status === 'confirmed' && c.scheduled_date === getTodayIstDateStr()
        );
        if (!confirmedToday) return null;
        return (
          <Card className="space-y-3 border-savor-successBorder bg-savor-successBg/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-savor-fg">
                Live Order Tracker · Arriving ~1:00 PM
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-savor-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-savor-primary" aria-hidden="true" />
                Live via Swiggy MCP
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
              {[
                'Confirmed',
                'Kitchen Prepping',
                'Batched for Hostel Gate',
                'Out for Delivery',
              ].map((step, idx) => (
                <div
                  key={step}
                  className={`rounded-lg border px-2 py-1.5 font-semibold ${
                    idx <= 1
                      ? 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary'
                  }`}
                >
                  {step}
                </div>
              ))}
            </div>
            <div className="text-[11px] text-savor-secondary">
              Drop point: Hostel Block B, Campus Gate
            </div>
          </Card>
        );
      })()}

      {/* 3. Clean Weekly Spending Summary Strip */}
      <section aria-label="Weekly summary">
        <Card className="grid divide-y divide-savor-border p-1 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="flex items-center gap-3.5 px-5 py-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-softBg text-savor-softFg">
              <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 tabular-nums">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-savor-secondary">
                <span>Remaining Budget</span>
                {budgetSummary?.isOverBudget && (
                  <span className="rounded-full bg-savor-warningBg px-2 py-0.5 text-[11px] font-bold text-savor-warningFg">
                    ₹{budgetSummary.overBudgetBy} over plan
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xl font-bold text-savor-fg">
                ₹
                {(
                  budgetSummary?.remaining ??
                  overview.estimatedWeeklySpend
                ).toLocaleString('en-IN')}{' '}
                {budgetSummary && (
                  <span className="text-xs font-normal text-savor-muted">
                    left
                  </span>
                )}
              </div>
              {budgetSummary ? (
                <div className="mt-1.5 space-y-1">
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-savor-mutedBg">
                    <div
                      className="h-full bg-savor-primary"
                      style={{
                        width: `${Math.min(
                          100,
                          (budgetSummary.spent / Math.max(1, budgetSummary.limit)) * 100
                        )}%`,
                      }}
                    />
                    <div
                      className={`h-full ${
                        budgetSummary.isOverBudget ? 'bg-savor-warningFg' : 'bg-savor-softBorder'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          (budgetSummary.planned / Math.max(1, budgetSummary.limit)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-savor-secondary">
                    ₹{(Number(budgetSummary.spent) || 0).toLocaleString('en-IN')} spent · ₹
                    {(Number(budgetSummary.planned) || 0).toLocaleString('en-IN')} planned · of ₹
                    {(Number(budgetSummary.limit) || 0).toLocaleString('en-IN')} {budgetSummary.period}
                  </div>
                </div>
              ) : (
                <div className="text-[11px] text-savor-muted">This week</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3.5 px-5 py-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-aiBg text-savor-aiFg">
              <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="tabular-nums">
              <div className="text-xs font-semibold text-savor-secondary">
                Meals Lined Up
              </div>
              {(() => {
                const pendingCount = Number(actionableQueue.length) || 0;
                const confirmedCount = Number(overview?.confirmedCount) || 0;
                const totalLinedUp = pendingCount + confirmedCount;
                return (
                  <>
                    <div className="mt-0.5 text-xl font-bold text-savor-fg">
                      {totalLinedUp} meal{totalLinedUp === 1 ? '' : 's'}
                    </div>
                    <div className="text-[11px] text-savor-muted">
                      {pendingCount > 0
                        ? `${pendingCount} waiting on you · ${confirmedCount} confirmed`
                        : `${confirmedCount} confirmed · All caught up`}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          <div className="flex flex-col justify-center gap-2 px-5 py-4">
            <Link
              to="/budget"
              className="inline-flex items-center justify-between text-xs font-bold text-savor-fg transition-colors hover:text-savor-primary"
            >
              <span>Adjust budget</span>
              <ArrowRight className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            </Link>
            <Link
              to="/calendar"
              className="inline-flex items-center justify-between text-xs font-bold text-savor-fg transition-colors hover:text-savor-primary"
            >
              <span>Open Calendar</span>
              <ArrowRight className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            </Link>
            <Link
              to="/schedules"
              className="inline-flex items-center justify-between text-xs font-bold text-savor-fg transition-colors hover:text-savor-primary"
            >
              <span>Manage Schedules</span>
              <ArrowRight className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            </Link>
          </div>
        </Card>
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
    </main>
  );
}
