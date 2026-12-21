import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BellRing,
  CalendarPlus,
  History,
  Home,
} from 'lucide-react';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { DEMO_DELIVERY_LOCATIONS } from '../../utils/constants.js';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import AppFooter from './AppFooter.jsx';
import DashboardRightRail from '../DashboardRightRail.jsx';
import BiteableIcon from '../ui/BiteableIcon.jsx';
import Button from '../ui/Button.jsx';
import Modal, { ModalCloseButton } from '../ui/Modal.jsx';

const MOBILE_NAV_ITEMS = [
  { tabKey: 'overview', to: '/', label: 'Home', icon: Home, end: true },
  { tabKey: 'schedule', to: '/create-schedule', label: 'Schedule', icon: CalendarPlus },
  { tabKey: 'fixed', to: '/fixed-food', label: 'Menu', veggie: 'pepper' },
  { tabKey: 'food', to: '/ai-config', label: 'Prefs', veggie: 'carrot' },
  { tabKey: 'confirmations', to: '/confirmations', label: 'Confirm', icon: BellRing },
  { tabKey: 'history', to: '/history', label: 'History', icon: History },
];

const DELIVERY_STORAGE_KEY = 'swiggy_demo_delivery_address';

/**
 * Halved progressive step-by-step regrow schedule (~1.6s–2.5s total).
 * Clicking again cancels pending timers immediately and advances the bite cleanly.
 */
function getRegrowSteps(fromStage) {
  if (fromStage === 1) {
    return [{ delay: 1650, stage: 0 }];
  }
  if (fromStage === 2) {
    return [
      { delay: 1050, stage: 1 },
      { delay: 750, stage: 0 },
    ];
  }
  if (fromStage === 3) {
    return [
      { delay: 750, stage: 2 },
      { delay: 680, stage: 1 },
      { delay: 680, stage: 0 },
    ];
  }
  return [
    { delay: 280, stage: 3 },
    { delay: 580, stage: 2 },
    { delay: 580, stage: 1 },
    { delay: 580, stage: 0 },
  ];
}

