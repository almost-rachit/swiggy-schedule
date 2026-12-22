import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BellRing,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  Compass,
  Cpu,
  EyeOff,
  Gift,
  History,
  Home,
  Moon,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import BiteableIcon from '../ui/BiteableIcon.jsx';

export default function Sidebar({
  pendingConfirmationsCount = 0,
  tabBiteStates = {},
  onTabBite,
}) {
  const { pathname } = useLocation();
  const isHiddenRoute = pathname.startsWith('/partner') || pathname.startsWith('/impact');
  const [hiddenOpen, setHiddenOpen] = useState(isHiddenRoute);

  useEffect(() => {
    if (isHiddenRoute) setHiddenOpen(true);
  }, [isHiddenRoute]);
  const primaryLinks = [
    { tabKey: 'overview', to: '/', label: 'Overview', icon: Home, end: true },
    { tabKey: 'schedule', to: '/schedules', label: 'My schedule', icon: CalendarDays },
    { tabKey: 'calendar', to: '/calendar', label: 'Calendar', icon: CalendarRange },
    { tabKey: 'groups', to: '/groups', label: 'Group meals', icon: Users },
    { tabKey: 'exam', to: '/exam-mode', label: 'Exam & late-night', icon: Moon },
    { tabKey: 'food', to: '/ai-config', label: 'Food preferences', veggie: 'carrot' },
    { tabKey: 'budget', to: '/budget', label: 'Budget', icon: Wallet },
  ];

  const secondaryLinks = [
    { tabKey: 'discover', to: '/discover', label: 'Campus discover', icon: Compass },
    { tabKey: 'rewards', to: '/rewards', label: 'Campus rewards', icon: Gift },
    { tabKey: 'fixed', to: '/fixed-food', label: 'Fixed menu', veggie: 'pepper' },
    {
      tabKey: 'confirmations',
      to: '/confirmations',
      label: 'Confirmations',
      icon: BellRing,
      badge: pendingConfirmationsCount > 0 ? pendingConfirmationsCount : null,
    },
    { tabKey: 'history', to: '/history', label: 'Order history', icon: History },
  ];

  function renderLink(item) {
    const bState = tabBiteStates[item.tabKey];
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={onTabBite ? () => onTabBite(item.tabKey) : undefined}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.985] ${
            isActive
              ? 'bg-savor-activeBg font-semibold text-savor-activeFg'
              : 'text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
          }`
        }
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center">
          <BiteableIcon
            tabKey={item.tabKey}
            icon={item.icon || null}
            veggie={item.veggie || null}
            stage={bState?.stage || 0}
            regrowing={Boolean(bState?.regrowing)}
            burstKey={bState?.burstKey || 0}
          />
        </span>
        <span className="truncate">{item.label}</span>
        {item.badge !== null && item.badge !== undefined && (
          <span className="ml-auto rounded-full bg-savor-activeBgStrong px-2 py-0.5 text-xs font-bold tabular-nums text-savor-activeFg">
            {item.badge}
          </span>
        )}
      </NavLink>
    );
  }

  return (
    <aside className="sticky top-0 hidden h-screen min-h-screen flex-col overflow-y-auto border-r border-savor-border bg-savor-surface/92 px-5 pb-5 pt-7 backdrop-blur-sm md:flex">
      {/* Brand (Biteable Main Logo) */}
      <Link
        to="/"
        aria-label="Swiggy Schedule home"
        onClick={onTabBite ? () => onTabBite('logo') : undefined}
        className="flex shrink-0 items-center gap-2.5 px-1.5 pb-6 text-xl font-bold tracking-tight text-savor-fg"
      >
        <BiteableIcon
          tabKey="logo"
          isLogo
          stage={tabBiteStates.logo?.stage || 0}
          regrowing={Boolean(tabBiteStates.logo?.regrowing)}
          burstKey={tabBiteStates.logo?.burstKey || 0}
        />
        <span>
          swiggy<span className="text-sm font-medium text-savor-muted"> schedule</span>
        </span>
      </Link>

      {/* Group 1: Your Meals */}
      <div className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Your Meals
      </div>
      <nav aria-label="Your meals navigation" className="grid gap-0.5">
        {primaryLinks.map(renderLink)}
      </nav>

      {/* Group 2: Menu & Orders */}
      <div className="mt-5 px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Menu &amp; Orders
      </div>
      <nav aria-label="Menu and orders navigation" className="grid gap-0.5">
        {secondaryLinks.map(renderLink)}
      </nav>

      {/* Quiet collapsed-by-default Hidden section */}
      <div className="mt-auto border-t border-savor-border pt-3">
        <button
          type="button"
          aria-expanded={hiddenOpen}
          onClick={() => setHiddenOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-savor-muted transition-colors hover:bg-savor-subtle hover:text-savor-fg"
        >
          <span className="inline-flex items-center gap-2">
            <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Hidden</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              hiddenOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {hiddenOpen && (
          <div className="mt-1 space-y-1 pl-2">
            <NavLink
              to="/partner"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-savor-activeBg text-savor-activeFg'
                    : 'text-savor-muted hover:bg-savor-subtle hover:text-savor-fg'
                }`
              }
            >
              <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Partner Portal</span>
            </NavLink>
            <NavLink
              to="/impact"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-savor-activeBg text-savor-activeFg'
                    : 'text-savor-muted hover:bg-savor-subtle hover:text-savor-fg'
                }`
              }
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Swiggy Impact &amp; MCP</span>
            </NavLink>
          </div>
        )}
      </div>
    </aside>
  );
}
