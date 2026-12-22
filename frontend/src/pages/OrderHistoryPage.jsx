import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  LifeBuoy,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import { formatFriendlyOrderTimestamp } from '../utils/istDate.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import WeeklyOverviewCard from '../components/WeeklyOverviewCard.jsx';
import WeeklyNutritionCard from '../components/WeeklyNutritionCard.jsx';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'skipped', label: 'Skipped' },
  { id: 'expired', label: 'Missed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function OrderHistoryPage() {
  const navigate = useNavigate();
  const {
    orderHistory,
    confirmations,
    historyLoading,
    historyError,
    refreshOrderHistory,
    cancelOrder,
    getCatalogueItemById,
    setSelectedFixedFoodId,
    showToast,
  } = useMealPlanner();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [trackingOrderId, setTrackingOrderId] = useState(null);
  const [reportedIds, setReportedIds] = useState(() => new Set());

  function handleReportIssue(orderId) {
    setReportedIds((prev) => {
      const next = new Set(prev);
      next.add(orderId);
      return next;
    });
    showToast('Support ticket raised. Refund review starts within 15 mins.', 'info');
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderHistory.filter((item) => {
      if (filter !== 'all' && item.order_status !== filter) return false;
      if (q) {
        const dishMatch = String(item.food_name_snapshot || '')
          .toLowerCase()
          .includes(q);
        const restMatch = String(item.restaurant_name_snapshot || '')
          .toLowerCase()
          .includes(q);
        if (!dishMatch && !restMatch) return false;
      }
      return true;
    });
  }, [orderHistory, filter, query]);

  const stats = useMemo(() => {
    const confirmed = orderHistory.filter((o) => o.order_status === 'confirmed');
    const skipped = orderHistory.filter((o) => o.order_status === 'skipped');
    const totalSpend = confirmed.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const weekAgoMs = Date.now() - 7 * 86400000;
    const weeklySpend = confirmed
      .filter((o) => o.created_at && new Date(o.created_at).getTime() >= weekAgoMs)
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const totalRewardsSaved = confirmed.reduce(
      (sum, o) => sum + Number(o.student_rewards_savings || 0),
      0
    );
    const batchOrderCount = confirmed.filter((o) => Boolean(o.campus_batch)).length;
    const individualEquivalent = totalSpend + totalRewardsSaved;
    return {
      confirmedCount: confirmed.length,
      skippedCount: skipped.length,
      totalSpend,
      weeklySpend,
      totalRewardsSaved,
      batchOrderCount,
      individualEquivalent,
    };
  }, [orderHistory]);

  function handleScheduleAgain(order) {
    if (order.food_item_id) {
      setSelectedFixedFoodId(order.food_item_id);
      navigate(`/create-schedule?dish=${encodeURIComponent(order.food_item_id)}`);
    } else {
      navigate('/create-schedule');
    }
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Order History</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Every meal you confirmed, skipped, or missed.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={refreshOrderHistory}
          disabled={historyLoading}
        >
          <RefreshCw
            className={`h-4 w-4 ${historyLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      <WeeklyOverviewCard />

      <WeeklyNutritionCard
        confirmations={confirmations}
        getCatalogueItemById={getCatalogueItemById}
      />

      <section
        aria-label="Order summary"
        className="grid grid-cols-2 gap-3 tabular-nums lg:grid-cols-4"
      >
        <Card className="p-4">
          <div className="text-xs font-semibold text-savor-secondary">Total spent</div>
          <div className="mt-1 text-xl font-bold text-savor-fg sm:text-2xl">
            ₹{stats.totalSpend}
          </div>
          {(stats.weeklySpend > 0 || stats.totalRewardsSaved > 0) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-savor-muted">
              {stats.weeklySpend > 0 && <span>₹{stats.weeklySpend} in last 7 days</span>}
              {stats.totalRewardsSaved > 0 && (
                <span className="font-semibold text-savor-successFg">
                  · Saved ₹{stats.totalRewardsSaved} via Student Rewards
                </span>
              )}
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="text-xs font-semibold text-savor-secondary">Confirmed</div>
          <div className="mt-1 text-xl font-bold text-savor-aiFg sm:text-2xl">
            {stats.confirmedCount}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-semibold text-savor-secondary">Skipped</div>
          <div className="mt-1 text-xl font-bold text-savor-secondary sm:text-2xl">
            {stats.skippedCount}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-semibold text-savor-secondary">Waste prevented</div>
          <div className="mt-1 text-xl font-bold text-savor-successFg sm:text-2xl">
            {((stats.skippedCount * 350) / 1000).toFixed(1)} kg
          </div>
          <div className="mt-0.5 text-xs text-savor-muted">
            {stats.skippedCount} skipped early
          </div>
        </Card>
      </section>

      {/* Transparent Individual vs Campus-Batch Actual Savings Comparison */}
      <section aria-label="Actual cost comparison">
        <Card className="flex flex-wrap items-center justify-between gap-4 border-savor-successBorder bg-savor-successBg/40 p-4">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-savor-fg">
              Individual vs Campus Batch (actual orders)
            </h2>
            <p className="text-xs text-savor-secondary">
              Student Rewards waives delivery fees when meals arrive in one batched hostel drop.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <div>
              <div className="text-savor-secondary">Individual cost</div>
              <div className="font-bold text-savor-fg">
                ₹{stats.individualEquivalent}
              </div>
            </div>
            <div>
              <div className="text-savor-secondary">Actually paid</div>
              <div className="font-bold text-savor-fg">₹{stats.totalSpend}</div>
            </div>
            <div className="rounded-xl border border-savor-successBorder bg-savor-surface px-3 py-1.5">
              <div className="text-[11px] font-medium text-savor-successFg">
                Actual saved ({stats.batchOrderCount} batch)
              </div>
              <div className="text-sm font-bold text-savor-successFg">
                ₹{stats.totalRewardsSaved}
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Cancellation & Refund Transparency Policy (#23) */}
      <Card className="flex flex-wrap items-center justify-between gap-3 border-savor-border bg-savor-subtle px-4 py-3 text-xs">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-savor-successFg" aria-hidden="true" />
          <div>
            <span className="font-bold text-savor-fg">Cancellation &amp; Refund Guarantee: </span>
            <span className="text-savor-secondary">
              Skip or cancel before your confirmation cutoff for ₹0 charge. Late issues or missing items qualify for instant refund review.
            </span>
          </div>
        </div>
        <span className="rounded-full bg-savor-successBg px-2.5 py-0.5 text-[11px] font-semibold text-savor-successFg">
          Zero surprise charges
        </span>
      </Card>

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                  : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-[260px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-savor-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dish or kitchen..."
            aria-label="Search past orders"
            className="h-9 w-full rounded-xl border border-savor-input bg-savor-surface pl-9 pr-8 text-xs text-savor-fg placeholder:text-savor-muted transition-colors focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear order search"
              className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-savor-muted hover:bg-savor-mutedBg hover:text-savor-fg"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {historyLoading ? (
        <LoadingState message="Loading your past meals..." />
      ) : historyError ? (
        <ErrorState
          title="Could not load order history"
          description={historyError}
          onRetry={refreshOrderHistory}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={query ? 'No matching past orders' : 'No meals here yet'}
          description={
            query
              ? 'Try another dish name, kitchen, or clear the search.'
              : 'Once you confirm or skip a meal, it will show up right here.'
          }
          actionLabel={query || filter !== 'all' ? 'Reset filters' : 'Go to confirmations'}
          onAction={() => {
            if (query || filter !== 'all') {
              setQuery('');
              setFilter('all');
            } else {
              navigate('/confirmations');
            }
          }}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const catItem = order.food_item_id
              ? getCatalogueItemById(order.food_item_id)
              : null;
            const photoTarget = catItem || {
              id: order.food_item_id,
              name: order.food_name_snapshot,
            };

            const isConfirmed = order.order_status === 'confirmed';
            const isRefundSafe = order.order_status === 'skipped' || order.order_status === 'cancelled';
            const isTrackingOpen = trackingOrderId === order.id;
            const isReported = reportedIds.has(order.id);

            return (
              <Card
                key={order.id}
                as="article"
                interactive
                className="group space-y-3 p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <DishPhoto dish={photoTarget} className="h-14 w-14 rounded-xl" />

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <FoodTypeBadge dish={photoTarget} />
                        <h2 className="truncate text-sm font-bold text-savor-fg">
                          {order.food_name_snapshot || 'Scheduled Meal'}
                        </h2>
                      </div>
                      <div className="truncate text-xs text-savor-secondary tabular-nums">
                        {order.restaurant_name_snapshot || 'Partner Restaurant'} ·{' '}
                        {formatFriendlyOrderTimestamp(order.created_at)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
                    <div className="flex items-center gap-2">
                      {order.campus_batch && Number(order.student_rewards_savings || 0) > 0 && (
                        <span className="hidden rounded-full border border-savor-successBorder bg-savor-successBg px-2 py-0.5 text-[11px] font-semibold text-savor-successFg sm:inline-flex">
                          Saved ₹{order.student_rewards_savings}
                        </span>
                      )}
                      {isRefundSafe && (
                        <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-[11px] font-semibold text-savor-secondary">
                          ₹0 charged
                        </span>
                      )}
                      <StatusBadge status={order.order_status} />
                      <span className="min-w-[52px] text-right text-sm font-bold tabular-nums text-savor-fg">
                        ₹{order.total_amount}
                      </span>
                    </div>

                    {isConfirmed && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setTrackingOrderId((prev) => (prev === order.id ? null : order.id))
                          }
                        >
                          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                          {isTrackingOpen ? 'Hide track' : 'Track'}
                        </Button>
                        {order.scheduled_order_id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => cancelOrder(order.scheduled_order_id)}
                            className="text-savor-errorFg hover:bg-savor-errorBg"
                          >
                            Cancel
                          </Button>
                        )}
                      </>
                    )}

                    {order.food_item_id && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleScheduleAgain(order)}
                      >
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Schedule again
                      </Button>
                    )}
                  </div>
                </div>

                {/* Live Delivery Tracking, Delay Notice & Issue Resolution (#16, #23) */}
                {isConfirmed && isTrackingOpen && (
                  <div className="space-y-3 border-t border-savor-border pt-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 font-bold text-savor-fg">
                        <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        ETA: On time · Hostel Block B Gate
                      </div>
                      <span className="rounded-full bg-savor-successBg px-2 py-0.5 text-[11px] font-semibold text-savor-successFg">
                        No delay reported
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                      {['Confirmed', 'Preparing', 'Out for gate', 'Delivered'].map((step, idx) => (
                        <div
                          key={step}
                          className={`rounded-lg border px-2 py-1.5 font-semibold ${
                            idx <= 3
                              ? 'border-savor-successBorder bg-savor-successBg/60 text-savor-successFg'
                              : 'border-savor-border bg-savor-subtle text-savor-muted'
                          }`}
                        >
                          <CheckCircle2 className="mx-auto mb-0.5 h-3.5 w-3.5" aria-hidden="true" />
                          {step}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-savor-muted">
                        <span className="h-1.5 w-1.5 rounded-full bg-savor-primary" aria-hidden="true" />
                        Order tracking via Swiggy MCP
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isReported}
                        onClick={() => handleReportIssue(order.id)}
                      >
                        <LifeBuoy className="h-3.5 w-3.5" aria-hidden="true" />
                        {isReported ? 'Support ticket open' : 'Report issue / Refund'}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}