export default function AppShell({ children, rightRail = null }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { schedules, confirmations, showToast } = useMealPlanner();
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [tabBiteStates, setTabBiteStates] = useState({});
  const stageRef = useRef({});
  const timersRef = useRef({});
  const scrollRetryTimerRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const navScrollTimerRef = useRef(null);
  const burstSeqRef = useRef(1);
  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    try {
      return localStorage.getItem(DELIVERY_STORAGE_KEY) || DEMO_DELIVERY_LOCATIONS[0];
    } catch {
      return DEMO_DELIVERY_LOCATIONS[0];
    }
  });

  useEffect(() => {
    const timersMap = timersRef.current;
    return () => {
      Object.values(timersMap).forEach((list) => {
        if (Array.isArray(list)) list.forEach((id) => window.clearTimeout(id));
      });
      if (scrollRetryTimerRef.current) window.clearTimeout(scrollRetryTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (navScrollTimerRef.current) window.clearTimeout(navScrollTimerRef.current);
    };
  }, []);

  const clearTabTimers = useCallback((tabKey) => {
    if (timersRef.current[tabKey]) {
      timersRef.current[tabKey].forEach((id) => window.clearTimeout(id));
      timersRef.current[tabKey] = [];
    }
  }, []);

  const handleTabBite = useCallback(
    (tabKey) => {
      const currentStage = stageRef.current[tabKey] || 0;
      if (currentStage >= 4) return;

      clearTabTimers(tabKey);

      const nextStage = currentStage + 1;
      stageRef.current[tabKey] = nextStage;
      const nextBurstKey = burstSeqRef.current++;

      setTabBiteStates((prev) => ({
        ...prev,
        [tabKey]: {
          stage: nextStage,
          regrowing: false,
          burstKey: nextBurstKey,
        },
      }));

      // Schedule step-by-step auto-regrow back to 100% (4–6 seconds total)
      const steps = getRegrowSteps(nextStage);
      let elapsed = 0;
      const created = [];
      for (const step of steps) {
        elapsed += step.delay;
        const tId = window.setTimeout(() => {
          stageRef.current[tabKey] = step.stage;
          setTabBiteStates((s) => ({
            ...s,
            [tabKey]: {
              ...(s[tabKey] || { burstKey: 0 }),
              stage: step.stage,
              regrowing: true,
            },
          }));
        }, elapsed);
        created.push(tId);
      }

      const settleId = window.setTimeout(() => {
        setTabBiteStates((s) => ({
          ...s,
          [tabKey]: {
            ...(s[tabKey] || { burstKey: 0 }),
            regrowing: false,
          },
        }));
      }, elapsed + 480);
      created.push(settleId);

      timersRef.current[tabKey] = created;
    },
    [clearTabTimers]
  );

  const scrollAndHighlightCalendar = useCallback(() => {
    if (scrollRetryTimerRef.current) {
      window.clearTimeout(scrollRetryTimerRef.current);
      scrollRetryTimerRef.current = null;
    }
    if (pulseTimerRef.current) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }

    let attempts = 0;
    const tryScroll = () => {
      const el = document.getElementById('meal-calendar');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.focus({ preventScroll: true });
        el.classList.remove('savor-calendar-pulse');
        // Force reflow so repeat clicks re-trigger pulse cleanly
        void el.offsetWidth;
        el.classList.add('savor-calendar-pulse');
        pulseTimerRef.current = window.setTimeout(() => {
          el.classList.remove('savor-calendar-pulse');
          pulseTimerRef.current = null;
        }, 1150);
        return;
      }
      if (attempts < 12) {
        attempts += 1;
        scrollRetryTimerRef.current = window.setTimeout(tryScroll, 80);
      }
    };
    tryScroll();
  }, []);

  const handleJumpToCalendar = useCallback(() => {
    if (navScrollTimerRef.current) {
      window.clearTimeout(navScrollTimerRef.current);
      navScrollTimerRef.current = null;
    }
    if (location.pathname === '/') {
      scrollAndHighlightCalendar();
    } else {
      navigate('/#meal-calendar');
      navScrollTimerRef.current = window.setTimeout(() => {
        navScrollTimerRef.current = null;
        scrollAndHighlightCalendar();
      }, 120);
    }
  }, [location.pathname, navigate, scrollAndHighlightCalendar]);

  // Honor /#meal-calendar hash when arriving from another route
  useEffect(() => {
    if (location.pathname === '/' && location.hash === '#meal-calendar') {
      scrollAndHighlightCalendar();
    }
  }, [location.pathname, location.hash, scrollAndHighlightCalendar]);

  const hideRightRail = location.pathname.startsWith('/create-schedule');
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
    <div className="relative min-h-screen overflow-x-clip bg-savor-bg text-savor-fg">
      {/* Subtle Dotted-Blur Ambient Atmosphere */}
      <div className="savor-ambient-layer" aria-hidden="true">
        <div className="savor-dot-matrix" />
        <div className="savor-ambient-orb savor-ambient-orb--primary" />
        <div className="savor-ambient-orb savor-ambient-orb--secondary" />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-savor-sm focus:bg-savor-primary focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-savor-inverse focus:shadow-savor-popover"
      >
        Skip to main content
      </a>

      <div
        className={`relative z-[1] mx-auto min-h-screen max-w-[1680px] ${
          hideRightRail
            ? 'min-[761px]:grid min-[761px]:grid-cols-[215px_1fr] min-[1191px]:grid-cols-[240px_1fr]'
            : 'min-[761px]:grid min-[761px]:grid-cols-[215px_1fr] min-[1191px]:grid-cols-[240px_minmax(560px,1fr)_300px]'
        }`}
      >
        <Sidebar
          activeSchedulesCount={activeSchedulesCount}
          pendingConfirmationsCount={pendingConfirmationsCount}
          tabBiteStates={tabBiteStates}
          onTabBite={handleTabBite}
          onHelpClick={() => setHowItWorksOpen(true)}
        />

        <div className="flex min-h-screen min-w-0 flex-col">
          <TopBar
            pendingConfirmationsCount={pendingConfirmationsCount}
            deliveryAddress={deliveryAddress}
            onSelectAddress={handleSelectAddress}
            onJumpToCalendar={handleJumpToCalendar}
            logoBiteState={tabBiteStates.logo}
            onLogoBite={() => handleTabBite('logo')}
          />

          <div id="main-content" tabIndex={-1} className="flex-1 outline-none">
            <div key={location.pathname} className="savor-route-enter">
              {children}
            </div>
          </div>

          {/* Scroll-to-see footer at very bottom of content flow */}
          <AppFooter onJumpToCalendar={handleJumpToCalendar} />
        </div>

        {/* 300px Right Rail (Desktop >1190px; hidden on Schedule Builder) */}
        {!hideRightRail && (
          <aside
            aria-label="Weekly overview rail"
            className="hidden border-l border-savor-border bg-savor-surface/90 px-5 py-7 backdrop-blur-sm min-[1191px]:block"
          >
            {rightRail || <DashboardRightRail />}
          </aside>
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 overflow-x-clip border-t border-savor-border bg-savor-surface/95 backdrop-blur-md min-[761px]:hidden"
      >
        <div className="grid grid-cols-6">
          {MOBILE_NAV_ITEMS.map((item) => {
            const bState = tabBiteStates[item.tabKey];
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => handleTabBite(item.tabKey)}
                className={({ isActive }) =>
                  `relative flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold transition-colors active:scale-[0.96] ${
                    isActive ? 'text-savor-activeFg' : 'text-savor-muted hover:text-savor-fg'
                  }`
                }
              >
                <div className="relative flex h-5 w-5 items-center justify-center">
                  <BiteableIcon
                    tabKey={item.tabKey}
                    icon={item.icon || null}
                    veggie={item.veggie || null}
                    stage={bState?.stage || 0}
                    regrowing={Boolean(bState?.regrowing)}
                    burstKey={bState?.burstKey || 0}
                  />
                  {item.to === '/confirmations' && pendingConfirmationsCount > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-savor-primary px-1 text-xs font-bold leading-none tabular-nums text-savor-inverse">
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
            <div className="text-xs font-semibold uppercase tracking-wider text-savor-activeFg">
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
            Upcoming meals show up in Confirmations with today&apos;s live price and a quick
            confirm-by time.
          </li>
          <li className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3.5">
            <strong className="block font-semibold text-savor-fg">
              3. Confirm or skip — never auto-purchased
            </strong>
            No meal is ever ordered without your okay. You can swap or skip any day in one tap.
          </li>
        </ol>

        <div className="mt-5 flex justify-end">
          <Button onClick={() => setHowItWorksOpen(false)}>Got it</Button>
        </div>
      </Modal>
    </div>
  );
}
