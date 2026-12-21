import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  BellRing,
  CalendarDays,
  ChevronRight,
  History,
  Home,
  Sparkles,
} from 'lucide-react';
import ProfileFooter from './ProfileFooter.jsx';
import BiteableIcon from '../ui/BiteableIcon.jsx';

export default function Sidebar({
  activeSchedulesCount = 0,
  pendingConfirmationsCount = 0,
  tabBiteStates = {},
  onTabBite,
  onHelpClick,
}) {
  const primaryLinks = [
    { tabKey: 'overview', to: '/', label: 'Overview', icon: Home, end: true },
    {
      tabKey: 'schedule',
      to: '/create-schedule',
      label: 'My schedule',
      icon: CalendarDays,
      badge: activeSchedulesCount > 0 ? activeSchedulesCount : null,
    },
    { tabKey: 'food', to: '/ai-config', label: 'Food preferences', veggie: 'carrot' },
  ];

  const secondaryLinks = [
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
          `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-[transform,background-color,color] duration-150 active:scale-[0.985] ${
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
    <aside className="sticky top-0 hidden h-screen min-h-screen flex-col border-r border-savor-border bg-savor-surface/92 px-5 pb-5 pt-7 backdrop-blur-sm min-[761px]:flex">
      {/* Brand (Biteable Main Logo) */}
      <Link
        to="/"
        aria-label="Swiggy Schedule home"
        onClick={onTabBite ? () => onTabBite('logo') : undefined}
        className="flex items-center gap-2.5 px-1.5 pb-8 text-xl font-bold tracking-tight text-savor-fg"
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

      {/* Primary Meals Navigation */}
      <div className="px-3 pb-2.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Your Meals
      </div>
      <nav aria-label="Main navigation" className="grid gap-1">
        {primaryLinks.map(renderLink)}
      </nav>

      <div className="mt-6 px-3 pb-2.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Menu &amp; Orders
      </div>
      <nav aria-label="Menu and orders navigation" className="grid gap-1">
        {secondaryLinks.map(renderLink)}
      </nav>

      {/* Bottom Help Card & Profile */}
      <div className="mt-auto pt-4">
        <div className="mb-4 rounded-savor border border-savor-border bg-savor-subtle px-3.5 py-3.5 transition-colors">
          <div className="mb-2.5 grid h-8 w-8 place-items-center rounded-savor-sm bg-savor-activeBg text-savor-activeFg">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <strong className="block text-xs font-bold text-savor-fg">
            Meals, on your terms.
          </strong>
          <p className="mb-2.5 mt-1 text-xs leading-relaxed text-savor-secondary">
            Set it up once. Stay in control every day.
          </p>
          <button
            type="button"
            onClick={onHelpClick}
            className="inline-flex items-center gap-1 text-xs font-semibold text-savor-activeFg hover:underline"
          >
            How it works
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ProfileFooter />
      </div>
    </aside>
  );
}
