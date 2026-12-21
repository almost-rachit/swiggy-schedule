import React from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import Button from './ui/Button.jsx';

export function LoadingState({ message = 'Loading meal plans...' }) {
  return (
    <div
      role="status"
      aria-label={message}
      className="space-y-4 rounded-2xl border border-savor-border bg-savor-surface p-5 shadow-savor-card sm:p-6"
    >
      <div className="h-4 w-36 rounded-full bg-savor-mutedBg savor-shimmer" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="flex items-center gap-3 rounded-2xl border border-savor-border bg-savor-subtle p-3"
          >
            <div className="h-14 w-14 shrink-0 rounded-xl bg-savor-mutedBg savor-shimmer" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-3/4 rounded-full bg-savor-mutedBg savor-shimmer" />
              <div className="h-3 w-1/2 rounded-full bg-savor-mutedBg savor-shimmer" />
            </div>
            <div className="h-5 w-11 shrink-0 rounded-full bg-savor-mutedBg savor-shimmer" />
          </div>
        ))}
      </div>
      <p className="text-xs font-medium text-savor-secondary">{message}</p>
    </div>
  );
}

export function EmptyState({
  title = 'Nothing here yet',
  description = 'Get started by creating your first meal schedule.',
  actionLabel,
  onAction,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-savor-borderStrong bg-savor-surface px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-savor-activeBg text-savor-primary">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-savor-fg">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-savor-secondary">{description}</p>
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Could not load data',
  description = 'Something went wrong while loading this section.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-savor-errorBorder bg-savor-errorBg px-6 py-8 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-savor-surface text-savor-errorFg shadow-sm">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-savor-errorFg">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-savor-errorFg">{description}</p>
      {onRetry && (
        <Button variant="destructiveSolid" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try Again
        </Button>
      )}
    </div>
  );
}
