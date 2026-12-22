import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Home, ShoppingBag, User } from 'lucide-react';

const TABS = [
  {
    id: 'home',
    label: 'Home',
    to: '/',
    icon: Home,
    match: (path) => path === '/',
  },
  {
    id: 'schedule',
    label: 'Schedule',
    to: '/schedules',
    icon: CalendarDays,
    match: (path) =>
      path.startsWith('/schedules') ||
      path.startsWith('/groups') ||
      path.startsWith('/calendar') ||
      path.startsWith('/create-schedule'),
  },
  {
    id: 'orders',
    label: 'Orders',
    to: '/confirmations',
    icon: ShoppingBag,
    match: (path) =>
      path.startsWith('/confirmations') ||
      path.startsWith('/history') ||
      path.startsWith('/fixed-food'),
  },
  {
    id: 'profile',
    label: 'Profile',
    to: '/profile',
    icon: User,
    match: (path) =>
      path.startsWith('/profile') ||
      path.startsWith('/ai-config') ||
      path.startsWith('/notifications') ||
      path.startsWith('/under-the-hood'),
  },
];

export default function MobileBottomNav({ pendingConfirmationsCount = 0 }) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Mobile navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-savor-border bg-savor-surface/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-4">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.match(pathname);
          return (
            <NavLink
              key={tab.id}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-transform active:scale-[0.95] ${
                active ? 'text-savor-primary' : 'text-savor-muted hover:text-savor-fg'
              }`}
            >
              <span className="relative flex h-6 w-6 items-center justify-center">
                <Icon
                  className="h-5 w-5"
                  strokeWidth={active ? 2.25 : 1.9}
                  aria-hidden="true"
                />
                {tab.id === 'orders' && pendingConfirmationsCount > 0 && (
                  <span
                    aria-label={`${pendingConfirmationsCount} pending`}
                    className="absolute -right-2.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-savor-primary px-1 text-[10px] font-bold leading-none tabular-nums text-savor-inverse"
                  >
                    {pendingConfirmationsCount > 9 ? '9+' : pendingConfirmationsCount}
                  </span>
                )}
              </span>
              <span className="leading-none">{tab.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
