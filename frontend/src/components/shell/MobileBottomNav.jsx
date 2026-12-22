import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Home, ShoppingBag, User } from 'lucide-react';
import BiteableIcon from '../ui/BiteableIcon.jsx';

const TABS = [
  {
    id: 'home',
    tabKey: 'mobile_home',
    label: 'Home',
    to: '/',
    icon: Home,
    match: (path) => path === '/',
  },
  {
    id: 'schedule',
    tabKey: 'mobile_schedule',
    label: 'Schedule',
    to: '/schedules',
    icon: CalendarDays,
    match: (path) =>
      path.startsWith('/schedules') ||
      path.startsWith('/groups') ||
      path.startsWith('/calendar') ||
      path.startsWith('/exam-mode') ||
      path.startsWith('/create-schedule'),
  },
  {
    id: 'orders',
    tabKey: 'mobile_orders',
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
    tabKey: 'mobile_profile',
    label: 'Profile',
    to: '/profile',
    icon: User,
    match: (path) =>
      path.startsWith('/profile') ||
      path.startsWith('/ai-config') ||
      path.startsWith('/budget') ||
      path.startsWith('/discover') ||
      path.startsWith('/rewards') ||
      path.startsWith('/partner') ||
      path.startsWith('/notifications') ||
      path.startsWith('/impact') ||
      path.startsWith('/under-the-hood'),
  },
];

export default function MobileBottomNav({
  pendingConfirmationsCount = 0,
  tabBiteStates = {},
  onTabBite,
}) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Mobile navigation"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-savor-border bg-savor-surface/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-4">
        {TABS.map((tab) => {
          const active = tab.match(pathname);
          const bState = tabBiteStates[tab.tabKey];
          return (
            <NavLink
              key={tab.id}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              onClick={onTabBite ? () => onTabBite(tab.tabKey) : undefined}
              className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-transform active:scale-[0.95] ${
                active ? 'text-savor-primary' : 'text-savor-muted hover:text-savor-fg'
              }`}
            >
              <span className="relative flex h-6 w-6 items-center justify-center">
                <BiteableIcon
                  tabKey={tab.tabKey}
                  icon={tab.icon}
                  stage={bState?.stage || 0}
                  regrowing={Boolean(bState?.regrowing)}
                  burstKey={bState?.burstKey || 0}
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
