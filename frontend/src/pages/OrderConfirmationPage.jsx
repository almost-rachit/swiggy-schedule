import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import SwapDishModal from '../components/SwapDishModal.jsx';
import SwapMealTray from '../components/SwapMealTray.jsx';
import ConfirmCelebration from '../components/ConfirmCelebration.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import {
  formatFriendlyMealTime,
  formatIstTime,
  getConfirmationTimeRemaining,
  getTodayIstDateStr,
} from '../utils/istDate.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { AiBadge, MealSlotBadge, StatusBadge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import BillDetailsToggle from '../components/ui/BillDetailsToggle.jsx';

export default function OrderConfirmationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightedOccurrenceId = searchParams.get('occurrenceId') || '';
  const {
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    catalogueItems,
    aiPreferences,
    confirmOrder,
    confirmAllOrders,
    skipOrder,
    unskipOrder,
    cancelOrder,
    approveAlternative,
    regenerateOccurrence,
    submitMealFeedback,
  } = useMealPlanner();

  const [activeTab, setActiveTab] = useState('needs_okay'); // 'needs_okay' | 'coming_up' | 'past'
  const [busyId, setBusyId] = useState(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [swapTargetOcc, setSwapTargetOcc] = useState(null);
  const [inlineSwapId, setInlineSwapId] = useState('');
  const [swapping, setSwapping] = useState(false);
  const [feedbackId, setFeedbackId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [celebrationLabel, setCelebrationLabel] = useState('Confirmed!');

  const todayIst = getTodayIstDateStr();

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

  const groups = useMemo(() => {
    const needsOkay = confirmations
      .filter((c) => c.status === 'pending_confirmation' || c.status === 'unavailable')
      .sort((a, b) => {
        if (a.id === highlightedOccurrenceId) return -1;
        if (b.id === highlightedOccurrenceId) return 1;
        return 0;
      });
    const comingUp = confirmations.filter(
      (c) => c.status === 'confirmed' && c.scheduled_date >= todayIst
    );
    const past = confirmations.filter(
      (c) =>
        ['skipped', 'expired', 'cancelled'].includes(c.status) ||
        (c.status === 'confirmed' && c.scheduled_date < todayIst)
    );
    return { needsOkay, comingUp, past };
  }, [confirmations, highlightedOccurrenceId, todayIst]);

  async function runAction(id, fn, celebrateDish = null) {
    if (busyId || swapping || feedbackId) return;
    setActionError('');
    setBusyId(id);
    try {
      await fn(id);
      if (celebrateDish) {
        setCelebrationLabel(`${String(celebrateDish).split(' ')[0]} locked in!`);
        setCelebrationKey((k) => k + 1);
      }
    } catch (err) {
      setActionError(err.message || 'Could not update this meal.');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePickSwapDish(dish) {
    if (!swapTargetOcc || swapping) return;
    setActionError('');
    setSwapping(true);
    try {
      await regenerateOccurrence(swapTargetOcc.id, dish.id);
      setSwapTargetOcc(null);
    } catch (err) {
      setActionError(err.message || 'Could not swap dish');
    } finally {
      setSwapping(false);
    }
  }

  async function handleSurpriseSwap() {
    if (!swapTargetOcc || swapping) return;
    setActionError('');
    setSwapping(true);
    try {
      await regenerateOccurrence(swapTargetOcc.id);
      setSwapTargetOcc(null);
    } catch (err) {
      setActionError(err.message || 'Could not swap dish');
    } finally {
      setSwapping(false);
    }
  }

  async function handleFeedback(foodItemId, action, occurrenceId) {
    if (busyId || swapping || feedbackId) return;
    setActionError('');
    setFeedbackId(occurrenceId);
    try {
      await submitMealFeedback({ foodItemId, action, occurrenceId });
    } catch (err) {
      setActionError(err.message || 'Could not save feedback');
    } finally {
      setFeedbackId(null);
    }
  }

  const tabs = [
    { id: 'needs_okay', label: 'Needs your okay', count: groups.needsOkay.length },
    { id: 'coming_up', label: 'Coming up', count: groups.comingUp.length },
    { id: 'past', label: 'Past & skipped', count: groups.past.length },
  ];

  const activeList =
    activeTab === 'coming_up'
      ? groups.comingUp
      : activeTab === 'past'
      ? groups.past
      : groups.needsOkay;

  return (
    <main className="relative w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <ConfirmCelebration triggerKey={celebrationKey} label={celebrationLabel} />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Order Confirmations</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Pick, swap, or skip. Nothing orders until you say so.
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

      {/* Quick Consumer Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter confirmations"
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors tabular-nums ${
                selected
                  ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                  : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs font-bold leading-none ${
                  selected
                    ? 'bg-savor-surface/80 text-savor-softFg'
                    : 'bg-savor-mutedBg text-savor-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* One-Tap Confirm All Action Bar (Inline on >= 768px, Portaled Sticky Above Bottom Nav on < 768px) */}
      {activeTab === 'needs_okay' &&
        !confirmationsLoading &&
        groups.needsOkay.length >= 2 && (() => {
          const totalAmount = groups.needsOkay.reduce(
            (sum, item) =>
              sum + Number(item.pricing?.total_payable ?? item.total_amount ?? 0),
            0
          );
          const handleBulkConfirm = async () => {
            setActionError('');
            setBulkBusy(true);
            try {
              const ids = groups.needsOkay
                .filter((i) => i.status === 'pending_confirmation')
                .map((i) => i.id);
              const res = await confirmAllOrders(ids);
              if (res?.confirmedCount > 0) {
                setCelebrationLabel(`${res.confirmedCount} confirmed!`);
                setCelebrationKey((k) => k + 1);
              }
            } catch (err) {
              setActionError(err.message || 'Could not confirm upcoming meals.');
            } finally {
              setBulkBusy(false);
            }
          };

          return (
            <>
              {/* Desktop / Tablet Inline Bar */}
              <div className="hidden items-center justify-between gap-3 rounded-2xl border border-savor-softBorder bg-savor-softBg px-4 py-3 md:flex">
                <div className="text-sm font-semibold text-savor-fg tabular-nums">
                  <span>{groups.needsOkay.length} meals</span>
                  <span className="mx-1.5 text-savor-muted" aria-hidden="true">·</span>
                  <span className="font-bold text-savor-softFg">₹{totalAmount}</span>
                </div>
                <Button
                  size="sm"
                  loading={bulkBusy}
                  disabled={bulkBusy || Boolean(busyId)}
                  onClick={handleBulkConfirm}
                >
                  Confirm all ({groups.needsOkay.length})
                </Button>
              </div>

              {/* Mobile Fixed Sticky Bar Right Above 4-Tab Bottom Nav */}
              {typeof document !== 'undefined' &&
                createPortal(
                  <div
                    style={{ bottom: 'calc(66px + env(safe-area-inset-bottom))' }}
                    className="fixed inset-x-3 z-30 flex items-center justify-between gap-3 rounded-2xl border border-savor-softBorder bg-savor-surface/95 px-4 py-2.5 shadow-savor-popover backdrop-blur-md md:hidden"
                  >
                    <div className="text-sm font-semibold text-savor-fg tabular-nums">
                      <span>{groups.needsOkay.length} meals</span>
                      <span className="mx-1.5 text-savor-muted" aria-hidden="true">·</span>
                      <span className="font-bold text-savor-softFg">₹{totalAmount}</span>
                    </div>
                    <Button
                      size="sm"
                      loading={bulkBusy}
                      disabled={bulkBusy || Boolean(busyId)}
                      className="min-h-[44px] px-4"
                      onClick={handleBulkConfirm}
                    >
                      Confirm all ({groups.needsOkay.length})
                    </Button>
                  </div>,
                  document.body
                )}
            </>
          );
        })()}

      {confirmationsLoading ? (
        <LoadingState message="Checking your upcoming meals..." />
      ) : confirmationsError ? (
        <ErrorState
          title="Could not load meals"
          description={confirmationsError}
          onRetry={refreshConfirmations}
        />
      ) : activeList.length === 0 ? (
        <EmptyState
          title={
            activeTab === 'needs_okay'
              ? 'All caught up. Your upcoming meals are sorted.'
              : activeTab === 'coming_up'
              ? 'Nothing confirmed just yet'
              : 'No past or skipped meals yet'
          }
          description={
            activeTab === 'needs_okay'
              ? 'Check your confirmed lineup or head to Order History anytime.'
              : activeTab === 'coming_up'
              ? 'Confirm a meal from "Needs your okay" to see it lined up here.'
              : 'Meals you skip or finish will show up right here.'
          }
          actionLabel={activeTab === 'needs_okay' ? 'View order history' : 'Needs your okay'}
          onAction={() =>
            activeTab === 'needs_okay' ? navigate('/history') : setActiveTab('needs_okay')
          }
        />
      ) : (
        <div className="space-y-4">
          {activeList.map((item) => {
            const food = item.food_item;
            const pricing = item.pricing;
            const altFood = item.alternative_food_item;
            const altPricing = item.alternative_pricing;
            const isFallback = item.status === 'unavailable';
            const isConfirmed = item.status === 'confirmed';
            const isSkipped = item.status === 'skipped';
            const isPending = item.status === 'pending_confirmation';
            const isBusy = busyId === item.id;
            const rem = getConfirmationTimeRemaining(item.confirmation_deadline);
            const canAddBack = isSkipped && rem && !rem.expired;
            const friendlyWhen = formatFriendlyMealTime(
              item.scheduled_date,
              item.preferred_time
            );
            const deadlineTime = formatIstTime(item.confirmation_deadline, item.timezone)
              .toUpperCase()
              .replace(/\s+/g, ' ')
              .trim();
            const isLiked = Boolean(
              food?.id && (aiPreferences.likedFoodIds || []).includes(food.id)
            );
            const isDisliked = Boolean(
              food?.id && (aiPreferences.dislikedFoodIds || []).includes(food.id)
            );
            const reasonLine =
              (Array.isArray(item.ai_reasoning) && item.ai_reasoning[0]) ||
              item.ai_explanation ||
              '';

            return (
              <Card
                key={item.id}
                as="article"
                interactive={isPending || isFallback}
                className={`group p-4 sm:p-5 ${
                  isFallback ? 'border-savor-warningBorder' : ''
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  {/* Dish Photo */}
                  <DishPhoto
                    dish={food || item.schedule_title}
                    className="h-20 w-20 rounded-2xl sm:h-[84px] sm:w-[84px]"
                  />

                  {/* Main Details */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <MealSlotBadge mealType={item.meal_type} />
                        {item.selection_mode === 'ai' && (
                          <AiBadge
                            label={
                              item.ai_source === 'user_swap' ? 'Your pick' : 'Smart pick'
                            }
                          />
                        )}
                        <StatusBadge status={item.status} />
                        {isConfirmed && item.confirmed_via === 'auto' && (
                          <span className="inline-flex items-center rounded-full border border-savor-successBorder bg-savor-successBg px-2 py-0.5 text-xs font-semibold text-savor-successFg">
                            Auto-confirmed
                          </span>
                        )}
                        {isPending && item.confirm_by_ist && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                              item.deadline_urgency === 'urgent'
                                ? 'savor-deadline-urgent border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
                                : item.deadline_urgency === 'soon'
                                ? 'border-savor-warningBorder bg-savor-warningBg text-savor-warningFg'
                                : 'border-savor-border bg-savor-subtle text-savor-secondary'
                            }`}
                          >
                            Confirm by {item.confirm_by_ist}
                            {typeof item.minutes_until_deadline === 'number' &&
                              item.minutes_until_deadline >= 0 &&
                              item.minutes_until_deadline <= 180 &&
                              ` · ${item.minutes_until_deadline}m left`}
                          </span>
                        )}
                      </div>

                      <BillDetailsToggle
                        pricing={isFallback ? null : pricing}
                        totalAmount={item.total_amount}
                        size="md"
                        align="right"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <FoodTypeBadge dish={food} size="md" />
                      <h3 className="truncate text-base font-bold text-savor-fg sm:text-lg">
                        {food?.name || item.schedule_title || 'Scheduled Meal'}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-savor-secondary tabular-nums">
                      <span className="font-semibold text-savor-fg">
                        {food?.restaurant_name || 'Partner Restaurant'}
                      </span>
                      {item.campus_batch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center rounded-full border border-savor-successBorder bg-savor-successBg px-2 py-0.5 text-[11px] font-semibold text-savor-successFg">
                            Campus Batch · ₹0 delivery
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        {friendlyWhen}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.payment_method === 'cod'
                          ? 'Cash on Delivery'
                          : 'UPI / Online'}
                      </span>
                    </div>

                    {isPending && deadlineTime && (
                      <p className="text-xs font-medium text-savor-warningFg tabular-nums">
                        Reply by {deadlineTime}
                        {rem && !rem.expired ? ` · ${rem.label}` : ''}
                      </p>
                    )}

                    {item.selection_mode === 'ai' && reasonLine && !isFallback && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl bg-savor-aiBg/70 px-2.5 py-1 text-xs font-medium text-savor-aiFg">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{reasonLine}</span>
                      </div>
                    )}

                    {item.price_changed && (
                      <p className="text-xs font-semibold text-savor-warningFg tabular-nums">
                        Price updated from ₹{item.previous_total_amount} to ₹
                        {pricing?.total_payable}.
                      </p>
                    )}

                    {isFallback && altFood && altPricing && (
                      <div className="mt-2 flex items-center gap-3 rounded-2xl border border-savor-warningBorder bg-savor-warningBg p-3">
                        <DishPhoto dish={altFood} className="h-12 w-12 rounded-xl" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-savor-warningFg">
                            Sold out · suggested swap
                          </div>
                          <div className="flex items-center gap-1.5 text-sm font-bold text-savor-fg">
                            <FoodTypeBadge dish={altFood} />
                            <span className="truncate">{altFood.name}</span>
                          </div>
                          <div className="text-xs text-savor-secondary tabular-nums">
                            {altFood.restaurant_name} · ₹{altPricing.total_payable}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                {(isPending || isFallback || canAddBack || (item.selection_mode === 'ai' && food?.id) || isConfirmed) && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-3">
                    {/* Left: Swap & Like/Avoid */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isPending && food?.id && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(busyId) || swapping}
                          onClick={() =>
                            setInlineSwapId((prev) => (prev === item.id ? '' : item.id))
                          }
                          className="border-savor-softBorder bg-savor-surface text-savor-primary"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          {inlineSwapId === item.id ? 'Hide swaps' : 'Quick swap'}
                        </Button>
                      )}
                      {item.selection_mode === 'ai' && isPending && !isFallback && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(busyId) || swapping}
                          onClick={() => setSwapTargetOcc(item)}
                          className="border-savor-aiBorder bg-savor-surface text-savor-aiFg"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Swap dish
                        </Button>
                      )}
                      {item.selection_mode === 'ai' && food?.id && !isFallback && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={Boolean(feedbackId) || swapping}
                            onClick={() =>
                              handleFeedback(food.id, isLiked ? 'clear' : 'like', item.id)
                            }
                            aria-pressed={isLiked}
                            aria-label={isLiked ? 'Remove like' : `Like ${food.name}`}
                            className={
                              isLiked
                                ? 'bg-savor-successBg text-savor-successFg'
                                : 'text-savor-secondary'
                            }
                          >
                            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">{isLiked ? 'Liked' : 'Like'}</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={Boolean(feedbackId) || swapping}
                            onClick={() =>
                              handleFeedback(
                                food.id,
                                isDisliked ? 'clear' : 'dislike',
                                item.id
                              )
                            }
                            aria-pressed={isDisliked}
                            aria-label={isDisliked ? 'Stop avoiding' : `Avoid ${food.name}`}
                            className={
                              isDisliked
                                ? 'bg-savor-errorBg text-savor-errorFg'
                                : 'text-savor-secondary'
                            }
                          >
                            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">
                              {isDisliked ? 'Avoided' : 'Avoid'}
                            </span>
                          </Button>
                        </>
                      )}
                    </div>

                    {/* Right: Primary Decision Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {canAddBack && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={isBusy}
                          disabled={Boolean(busyId) && !isBusy}
                          onClick={() => runAction(item.id, unskipOrder)}
                        >
                          {!isBusy && <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                          Add back
                        </Button>
                      )}

                      {item.status === 'confirmed' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={isBusy}
                          disabled={Boolean(busyId) && !isBusy}
                          onClick={() => runAction(item.id, cancelOrder)}
                          className="text-savor-errorFg hover:bg-savor-errorBg"
                        >
                          {!isBusy && <XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                          Cancel
                        </Button>
                      )}

                      {(isPending || isFallback) && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={Boolean(busyId)}
                            onClick={() => runAction(item.id, skipOrder)}
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Skip
                          </Button>

                          {isFallback && altFood && altPricing ? (
                            <Button
                              size="sm"
                              loading={isBusy}
                              disabled={Boolean(busyId) && !isBusy}
                              onClick={() =>
                                runAction(item.id, approveAlternative, altFood.name)
                              }
                            >
                              {!isBusy && (
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              )}
                              <span className="tabular-nums">
                                Swap &amp; confirm (₹{altPricing.total_payable})
                              </span>
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              loading={isBusy}
                              disabled={!food || (Boolean(busyId) && !isBusy)}
                              onClick={() =>
                                runAction(item.id, confirmOrder, food?.name || 'Meal')
                              }
                            >
                              {!isBusy && (
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              )}
                              Confirm meal
                            </Button>
                          )}
                        </>
                      )}

                      {isConfirmed && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-savor-successFg">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          All set
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {inlineSwapId === item.id && isPending && food?.id && (
                  <SwapMealTray
                    dishId={food.id}
                    dishName={food.name}
                    mealType={item.meal_type}
                    busy={swapping}
                    onClose={() => setInlineSwapId('')}
                    onSwap={async (alt) => {
                      setSwapping(true);
                      try {
                        await regenerateOccurrence(item.id, {
                          preferredFoodItemId: alt.id,
                        });
                        setInlineSwapId('');
                      } finally {
                        setSwapping(false);
                      }
                    }}
                  />
                )}
              </Card>
            );
          })}
        </div>
      )}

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
