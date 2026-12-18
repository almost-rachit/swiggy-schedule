import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import { formatIstDateTime } from '../utils/istDate.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge, StatusBadge } from '../components/ui/Badge.jsx';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'skipped', label: 'Skipped' },
  { id: 'expired', label: 'Missed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function OrderHistoryPage() {
  const navigate = useNavigate();
  const { orderHistory, historyLoading, historyError, refreshOrderHistory } = useMealPlanner();
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return orderHistory;
    return orderHistory.filter((item) => item.order_status === filter);
  }, [orderHistory, filter]);

  const stats = useMemo(() => {
    const confirmed = orderHistory.filter((o) => o.order_status === 'confirmed');
    const skipped = orderHistory.filter((o) => o.order_status === 'skipped');
    const totalSpend = confirmed.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    return {
      confirmedCount: confirmed.length,
      skippedCount: skipped.length,
      totalSpend,
    };
  }, [orderHistory]);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="savor-eyebrow">Activity Log</div>
          <h1 className="mt-1 savor-page-title">Order History</h1>
          <p className="mt-1 text-xs text-savor-secondary sm:text-sm">
            Inspect your confirmed (simulated), skipped, missed, and cancelled scheduled meal
            occurrences.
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

      <section className="grid grid-cols-3 gap-3 tabular-nums">
        <Card className="p-4">
          <div className="text-xs font-semibold text-savor-secondary">Simulated Spend</div>
          <div className="mt-1 text-xl font-bold text-savor-fg sm:text-2xl">
            ₹{stats.totalSpend}
          </div>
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
      </section>

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-savor-sm px-3.5 py-2 text-xs font-semibold transition-colors ${
              filter === tab.id
                ? 'bg-savor-primary text-savor-inverse'
                : 'border border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {historyLoading ? (
        <LoadingState message="Loading order history..." />
      ) : historyError ? (
        <ErrorState
          title="Could not load order history"
          description={historyError}
          onRetry={refreshOrderHistory}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No orders in this category"
          description="Confirm or skip a scheduled meal from Order Confirmations to see it here."
          actionLabel="Go to Confirmations"
          onAction={() => navigate('/confirmations')}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => (
            <Card
              key={order.id}
              as="article"
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-savor-fg">
                    {order.food_name_snapshot || 'Scheduled Meal'}
                  </h2>
                  <Badge tone="neutral">Simulated</Badge>
                </div>
                <div className="text-xs text-savor-secondary tabular-nums">
                  {order.restaurant_name_snapshot || 'Partner Restaurant'} •{' '}
                  {formatIstDateTime(order.created_at)} IST
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <StatusBadge status={order.order_status} />

                <div className="min-w-[64px] text-right text-sm font-bold tabular-nums text-savor-fg">
                  ₹{order.total_amount}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
