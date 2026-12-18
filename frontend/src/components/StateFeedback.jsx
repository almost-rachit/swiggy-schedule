import React from 'react';
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import Button from './ui/Button.jsx';

export function LoadingState({ message = 'Loading meal plans...' }) {
  return (
    <div
      role="status"
      aria-label={message}
      className="space-y-3 rounded-savor border border-savor-border bg-savor-surface p-6 shadow-savor-card"
    >
      <div className="h-4 w-40 animate-pulse rounded bg-savor-mutedBg" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-savor-sm bg-savor-subtle" />
        <div className="h-24 animate-pulse rounded-savor-sm bg-savor-subtle" />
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
    <div className="flex flex-col items-center justify-center rounded-savor border border-dashed border-savor-borderStrong bg-savor-surface px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-savor-activeBg text-savor-primary">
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
      className="flex flex-col items-center justify-center rounded-savor border border-savor-errorBorder bg-savor-errorBg px-6 py-8 text-center"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-savor-surface text-savor-errorFg shadow-sm">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-savor-errorFg">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-savor-errorFg/90">{description}</p>
      {onRetry && (
        <Button variant="destructiveSolid" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try Again
        </Button>
      )}
    </div>
  );
}
