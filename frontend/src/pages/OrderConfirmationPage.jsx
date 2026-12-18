import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import { formatIstTime, getConfirmationTimeRemaining } from '../utils/istDate.js';
import Button from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { AiBadge, Badge, StatusBadge } from '../components/ui/Badge.jsx';

export default function OrderConfirmationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightedOccurrenceId = searchParams.get('occurrenceId') || '';
  const {
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    confirmOrder,
    skipOrder,
    unskipOrder,
    approveAlternative,
  } = useMealPlanner();

  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (event) => {
      if (event.data?.type === 'SW_OCCURRENCE_UPDATED') {
        refreshConfirmations();
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, [refreshConfirmations]);

  const actionable = confirmations
    .filter((c) => c.status === 'pending_confirmation' || c.status === 'unavailable')
    .sort((a, b) => {
      if (a.id === highlightedOccurrenceId) return -1;
      if (b.id === highlightedOccurrenceId) return 1;
      return 0;
    });
  const resolved = confirmations.filter((c) =>
    ['confirmed', 'skipped', 'expired'].includes(c.status)
  );

  async function runAction(id, fn) {
    if (busyId) return;
    setActionError('');
    setBusyId(id);
    try {
      await fn(id);
    } catch (err) {
      setActionError(err.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="primary">
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            30-Minute Pre-Order Confirmation
          </Badge>
          <h1 className="mt-2 savor-page-title">Order Confirmations</h1>
          <p className="mt-1 text-xs text-savor-secondary sm:text-sm">
            Nothing is ordered unless you explicitly confirm. Skip any day with one tap, or approve
            a safe alternative if an item becomes unavailable.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={refreshConfirmations}
          disabled={confirmationsLoading}
        >
          <RefreshCw
            className={`h-4 w-4 ${confirmationsLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {confirmationsLoading ? (
        <LoadingState message="Checking pending confirmations and notifications..." />
      ) : confirmationsError ? (
        <ErrorState
          title="Could not load confirmations"
          description={confirmationsError}
          onRetry={refreshConfirmations}
        />
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="savor-eyebrow tabular-nums">
              Awaiting Your Decision ({actionable.length})
            </h2>

            {actionable.length === 0 ? (
              <EmptyState
                title="All caught up!"
                description="No pending meal confirmations right now. Check your Order History or create a new schedule."
                actionLabel="View Order History"
                onAction={() => navigate('/history')}
              />
            ) : (
              <div className="space-y-4">
                {actionable.map((item) => {
                  const food = item.food_item;
                  const pricing = item.pricing;
                  const altFood = item.alternative_food_item;
                  const altPricing = item.alternative_pricing;
                  const isFallback = item.status === 'unavailable';
                  const notifStatus = item.notification?.status || 'pending';
                  const isBusy = busyId === item.id;
                  const rem = getConfirmationTimeRemaining(item.confirmation_deadline);

                  return (
                    <Card
                      key={item.id}
                      as="article"
                      className={`p-5 ${
                        isFallback ? 'border-savor-warningBorder' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-savor-fg">
                            {item.schedule_title}
                          </span>
                          {item.selection_mode === 'ai' && <AiBadge />}
                          <Badge tone="neutral">Simulated Order</Badge>
                          <Badge
                            tone={
                              notifStatus === 'sent'
                                ? 'success'
                                : notifStatus === 'failed'
                                ? 'error'
                                : 'warning'
                            }
                            className="uppercase"
                          >
                            Notif: {notifStatus}
                          </Badge>
                        </div>

                        <Badge tone="warning" className="tabular-nums">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.scheduled_date} • Est. {item.preferred_time} ({item.timezone})
                        </Badge>
                      </div>

                      <SubtleCard className="mt-4 flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-base font-bold text-savor-fg">
                            <span>{food?.name || 'No Eligible Meal Assigned'}</span>
                            {isFallback && <Badge tone="error">Unavailable</Badge>}
                          </div>
                          <div className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                            {food?.restaurant_name || 'Partner Restaurant'} • Confirm by{' '}
                            {formatIstTime(item.confirmation_deadline, item.timezone)} (
                            {item.timezone || 'Asia/Kolkata'})
                            {rem ? ` • ${rem.label}` : ''}
                          </div>
                          {item.price_changed && (
                            <div className="mt-1 text-xs font-semibold text-savor-warningFg tabular-nums">
                              Live catalogue price updated from ₹{item.previous_total_amount} to ₹
                              {pricing?.total_payable}.
                            </div>
                          )}
                          <div className="mt-1 text-xs font-semibold text-savor-secondary">
                            Payment:{' '}
                            {item.payment_method === 'cod'
                              ? 'Cash on Delivery'
                              : 'UPI / Online (Demo Preference — Simulated)'}
                          </div>
                        </div>

                        {pricing && !isFallback && (
                          <div className="text-left text-xs tabular-nums sm:text-right">
                            <div className="text-lg font-bold text-savor-fg">
                              ₹{pricing.total_payable}
                            </div>
                            <div className="text-xs text-savor-secondary">
                              Item ₹{pricing.item_price} + Delivery ₹{pricing.delivery_fee} +
                              Platform ₹{pricing.platform_fee}
                            </div>
                          </div>
                        )}
                      </SubtleCard>

                      {item.ai_explanation && (
                        <p className="mt-3 text-xs leading-relaxed text-savor-secondary">
                          {item.ai_explanation}
                        </p>
                      )}

                      {isFallback && altFood && altPricing && (
                        <div className="mt-4 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg p-4">
                          <div className="flex items-center gap-2 text-xs font-bold text-savor-warningFg">
                            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                            Suggested Alternative (Approval Required — No Silent Substitution)
                          </div>
                          <div className="mt-2 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                              <div className="text-sm font-bold text-savor-fg">
                                {altFood.name}
                              </div>
                              <div className="text-xs text-savor-secondary">
                                {altFood.restaurant_name}
                              </div>
                            </div>
                            <div className="text-xs font-bold tabular-nums text-savor-fg">
                              ₹{altPricing.total_payable} (Item ₹{altPricing.item_price} + Fees ₹
                              {altPricing.fees_total})
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap justify-end gap-2.5">
                        <Button
                          variant="secondary"
                          disabled={Boolean(busyId)}
                          onClick={() => runAction(item.id, skipOrder)}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          Skip Today
                        </Button>

                        {isFallback && altFood && altPricing ? (
                          <Button
                            loading={isBusy}
                            disabled={Boolean(busyId) && !isBusy}
                            onClick={() => runAction(item.id, approveAlternative)}
                          >
                            {!isBusy && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                            <span className="tabular-nums">
                              Approve Alternative (₹{altPricing.total_payable})
                            </span>
                          </Button>
                        ) : (
                          <Button
                            loading={isBusy}
                            disabled={!food || (Boolean(busyId) && !isBusy)}
                            onClick={() => runAction(item.id, confirmOrder)}
                          >
                            {!isBusy && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                            Confirm Order (Simulated)
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {resolved.length > 0 && (
            <section className="space-y-3 pt-2">
              <h2 className="savor-eyebrow tabular-nums">
                Completed / Missed Decisions ({resolved.length})
              </h2>
              <div className="space-y-2">
                {resolved.map((item) => {
                  const isConfirmed = item.status === 'confirmed';
                  const isSkipped = item.status === 'skipped';
                  const rem = getConfirmationTimeRemaining(item.confirmation_deadline);
                  const canUnskip = isSkipped && rem && !rem.expired;
                  return (
                    <Card
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                    >
                      <div className="tabular-nums">
                        <span className="font-semibold text-savor-fg">
                          {item.food_item?.name || 'Scheduled Meal'}
                        </span>
                        <span className="ml-2 text-savor-secondary">
                          ({item.scheduled_date} • {item.preferred_time})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {canUnskip && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={busyId === item.id}
                            disabled={Boolean(busyId) && busyId !== item.id}
                            onClick={() => runAction(item.id, unskipOrder)}
                          >
                            Unskip
                          </Button>
                        )}
                        <StatusBadge
                          status={item.status}
                          labelOverride={isConfirmed ? 'Confirmed (Simulated)' : undefined}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
