import React from 'react';
import { Link } from 'react-router-dom';
import { Utensils } from 'lucide-react';
import DeliveryLocation from './DeliveryLocation.jsx';
import NotificationButton from './NotificationButton.jsx';

export default function TopBar({
  pendingConfirmationsCount = 0,
  deliveryAddress,
  onSelectAddress,
}) {
  return (
    <header className="sticky top-0 z-30 flex h-[58px] items-center justify-between border-b border-savor-border bg-savor-surface/85 px-[18px] backdrop-blur min-[761px]:h-[76px] min-[761px]:justify-end min-[761px]:gap-5 min-[761px]:px-[42px]">
      {/* Mobile Brand */}
      <Link
        to="/"
        className="flex items-center gap-2 text-base font-bold tracking-tight text-savor-fg min-[761px]:hidden"
      >
        <span className="grid h-7 w-7 place-items-center rounded-savor-sm bg-savor-primary text-savor-inverse">
          <Utensils className="h-4 w-4" aria-hidden="true" />
        </span>
        <span>
          swiggy<span className="text-xs font-medium text-savor-muted"> schedule</span>
        </span>
      </Link>

      <div className="flex items-center gap-3">
        <DeliveryLocation
          address={deliveryAddress}
          onSelectAddress={onSelectAddress}
        />
        <NotificationButton unreadCount={pendingConfirmationsCount} />
      </div>
    </header>
  );
}
