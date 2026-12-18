import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  Check,
  Clock3,
  MoreHorizontal,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import Button, { buttonClasses } from './ui/Button.jsx';
import { Card } from './ui/Card.jsx';
import { ModeBadge } from './ui/Badge.jsx';
import { ErrorState } from './StateFeedback.jsx';
import {
  formatIstTime,
  getConfirmationTimeRemaining,
  getTodayIstDateStr,
} from '../utils/istDate.js';

const MEAL_IMAGE_URL =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80';

export default function UpcomingMealHero({
  occurrence,
  loading = false,
  error = '',
  onRetry,
  onConfirm,
  onSkip,
  onApproveAlternative,
}) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  if (loading) {
    return (
      <Card
        role="status"
        className="grid min-h-[240px] animate-pulse overflow-hidden min-[761px]:grid-cols-[300px_1fr]"
      >
        <div className="h-[180px] bg-savor-mutedBg min-[761px]:h-auto" />
        <div className="space-y-4 p-6">
          <div className="h-3 w-28 rounded bg-savor-mutedBg" />
          <div className="h-6 w-56 rounded bg-savor-mutedBg" />
          <div className="h-4 w-40 rounded bg-savor-mutedBg" />
          <div className="h-10 w-48 rounded bg-savor-mutedBg" />
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Could not load upcoming meal"
        description={error}
        onRetry={onRetry}
      />
    );
  }

  if (!occurrence) {
    return (
      <Card as="section" className="flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="grid h-12 w-12 place-items-center rounded-savor bg-savor-activeBg text-savor-primary">
          <Utensils className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-savor-fg">
          No upcoming meals scheduled yet
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-savor-secondary">
          Create a recurring lunch or dinner schedule to receive 30-minute pre-order
          confirmations and budget-validated recommendations.
        </p>
        <Link to="/create-schedule" className={buttonClasses({ className: 'mt-5' })}>
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Create Schedule
        </Link>
      </Card>
    );
  }

  const food = occurrence.food_item;
  const pricing = occurrence.pricing;
  const isUnavailable = occurrence.status === 'unavailable';
  const altFood = occurrence.alternative_food_item;
  const altPricing = occurrence.alternative_pricing;
  const isTodayIst = occurrence.scheduled_date === getTodayIstDateStr();
  const deadlineTimeLabel = formatIstTime(
    occurrence.confirmation_deadline,
    occurrence.timezone
  );
  const countdown = getConfirmationTimeRemaining(occurrence.confirmation_deadline);

  async function handleAction(fn) {
    if (!fn || busy) return;
    setActionError('');
    setBusy(true);
    try {
      await fn(occurrence.id);
    } catch (err) {
      setActionError(err.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      as="section"
      aria-label="Upcoming meal"
      className="grid overflow-hidden min-[761px]:min-h-[240px] min-[761px]:grid-cols-[290px_1fr]"
    >
      {/* Food Photograph */}
      <div className="relative h-[180px] w-full bg-savor-mutedBg min-[761px]:h-full">
        {!imgFailed ? (
          <img
            src={MEAL_IMAGE_URL}
            alt={food?.name || 'Scheduled meal'}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-savor-subtle text-savor-primary">
            <Utensils className="h-8 w-8" aria-hidden="true" />
          </div>
        )}

        <div className="absolute left-3 top-3">
          <ModeBadge mode={occurrence.selection_mode} className="shadow-sm" />
        </div>
      </div>

      {/* Meal Details */}
      <div className="flex flex-col justify-between p-5 min-[761px]:p-6">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-secondary tabular-nums">
              <span className="h-2 w-2 rounded-full bg-savor-primary" />
              {occurrence.scheduled_date} • {occurrence.meal_type}
            </span>
            <Link
              to="/confirmations"
              aria-label="Open all confirmations"
              className="grid h-8 w-8 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <h2 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-savor-fg">
            {food?.name || 'No Eligible Meal Assigned'}
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-savor-secondary">
            {food?.restaurant_name || 'Partner Restaurant'} •{' '}
            <span className="font-normal text-savor-muted">Simulated Order</span>
          </p>

          {/* Meta & Fee Breakdown */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-savor-secondary tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Clock3 className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              {occurrence.preferred_time} ({occurrence.timezone})
            </span>

            {pricing && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Wallet className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                Item ₹{pricing.item_price} + Delivery ₹{pricing.delivery_fee} + Platform ₹
                {pricing.platform_fee} ={' '}
                <strong className="font-bold text-savor-fg">
                  ₹{pricing.total_payable}
                </strong>
              </span>
            )}
          </div>

          {isUnavailable && altFood && altPricing && (
            <div className="mt-3 flex items-start gap-2 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg px-3 py-2 text-xs text-savor-warningFg tabular-nums">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Unavailable — suggested alternative: <strong>{altFood.name}</strong> (₹
                {altPricing.total_payable} incl. fees)
              </span>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="mt-3 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-3 py-2 text-xs font-medium text-savor-errorFg"
            >
              {actionError}
            </div>
          )}
        </div>

        {/* Confirm / Skip Row & Reminder Note */}
        <div className="mt-4 space-y-2.5 pt-2">
          <div className="flex flex-wrap items-center gap-2.5">
            {isUnavailable && altFood ? (
              <Button
                loading={busy}
                onClick={() => handleAction(onApproveAlternative)}
              >
                {!busy && <Check className="h-4 w-4" aria-hidden="true" />}
                Approve {altFood.name}
              </Button>
            ) : (
              <Button
                loading={busy}
                disabled={!food}
                onClick={() => handleAction(onConfirm)}
              >
                {!busy && <Check className="h-4 w-4" aria-hidden="true" />}
                {isTodayIst
                  ? "Confirm Today's Meal"
                  : `Confirm Meal (${occurrence.scheduled_date})`}
              </Button>
            )}

            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => handleAction(onSkip)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Skip
            </Button>
          </div>

          <p className="flex flex-wrap items-center gap-1.5 text-xs text-savor-secondary tabular-nums">
            <Bell className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />
            <span>
              {deadlineTimeLabel
                ? `Confirm by ${deadlineTimeLabel} (${occurrence.timezone || 'Asia/Kolkata'})${
                    countdown ? ` • ${countdown.label}` : ''
                  }`
                : '30-minute reminder window before delivery'}{' '}
              • No order is placed without your confirmation.
            </span>
          </p>
        </div>
      </div>
    </Card>
  );
}
