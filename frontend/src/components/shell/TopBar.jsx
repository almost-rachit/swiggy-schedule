import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import DeliveryLocation from './DeliveryLocation.jsx';
import NotificationButton from './NotificationButton.jsx';
import BiteableIcon from '../ui/BiteableIcon.jsx';

export default function TopBar({
  pendingConfirmationsCount = 0,
  deliveryAddress,
  onSelectAddress,
  onJumpToCalendar,
  logoBiteState = null,
  onLogoBite,
}) {
  return (
    <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-2 border-b border-savor-border bg-savor-surface/85 px-3 backdrop-blur-md transition-colors sm:px-6 min-[761px]:h-[72px] min-[761px]:justify-end min-[761px]:gap-3 lg:px-7">
      {/* Mobile Brand (Biteable Main Logo) */}
      <Link
        to="/"
        aria-label="Swiggy Schedule home"
        onClick={onLogoBite}
        className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-savor-fg min-[761px]:hidden"
      >
        <BiteableIcon
          tabKey="logo"
          isLogo
          stage={logoBiteState?.stage || 0}
          regrowing={Boolean(logoBiteState?.regrowing)}
          burstKey={logoBiteState?.burstKey || 0}
        />
        <span className="hidden min-[420px]:inline">
          swiggy<span className="text-xs font-medium text-savor-muted"> schedule</span>
        </span>
      </Link>

      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
        <DeliveryLocation
          address={deliveryAddress}
          onSelectAddress={onSelectAddress}
        />

        {/* Quick Calendar Shortcut */}
        {onJumpToCalendar && (
          <button
            type="button"
            onClick={onJumpToCalendar}
            aria-label="Jump to Calendar"
            title="Jump to Calendar"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-savor-sm border border-savor-border bg-savor-surface text-xs font-semibold text-savor-secondary transition-colors hover:border-savor-softBorder hover:bg-savor-softBg hover:text-savor-softFg sm:h-9 sm:w-auto sm:px-3"
          >
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Calendar</span>
          </button>
        )}

        <NotificationButton unreadCount={pendingConfirmationsCount} />
      </div>
    </header>
  );
}
