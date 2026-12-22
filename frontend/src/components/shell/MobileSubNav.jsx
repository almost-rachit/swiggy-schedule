import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const SCHEDULE_TABS = [
  { to: '/schedules', label: 'My Schedules' },
  { to: '/groups', label: 'Groups' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/create-schedule', label: '+ New' },
];

const ORDERS_TABS = [
  { to: '/confirmations', label: 'Confirm' },
  { to: '/history', label: 'History' },
  { to: '/fixed-food', label: 'Menu' },
];

/**
 * Slim mobile segmented switcher shown at the top of Schedule & Orders hub routes
 * so students can reach Calendar, + New, History, and Menu in 1 thumb tap.
 */
export default function MobileSubNav() {
  const { pathname } = useLocation();

  let tabs = null;
  let ariaLabel = '';

  if (
    pathname.startsWith('/schedules') ||
    pathname.startsWith('/groups') ||
    pathname.startsWith('/calendar') ||
    pathname.startsWith('/create-schedule')
  ) {
    tabs = SCHEDULE_TABS;
    ariaLabel = 'Schedule sections';
  } else if (
    pathname.startsWith('/confirmations') ||
    pathname.startsWith('/history') ||
    pathname.startsWith('/fixed-food')
  ) {
    tabs = ORDERS_TABS;
    ariaLabel = 'Orders sections';
  }

  if (!tabs) return null;

  return (
    <div className="px-4 pt-3 md:hidden">
      <nav
        aria-label={ariaLabel}
        className={`grid ${tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1 rounded-2xl border border-savor-border bg-savor-mutedBg p-1`}
      >
        {tabs.map((tab) => {
          const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[38px] items-center justify-center rounded-xl px-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-savor-surface text-savor-primary shadow-sm'
                  : 'text-savor-secondary hover:text-savor-fg'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
