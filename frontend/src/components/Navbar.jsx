import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarPlus,
  UtensilsCrossed,
  Sparkles,
  BellRing,
  History,
  CalendarClock,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { to: '/create-schedule', label: 'Create Schedule', shortLabel: 'Schedule', icon: CalendarPlus },
  { to: '/fixed-food', label: 'Fixed Food', shortLabel: 'Menu', icon: UtensilsCrossed },
  { to: '/ai-config', label: 'AI Config', shortLabel: 'AI', icon: Sparkles },
  { to: '/confirmations', label: 'Confirmations', shortLabel: 'Confirm', icon: BellRing },
  { to: '/history', label: 'Order History', shortLabel: 'History', icon: History },
];

export default function Navbar() {
  const { confirmations } = useMealPlanner();
  const pendingCount = confirmations.filter(
    (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
  ).length;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-savor-border bg-savor-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-savor-sm bg-savor-primary text-savor-inverse shadow-sm">
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-savor-fg sm:text-base">
                Swiggy Scheduled Meals
              </span>
              <span className="hidden text-xs font-medium text-savor-secondary sm:block">
                Plan once • Confirm daily
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `relative flex items-center gap-1.5 rounded-savor-sm px-3 py-2 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-savor-activeBg text-savor-activeFg'
                        : 'text-savor-secondary hover:bg-savor-mutedBg hover:text-savor-fg'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.to === '/confirmations' && pendingCount > 0 && (
                    <span className="ml-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-savor-primary px-1 text-[10px] font-bold tabular-nums text-savor-inverse">
                      {pendingCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-savor-warningBorder bg-savor-warningBg px-2.5 py-1 text-xs font-semibold text-savor-warningFg">
              UI Preview
            </span>
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-savor-border bg-savor-surface lg:hidden"
      >
        <div className="grid grid-cols-6">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold transition-colors ${
                    isActive ? 'text-savor-primary' : 'text-savor-secondary'
                  }`
                }
              >
                <div className="relative">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.to === '/confirmations' && pendingCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-savor-primary px-1 text-[10px] font-bold tabular-nums text-savor-inverse">
                      {pendingCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </>
  );
}
