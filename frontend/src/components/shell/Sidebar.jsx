import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  BellRing,
  CalendarDays,
  ChevronRight,
  Heart,
  History,
  Home,
  Sparkles,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import ProfileFooter from './ProfileFooter.jsx';

export default function Sidebar({
  activeSchedulesCount = 0,
  pendingConfirmationsCount = 0,
  onHelpClick,
}) {
  const primaryLinks = [
    { to: '/', label: 'Overview', icon: Home, end: true },
    {
      to: '/create-schedule',
      label: 'My schedule',
      icon: CalendarDays,
      badge: activeSchedulesCount > 0 ? activeSchedulesCount : null,
    },
    { to: '/ai-config', label: 'Food preferences', icon: Heart },
  ];

  const secondaryLinks = [
    { to: '/fixed-food', label: 'Fixed menu', icon: UtensilsCrossed },
    {
      to: '/confirmations',
      label: 'Confirmations',
      icon: BellRing,
      badge: pendingConfirmationsCount > 0 ? pendingConfirmationsCount : null,
    },
    { to: '/history', label: 'Order history', icon: History },
  ];

  function renderLink(item) {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-savor-sm px-3 py-2.5 text-sm font-medium transition-colors ${
            isActive
              ? 'bg-savor-activeBg font-semibold text-savor-activeFg'
              : 'text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
          }`
        }
      >
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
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
    <aside className="sticky top-0 hidden h-screen min-h-screen flex-col border-r border-savor-border bg-savor-surface px-5 pb-5 pt-7 min-[761px]:flex">
      {/* Brand */}
      <Link
        to="/"
        aria-label="Swiggy Schedule home"
        className="flex items-center gap-2.5 px-1.5 pb-8 text-xl font-bold tracking-tight text-savor-fg"
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-savor-sm bg-savor-primary text-savor-inverse">
          <Utensils className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span>
          swiggy<span className="text-sm font-medium text-savor-muted"> schedule</span>
        </span>
      </Link>

      {/* Workspace Navigation */}
      <div className="px-3 pb-2.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Workspace
      </div>
      <nav aria-label="Main navigation" className="grid gap-1">
        {primaryLinks.map(renderLink)}
      </nav>

      <div className="mt-6 px-3 pb-2.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
        Meal Controls
      </div>
      <nav aria-label="Meal controls navigation" className="grid gap-1">
        {secondaryLinks.map(renderLink)}
      </nav>

      {/* Bottom Help Card & Profile */}
      <div className="mt-auto pt-4">
        <div className="mb-4 rounded-savor border border-savor-border bg-savor-subtle px-3.5 py-3.5">
          <div className="mb-2.5 grid h-8 w-8 place-items-center rounded-savor-sm bg-savor-activeBg text-savor-primary">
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
