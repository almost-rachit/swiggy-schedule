import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BellRing,
  CalendarPlus,
  History,
  Home,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { DEMO_DELIVERY_LOCATIONS } from '../../utils/constants.js';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import DashboardRightRail from '../DashboardRightRail.jsx';
import Button from '../ui/Button.jsx';
import Modal, { ModalCloseButton } from '../ui/Modal.jsx';

const MOBILE_NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/create-schedule', label: 'Schedule', icon: CalendarPlus },
  { to: '/fixed-food', label: 'Menu', icon: UtensilsCrossed },
  { to: '/ai-config', label: 'Prefs', icon: Sparkles },
  { to: '/confirmations', label: 'Confirm', icon: BellRing },
  { to: '/history', label: 'History', icon: History },
];

const DELIVERY_STORAGE_KEY = 'swiggy_demo_delivery_address';

export default function AppShell({ children, rightRail = null }) {
  const { schedules, confirmations, showToast } = useMealPlanner();
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    try {
      return localStorage.getItem(DELIVERY_STORAGE_KEY) || DEMO_DELIVERY_LOCATIONS[0];
    } catch {
      return DEMO_DELIVERY_LOCATIONS[0];
    }
  });

  const activeSchedulesCount = schedules.filter((s) => s.active).length;
  const pendingConfirmationsCount = confirmations.filter(
    (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
  ).length;

  function handleSelectAddress(nextAddress) {
    setDeliveryAddress(nextAddress);
    try {
      localStorage.setItem(DELIVERY_STORAGE_KEY, nextAddress);
    } catch {
      // Non-fatal if storage is unavailable
    }
    if (showToast) {
      showToast(`Demo delivery location updated to ${nextAddress}`, 'info');
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-savor-bg text-savor-fg">
      <div className="mx-auto min-h-screen max-w-[1680px] min-[761px]:grid min-[761px]:grid-cols-[215px_1fr] min-[1191px]:grid-cols-[240px_minmax(560px,1fr)_300px]">
        <Sidebar
          activeSchedulesCount={activeSchedulesCount}
          pendingConfirmationsCount={pendingConfirmationsCount}
          onHelpClick={() => setHowItWorksOpen(true)}
        />

        <div className="min-w-0">
          <TopBar
            pendingConfirmationsCount={pendingConfirmationsCount}
            deliveryAddress={deliveryAddress}
            onSelectAddress={handleSelectAddress}
          />
          <div className="pb-20 min-[761px]:pb-8">{children}</div>
        </div>

        {/* 300px Right Rail (Desktop >1190px) */}
        <aside
          aria-label="Weekly overview rail"
          className="hidden border-l border-savor-border bg-savor-surface px-5 py-7 min-[1191px]:block"
        >
          {rightRail || <DashboardRightRail />}
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-savor-border bg-savor-surface min-[761px]:hidden"
      >
        <div className="grid grid-cols-6">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold transition-colors ${
                    isActive ? 'text-savor-primary' : 'text-savor-muted'
                  }`
                }
              >
                <div className="relative">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.to === '/confirmations' && pendingConfirmationsCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-savor-primary px-1 text-[10px] font-bold tabular-nums text-savor-inverse">
                      {pendingConfirmationsCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* How It Works Modal */}
      <Modal
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        titleId="how-it-works-title"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-savor-primary">
              Swiggy Autopilot
            </div>
            <h2
              id="how-it-works-title"
              className="mt-0.5 text-lg font-bold text-savor-fg"
            >
              How Scheduled Meals Work
            </h2>
          </div>
          <ModalCloseButton onClick={() => setHowItWorksOpen(false)} />
        </div>

        <ol className="mt-4 space-y-3 text-xs leading-relaxed text-savor-secondary">
          <li className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3.5">
            <strong className="block font-semibold text-savor-fg">
              1. Set your recurring meal plan
            </strong>
            Choose lunch or dinner, pick your weekdays, and select either a Fixed Dish or AI
            Food Mode within your daily budget.
          </li>
          <li className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3.5">
            <strong className="block font-semibold text-savor-fg">
              2. Get reminded 30 minutes before delivery
            </strong>
            Upcoming meals appear in Confirmations and notifications with live menu pricing and
            an explicit confirmation deadline in IST.
          </li>
          <li className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3.5">
            <strong className="block font-semibold text-savor-fg">
              3. Confirm or skip — never auto-purchased
            </strong>
            No simulated order is ever placed without your explicit confirmation. You can skip
            any day in one tap.
          </li>
        </ol>

        <div className="mt-5 flex justify-end">
          <Button onClick={() => setHowItWorksOpen(false)}>Got it</Button>
        </div>
      </Modal>
    </div>
  );
}
