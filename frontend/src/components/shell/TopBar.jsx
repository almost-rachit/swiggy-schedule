import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import DeliveryLocation from './DeliveryLocation.jsx';
import NotificationButton from './NotificationButton.jsx';
import ProfileFooter from './ProfileFooter.jsx';

export default function TopBar({
  pendingConfirmationsCount = 0,
  deliveryAddress,
  onSelectAddress,
}) {
  return (
    <header
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      className="sticky top-0 z-30 flex min-h-[56px] items-center justify-between gap-2 border-b border-savor-border bg-savor-surface/90 px-3 backdrop-blur-md transition-colors sm:px-6 md:min-h-[72px] md:justify-end md:gap-3 lg:px-7"
    >
      {/* Mobile Left: Tappable delivery location */}
      <div className="min-w-0 flex-1 md:flex-none">
        <DeliveryLocation
          address={deliveryAddress}
          onSelectAddress={onSelectAddress}
        />
      </div>

      {/* Right Controls: 44x44 touch targets on mobile, Profile only on >= 768px */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <Link
          to="/calendar"
          aria-label="Open Calendar"
          title="Calendar"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-savor-border bg-savor-surface text-xs font-semibold text-savor-secondary transition-colors hover:border-savor-softBorder hover:bg-savor-softBg hover:text-savor-softFg md:h-9 md:w-auto md:rounded-savor-sm md:px-3"
        >
          <CalendarDays className="h-4.5 w-4.5 shrink-0 md:h-4 md:w-4" aria-hidden="true" />
          <span className="hidden md:inline">Calendar</span>
        </Link>

        <NotificationButton unreadCount={pendingConfirmationsCount} />

        <div className="hidden md:block">
          <ProfileFooter deliveryAddress={deliveryAddress} />
        </div>
      </div>
    </header>
  );
}
