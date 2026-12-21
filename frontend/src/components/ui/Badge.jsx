import React from 'react';
import { Sparkles, UtensilsCrossed } from 'lucide-react';

const TONE_CLASSES = {
  neutral: 'bg-savor-mutedBg text-savor-secondary border-transparent',
  primary: 'bg-savor-activeBg text-savor-activeFg border-transparent',
  ai: 'bg-savor-aiBg text-savor-aiFg border-savor-aiBorder',
  success: 'bg-savor-successBg text-savor-successFg border-savor-successBorder',
  warning: 'bg-savor-warningBg text-savor-warningFg border-savor-warningBorder',
  info: 'bg-savor-infoBg text-savor-infoFg border-savor-infoBorder',
  error: 'bg-savor-errorBg text-savor-errorFg border-savor-errorBorder',
};

export function Badge({ tone = 'neutral', className = '', children, ...props }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}

export function AiBadge({ label = 'AI Pick', className = '' }) {
  return (
    <Badge tone="ai" className={className}>
      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}

export function ModeBadge({ mode = 'fixed', label, className = '' }) {
  if (mode === 'ai') {
    return <AiBadge label={label || 'AI Pick'} className={className} />;
  }
  return (
    <Badge tone="neutral" className={className}>
      <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-savor-primary" aria-hidden="true" />
      <span>{label || 'Fixed Meal'}</span>
    </Badge>
  );
}

const STATUS_META = {
  confirmed: { label: 'Confirmed', tone: 'success' },
  pending_confirmation: { label: 'Waiting on you', tone: 'warning' },
  scheduled_routine: { label: 'Lined up', tone: 'info' },
  planned: { label: 'Lined up', tone: 'info' },
  skipped: { label: 'Skipped', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'error' },
  expired: { label: 'Missed', tone: 'error' },
  unavailable: { label: 'Sold out', tone: 'warning' },
};

export function MealSlotBadge({ mealType = 'lunch', className = '' }) {
  const isDinner = String(mealType).toLowerCase() === 'dinner';
  return (
    <Badge
      tone={isDinner ? 'info' : 'primary'}
      className={`capitalize ${className}`}
    >
      {isDinner ? 'Dinner' : 'Lunch'}
    </Badge>
  );
}

export function StatusBadge({ status, labelOverride, className = '' }) {
  const meta = STATUS_META[status] || { label: status || 'Pending', tone: 'neutral' };
  return (
    <Badge tone={meta.tone} className={className}>
      {labelOverride || meta.label}
    </Badge>
  );
}
