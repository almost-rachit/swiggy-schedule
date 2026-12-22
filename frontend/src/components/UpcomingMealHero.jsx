import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  Clock3,
  History,
  MoreHorizontal,
  RefreshCw,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import Button, { buttonClasses } from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { MealSlotBadge, ModeBadge } from './ui/Badge.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import BillDetailsToggle from './ui/BillDetailsToggle.jsx';
import SmoothArrow from './ui/SmoothArrow.jsx';
import ConfirmCelebration from './ConfirmCelebration.jsx';
import { ErrorState } from './StateFeedback.jsx';
import {
  formatFriendlyMealTime,
  formatIstTime,
  getConfirmationTimeRemaining,
  getTodayIstDateStr,
} from '../utils/istDate.js';

const SWIPE_THRESHOLD_PX = 105;
const QUICK_FLICK_PX = 56;
const QUICK_FLICK_VX = 0.5;
const EXIT_DURATION_MS = 720;
const STAMP_RAMP_PX = 125;
const SWIPE_HINT_KEY = 'swiggy_autopilot_swipe_hint_seen';

function readSwipeHintSeen() {
  try {
    return localStorage.getItem(SWIPE_HINT_KEY) === 'true';
  } catch {
    return true;
  }
}

function markSwipeHintSeen() {
  try {
    localStorage.setItem(SWIPE_HINT_KEY, 'true');
  } catch {
    // Non-fatal
  }
}

