import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const SCHEDULE_TABS = [
  { to: '/schedules', label: 'My schedule' },
  { to: '/calendar', label: 'Calendar' },
  { to: '/groups', label: 'Group meals' },
  { to: '/exam-mode', label: 'Exam & late-night' },
  { to: '/create-schedule', label: '+ New' },
];

const ORDERS_TABS = [
  { to: '/confirmations', label: 'Confirmations' },
  { to: '/history', label: 'Order history' },
  { to: '/fixed-food', label: 'Fixed menu' },
  { to: '/discover', label: 'Campus discover' },
  { to: '/rewards', label: 'Campus rewards' },
];

/**
 * Slim mobile scrollable pill bar (md:hidden) shown at the top of Schedule & Orders
 * hub routes so every Desktop destination is 1 thumb tap away on phones.
 */
export default function MobileSubNav() {
  const { pathname } = useLocation();

  let tabs = null;
  let ariaLabel = '';

  if (
    pathname.startsWith('/schedules') ||
    pathname.startsWith('/groups') ||
    pathname.startsWith('/calendar') ||
    pathname.startsWith('/exam-mode') ||
    pathname.startsWith('/create-schedule')
  ) {
    tabs = SCHEDULE_TABS;
    ariaLabel = 'Schedule sections';
  } else if (
    pathname.startsWith('/confirmations') ||
    pathname.startsWith('/history') ||
    pathname.startsWith('/fixed-food') ||
    pathname.startsWith('/discover') ||
    pathname.startsWith('/rewards')
  ) {
    tabs = ORDERS_TABS;
    ariaLabel = 'Orders sections';
  }

  if (!tabs) return null;

  return (
    <div className="px-4 pt-3 md:hidden">
      <nav
        aria-label={ariaLabel}
        className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                  : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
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