export default function UpcomingMealHero({
  occurrences = null,
  occurrence = null,
  loading = false,
  error = '',
  onRetry,
  onConfirm,
  onConfirmAll: _onConfirmAll = null,
  confirmingAll: _confirmingAll = false,
  onSkip,
  onApproveAlternative,
  onOpenSwap = null,
}) {
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [dismissedIds, setDismissedIds] = useState(() => new Set());
  const [dragState, setDragState] = useState({ dx: 0, dy: 0, dragging: false });
  const [exitState, setExitState] = useState(null); // { id, dir: 'left' | 'right' }
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [celebrationLabel, setCelebrationLabel] = useState('Confirmed!');
  const [swipeHintSeen, setSwipeHintSeen] = useState(() => readSwipeHintSeen());

  const pointerRef = useRef(null);
  const exitTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const rawQueue = useMemo(() => {
    if (Array.isArray(occurrences)) return occurrences;
    return occurrence ? [occurrence] : [];
  }, [occurrences, occurrence]);

  // Clear local optimistic dismissal once server state drops that ID
  useEffect(() => {
    setDismissedIds((prev) => {
      if (prev.size === 0) return prev;
      const presentIds = new Set(rawQueue.map((o) => o.id));
      let changed = false;
      const next = new Set();
      for (const id of prev) {
        if (presentIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [rawQueue]);

  const queue = useMemo(
    () => rawQueue.filter((item) => !dismissedIds.has(item.id)),
    [rawQueue, dismissedIds]
  );

  const visibleStack = queue.slice(0, 3);
  const topOccurrence = visibleStack[0] || null;
  const totalInQueue = queue.length;

  // Always reset drag/exit state whenever the active top card ID changes
  useEffect(() => {
    pointerRef.current = null;
    setDragState({ dx: 0, dy: 0, dragging: false });
    setExitState(null);
  }, [topOccurrence?.id]);

  // Safety listener: release any stuck drag if the browser window loses focus
  useEffect(() => {
    const resetDrag = () => {
      if (pointerRef.current) {
        pointerRef.current = null;
        setDragState({ dx: 0, dy: 0, dragging: false });
      }
    };
    window.addEventListener('blur', resetDrag);
    return () => window.removeEventListener('blur', resetDrag);
  }, []);

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  async function commitSwipe(dir, targetOcc, explicitFn = null) {
    if (!targetOcc || exitState || busyId) return;
    const isUnavailable = targetOcc.status === 'unavailable';
    const altFood = targetOcc.alternative_food_item;
    const handler =
      explicitFn ||
      (dir === 'right'
        ? isUnavailable && altFood
          ? onApproveAlternative
          : onConfirm
        : onSkip);

    if (!handler) return;
    if (dir === 'right' && !isUnavailable && !targetOcc.food_item) return;

    if (!swipeHintSeen) {
      markSwipeHintSeen();
      setSwipeHintSeen(true);
    }

    setActionError('');
    setDragState({ dx: 0, dy: 0, dragging: false });
    setExitState({ id: targetOcc.id, dir });
    setBusyId(targetOcc.id);

    const delay = prefersReducedMotion() ? 140 : EXIT_DURATION_MS;
    await new Promise((resolve) => {
      exitTimerRef.current = window.setTimeout(resolve, delay);
    });

    try {
      await handler(targetOcc.id);
      if (dir === 'right') {
        const dishName = (isUnavailable && altFood ? altFood.name : targetOcc.food_item?.name) || 'Meal';
        setCelebrationLabel(`${dishName.split(' ')[0]} locked in!`);
        setCelebrationKey((k) => k + 1);
      }
      setDismissedIds((prev) => new Set(prev).add(targetOcc.id));
    } catch (err) {
      setActionError(err.message || 'Could not update meal. It is back in your queue.');
    } finally {
      pointerRef.current = null;
      setDragState({ dx: 0, dy: 0, dragging: false });
      setExitState(null);
      setBusyId('');
    }
  }

  function handlePointerDown(e) {
    if (!topOccurrence || exitState || busyId) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (
      e.target instanceof Element &&
      e.target.closest('button, a, input, select, textarea, [role="button"]')
    ) {
      return;
    }

    pointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      locked: false,
      aborted: false,
      dx: 0,
      dy: 0,
      target: e.currentTarget,
    };
  }

  function handlePointerMove(e) {
    const p = pointerRef.current;
    if (!p || p.pointerId !== e.pointerId || p.aborted) return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;

    if (!p.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        p.aborted = true;
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        p.locked = true;
        try {
          p.target.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors
        }
      } else {
        return;
      }
    }

    p.dx = dx;
    p.dy = dy;
    const clampedDx = Math.max(-220, Math.min(220, dx * 0.9));
    const clampedDy = Math.max(-24, Math.min(24, dy * 0.12));
    setDragState({ dx: clampedDx, dy: clampedDy, dragging: true });
  }

  function handleLostPointerCapture() {
    if (!pointerRef.current) return;
    pointerRef.current = null;
    setDragState({ dx: 0, dy: 0, dragging: false });
  }

  function handlePointerEnd(e) {
    const p = pointerRef.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointerRef.current = null;

    if (!p.locked || p.aborted) return;

    try {
      p.target.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }

    const elapsed = Math.max(1, Date.now() - p.startTime);
    const vx = Math.abs(p.dx) / elapsed;
    const shouldCommit =
      Math.abs(p.dx) >= SWIPE_THRESHOLD_PX ||
      (Math.abs(p.dx) >= QUICK_FLICK_PX && vx >= QUICK_FLICK_VX);

    if (shouldCommit && topOccurrence) {
      commitSwipe(p.dx > 0 ? 'right' : 'left', topOccurrence);
    } else {
      setDragState({ dx: 0, dy: 0, dragging: false });
    }
  }

  function handleKeyDown(e) {
    if (!topOccurrence || exitState || busyId) return;
    if (
      e.target instanceof Element &&
      e.target.closest('button, a, input, select, textarea')
    ) {
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitSwipe('right', topOccurrence);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitSwipe('left', topOccurrence);
    }
  }

  if (loading) {
    return (
      <Card
        role="status"
        className="grid min-h-[250px] overflow-hidden rounded-3xl min-[761px]:grid-cols-[220px_1fr] min-[1024px]:grid-cols-[290px_1fr]"
      >
        <div className="h-[190px] bg-savor-mutedBg savor-shimmer min-[761px]:h-auto" />
        <div className="space-y-4 p-6">
          <div className="h-3 w-32 rounded-full bg-savor-mutedBg savor-shimmer" />
          <div className="h-7 w-56 rounded-xl bg-savor-mutedBg savor-shimmer" />
          <div className="h-4 w-40 rounded-full bg-savor-mutedBg savor-shimmer" />
          <div className="h-10 w-48 rounded-xl bg-savor-mutedBg savor-shimmer" />
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load upcoming meals"
        description={error}
        onRetry={onRetry}
      />
    );
  }

  if (!topOccurrence) {
    return (
      <section aria-label="Upcoming meals queue empty" className="relative">
        <ConfirmCelebration triggerKey={celebrationKey} label={celebrationLabel} />
        <Card className="flex flex-col items-center justify-center rounded-3xl px-6 py-10 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-savor-softBg text-savor-softFg">
            <Utensils className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-lg font-bold text-savor-fg">
            All caught up!
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-savor-secondary">
            Your upcoming meals are sorted. Nothing waiting on you right now.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link to="/history" className={buttonClasses({ variant: 'secondary' })}>
              <History className="h-4 w-4" aria-hidden="true" />
              Order history
            </Link>
            <Link to="/create-schedule" className={buttonClasses()}>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              New plan
            </Link>
          </div>
        </Card>
      </section>
    );
  }

  const stackBottomPad =
    visibleStack.length >= 3
      ? 'pb-2'
      : visibleStack.length === 2
      ? 'pb-2'
      : 'pb-0';

  const hintMarginClass =
    visibleStack.length >= 3
      ? 'mt-7'
      : visibleStack.length === 2
      ? 'mt-5'
      : 'mt-2.5';

  const confirmOpacity =
    dragState.dx > 0
      ? Math.min(1, dragState.dx / STAMP_RAMP_PX)
      : exitState?.dir === 'right'
      ? 1
      : 0;
  const skipOpacity =
    dragState.dx < 0
      ? Math.min(1, Math.abs(dragState.dx) / STAMP_RAMP_PX)
      : exitState?.dir === 'left'
      ? 1
      : 0;

  return (
    <section
      aria-label="Upcoming meals deck"
      data-testid="meal-card-deck"
      data-stack-count={totalInQueue}
      className={`relative z-0 overflow-x-clip ${stackBottomPad}`}
    >
      <ConfirmCelebration triggerKey={celebrationKey} label={celebrationLabel} />

      <div className="relative">
        {visibleStack
          .slice()
          .reverse()
          .map((item, revIdx) => {
            const stackIndex = visibleStack.length - 1 - revIdx;
            const isTop = stackIndex === 0;
            const isExiting = exitState?.id === item.id;
            const isReduced = prefersReducedMotion();

            const food = item.food_item;
            const pricing = item.pricing;
            const isUnavailable = item.status === 'unavailable';
            const altFood = item.alternative_food_item;
            const altPricing = item.alternative_pricing;
            const isTodayIst = item.scheduled_date === getTodayIstDateStr();
            const friendlyWhen = formatFriendlyMealTime(
              item.scheduled_date,
              item.preferred_time
            );
            const deadlineTimeLabel = formatIstTime(
              item.confirmation_deadline,
              item.timezone
            )
              .toUpperCase()
              .replace(/\s+/g, ' ')
              .trim();
            const countdown = getConfirmationTimeRemaining(item.confirmation_deadline);

            const promotedOffset =
              exitState && !isTop ? Math.max(0, stackIndex - 1) : stackIndex;
            const backY = promotedOffset * 10;
            const backScale = 1 - promotedOffset * 0.03;
            const backOpacity =
              promotedOffset === 0 ? 1 : promotedOffset === 1 ? 0.92 : 0.72;

            let cardStyle;
            let deckClass = exitState && !isTop
              ? 'savor-deck-card savor-deck-card--promote'
              : 'savor-deck-card savor-deck-card--rest';

            if (!isTop) {
              cardStyle = {
                position: 'absolute',
                inset: 0,
                zIndex: 10 - stackIndex,
                transform: `translate3d(0, ${backY}px, 0) scale(${backScale})`,
                opacity: backOpacity,
                transformOrigin: 'center bottom',
                pointerEvents: 'none',
              };
            } else if (isExiting) {
              deckClass =
                exitState.dir === 'right'
                  ? 'savor-deck-card savor-deck-card--exit-right'
                  : 'savor-deck-card savor-deck-card--exit-left';
              cardStyle = isReduced
                ? { zIndex: 20, opacity: 0 }
                : {
                    zIndex: 20,
                    transform: `translate3d(${
                      exitState.dir === 'right' ? '130%' : '-130%'
                    }, -18px, 0) rotate(${exitState.dir === 'right' ? '14deg' : '-14deg'})`,
                    opacity: 0,
                  };
            } else if (dragState.dragging) {
              const tilt = Math.max(-14, Math.min(14, dragState.dx * 0.036));
              deckClass = 'savor-deck-card savor-deck-card--dragging';
              cardStyle = {
                zIndex: 20,
                transform: `translate3d(${dragState.dx}px, ${dragState.dy}px, 0) rotate(${tilt}deg)`,
              };
            } else {
              cardStyle = {
                zIndex: 20,
                transform: 'translate3d(0, 0, 0) rotate(0deg)',
                cursor: 'grab',
              };
            }

            return (
              <Card
                key={item.id}
                as="article"
                tabIndex={isTop ? 0 : undefined}
                aria-label={
                  isTop
                    ? `${food?.name || 'Upcoming meal'}. Press Right Arrow to confirm or Left Arrow to skip.`
                    : undefined
                }
                aria-hidden={!isTop || undefined}
                data-stack-index={stackIndex}
                data-testid={isTop ? 'deck-top-card' : `deck-peek-card-${stackIndex}`}
                onKeyDown={isTop ? handleKeyDown : undefined}
                onPointerDown={isTop ? handlePointerDown : undefined}
                onPointerMove={isTop ? handlePointerMove : undefined}
                onPointerUp={isTop ? handlePointerEnd : undefined}
                onPointerCancel={isTop ? handlePointerEnd : undefined}
                onLostPointerCapture={isTop ? handleLostPointerCapture : undefined}
                style={cardStyle}
                className={`group ${deckClass} relative grid overflow-hidden rounded-3xl bg-savor-surface min-[761px]:min-h-[256px] min-[761px]:grid-cols-[220px_1fr] min-[1024px]:grid-cols-[290px_1fr] ${
                  isTop ? 'shadow-savor-card' : 'pointer-events-none'
                }`}
              >
                {/* Live Swipe Intent Stamps (Top card only) */}
                {isTop && (
                  <>
                    <div
                      aria-hidden="true"
                      data-testid="swipe-confirm-stamp"
                      style={{ opacity: confirmOpacity }}
                      className="savor-deck-stamp absolute left-5 top-14 z-30 rounded-xl border-2 border-savor-successFg bg-savor-successBg px-3.5 py-1.5 text-sm font-bold uppercase tracking-widest text-savor-successFg shadow-sm -rotate-6"
                    >
                      Confirm
                    </div>
                    <div
                      aria-hidden="true"
                      data-testid="swipe-skip-stamp"
                      style={{ opacity: skipOpacity }}
                      className="savor-deck-stamp absolute right-5 top-14 z-30 rounded-xl border-2 border-savor-errorFg bg-savor-errorBg px-3.5 py-1.5 text-sm font-bold uppercase tracking-widest text-savor-errorFg shadow-sm rotate-6"
                    >
                      Skip
                    </div>
                  </>
                )}

                {/* Appetizing Studio Food Photograph */}
                <DishPhoto
                  dish={food || item.schedule_title}
                  loading={isTop ? 'eager' : 'lazy'}
                  className="h-[190px] w-full rounded-none min-[761px]:h-full"
                >
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <ModeBadge mode={item.selection_mode} className="shadow-sm" />
                  </div>
                </DishPhoto>

                {/* Meal Details */}
                <div className="flex min-w-0 flex-col justify-between p-5 min-[761px]:p-6">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-savor-secondary tabular-nums">
                        <MealSlotBadge mealType={item.meal_type} />
                        <span className="inline-flex items-center gap-1 truncate">
                          <Clock3 className="h-3.5 w-3.5 shrink-0 text-savor-primary" aria-hidden="true" />
                          <span>{friendlyWhen}</span>
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {totalInQueue > 1 && isTop && (
                          <span
                            data-testid="deck-queue-indicator"
                            className="inline-flex items-center rounded-full border border-savor-softBorder bg-savor-softBg px-2.5 py-0.5 text-xs font-semibold tabular-nums text-savor-softFg"
                          >
                            Meal 1 of {totalInQueue}
                          </span>
                        )}
                        <Link
                          to="/confirmations"
                          tabIndex={isTop ? 0 : -1}
                          aria-label="Open all confirmations"
                          className="grid h-8 w-8 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>

                    {deadlineTimeLabel && (
                      <div className="mt-2.5 space-y-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                            item.deadline_urgency === 'urgent'
                              ? 'savor-deadline-urgent border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
                              : item.deadline_urgency === 'soon'
                              ? 'border-savor-warningBorder bg-savor-warningBg text-savor-warningFg'
                              : 'border-savor-border bg-savor-subtle text-savor-secondary'
                          }`}
                        >
                          <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Confirm by {deadlineTimeLabel}
                            {countdown ? ` · ${countdown.label}` : ''}
                          </span>
                        </span>
                        {typeof item.minutes_until_deadline === 'number' &&
                          item.minutes_until_deadline >= 0 &&
                          item.minutes_until_deadline <= 120 && (
                            <div
                              className="h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-savor-mutedBg"
                              aria-hidden="true"
                            >
                              <div
                                className={`h-full rounded-full transition-all ${
                                  item.deadline_urgency === 'urgent'
                                    ? 'bg-savor-errorFg'
                                    : item.deadline_urgency === 'soon'
                                    ? 'bg-savor-warningFg'
                                    : 'bg-savor-primary'
                                }`}
                                style={{
                                  width: `${Math.max(
                                    6,
                                    Math.min(100, (item.minutes_until_deadline / 120) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center gap-2">
                      <FoodTypeBadge dish={food} size="md" />
                      <h2 className="truncate text-xl font-bold leading-snug tracking-tight text-savor-fg">
                        {food?.name || 'Pick your next meal'}
                      </h2>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-savor-secondary">
                          {food?.restaurant_name || 'Partner Restaurant'}
                        </p>
                        {item.campus_batch && (
                          <span className="inline-flex items-center rounded-full border border-savor-successBorder bg-savor-successBg px-2 py-0.5 text-[11px] font-semibold text-savor-successFg tabular-nums">
                            Campus Batch · ₹0 delivery
                          </span>
                        )}
                      </div>

                      {pricing && (
                        <BillDetailsToggle pricing={pricing} size="md" align="right" />
                      )}
                    </div>

                    {pricing && (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-savor-secondary tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-savor-fg">
                            <Star className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                            {Number(food?.restaurant_rating || 4.5).toFixed(1)}
                          </span>
                          <span>· {Number(food?.eta_minutes || 25)} min</span>
                          {food?.approx_protein_grams && (
                            <span>· {food.approx_protein_grams}g protein</span>
                          )}
                          {food?.approx_calories && (
                            <span>· {food.approx_calories} kcal</span>
                          )}
                        </div>
                        {pricing.total_payable < 210 && (
                          <div className="inline-flex items-center rounded-full border border-savor-softBorder bg-savor-softBg/60 px-2.5 py-0.5 text-xs font-semibold text-savor-softFg tabular-nums">
                            ₹{pricing.total_payable} vs ₹210 avg Swiggy order · Save ₹{210 - pricing.total_payable}
                          </div>
                        )}
                      </div>
                    )}

                    {isUnavailable && altFood && altPricing && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-savor-warningBorder bg-savor-warningBg px-3 py-2 text-xs text-savor-warningFg tabular-nums">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          Sold out · quick swap ready: <strong>{altFood.name}</strong> (₹
                          {altPricing.total_payable})
                        </span>
                      </div>
                    )}

                    {isTop && actionError && (
                      <div
                        role="alert"
                        className="mt-3 rounded-xl border border-savor-errorBorder bg-savor-errorBg px-3 py-2 text-xs font-medium text-savor-errorFg"
                      >
                        {actionError}
                      </div>
                    )}
                  </div>

                  {/* Confirm / Swap / Skip Row (one-handed thumb reach on mobile; hidden on behind cards) */}
                  <div className={`mt-4 space-y-2.5 pt-2 ${isTop ? '' : 'invisible'}`}>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        variant="secondary"
                        tabIndex={isTop ? 0 : -1}
                        disabled={Boolean(busyId)}
                        className="order-1 min-h-[48px] flex-1 md:order-3 md:min-h-0 md:flex-none"
                        onClick={() => commitSwipe('left', item, onSkip)}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Skip
                      </Button>

                      {isUnavailable && altFood ? (
                        <Button
                          tabIndex={isTop ? 0 : -1}
                          loading={busyId === item.id}
                          className="order-2 min-h-[48px] flex-[1.6] md:order-1 md:min-h-0 md:flex-none"
                          onClick={() => commitSwipe('right', item, onApproveAlternative)}
                        >
                          {busyId !== item.id && (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                          Swap to {altFood.name}
                        </Button>
                      ) : (
                        <Button
                          tabIndex={isTop ? 0 : -1}
                          loading={busyId === item.id}
                          disabled={!food || Boolean(busyId)}
                          className="order-2 min-h-[48px] flex-[1.6] md:order-1 md:min-h-0 md:flex-none"
                          onClick={() => commitSwipe('right', item, onConfirm)}
                        >
                          {busyId !== item.id && (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                          {isTodayIst ? "Confirm meal" : `Confirm meal`}
                        </Button>
                      )}

                      {onOpenSwap &&
                        item.selection_mode === 'ai' &&
                        !isUnavailable && (
                          <Button
                            variant="secondary"
                            tabIndex={isTop ? 0 : -1}
                            disabled={Boolean(busyId)}
                            className="order-3 min-h-[44px] w-full md:order-2 md:min-h-0 md:w-auto"
                            onClick={() => onOpenSwap(item)}
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            Swap dish
                          </Button>
                        )}
                    </div>

                    <p className="text-[11px] font-semibold text-savor-secondary">
                      Nothing is ordered until you confirm · Auto-skips if missed
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
      </div>

      {totalInQueue > 1 && (
        <div className={`${hintMarginClass} flex flex-wrap items-center justify-between gap-3 pt-1`}>
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Meal deck position">
            {Array.from({ length: totalInQueue }).map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === 0
                    ? 'w-5 bg-savor-primary'
                    : 'w-2 bg-savor-borderStrong'
                }`}
              />
            ))}
          </div>
          <Link
            to="/confirmations"
            className="group inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
          >
            <span>Review all {totalInQueue} pending meals</span>
            <SmoothArrow size="xs" />
          </Link>
        </div>
      )}

      {!swipeHintSeen && totalInQueue > 0 && (
        <div
          className={`${totalInQueue > 1 ? 'mt-2' : hintMarginClass} flex items-center justify-center gap-2 text-center text-xs text-savor-muted`}
        >
          <span>Swipe left to skip · right to confirm</span>
          <button
            type="button"
            onClick={() => {
              markSwipeHintSeen();
              setSwipeHintSeen(true);
            }}
            className="font-semibold text-savor-secondary underline hover:text-savor-fg"
          >
            Got it
          </button>
        </div>
      )}
    </section>
  );
}
