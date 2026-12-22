import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { DEMO_DELIVERY_LOCATIONS } from '../../utils/constants.js';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import AppFooter from './AppFooter.jsx';
import MobileBottomNav from './MobileBottomNav.jsx';
import MobileSubNav from './MobileSubNav.jsx';
import DashboardRightRail from '../DashboardRightRail.jsx';
import Button from '../ui/Button.jsx';
import Modal, { ModalCloseButton } from '../ui/Modal.jsx';

const DELIVERY_STORAGE_KEY = 'swiggy_demo_delivery_address';

/**
 * Halved progressive step-by-step regrow schedule (~1.6s to 2.5s total).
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

      // Schedule step-by-step auto-regrow back to 100% (4 to 6 seconds total)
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

  const handleJumpToCalendar = useCallback(() => {
    navigate('/calendar');
  }, [navigate]);

  // Keep right rail hidden on focused single-canvas pages
  const hideRightRail =
    location.pathname === '/' ||
    location.pathname.startsWith('/calendar') ||
    location.pathname.startsWith('/schedules') ||
    location.pathname.startsWith('/create-schedule') ||
    location.pathname.startsWith('/history') ||
    location.pathname.startsWith('/under-the-hood');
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

      <div className="relative z-[1] mx-auto min-h-screen max-w-[1680px] md:grid md:grid-cols-[215px_1fr] min-[1191px]:grid-cols-[240px_1fr]">
        <Sidebar
          activeSchedulesCount={activeSchedulesCount}
          pendingConfirmationsCount={pendingConfirmationsCount}
          tabBiteStates={tabBiteStates}
          onTabBite={handleTabBite}
          onHelpClick={() => setHowItWorksOpen(true)}
        />

        <div className="flex min-h-screen min-w-0 flex-col pb-24 md:pb-0">
          <TopBar
            pendingConfirmationsCount={pendingConfirmationsCount}
            deliveryAddress={deliveryAddress}
            onSelectAddress={handleSelectAddress}
            onJumpToCalendar={handleJumpToCalendar}
            logoBiteState={tabBiteStates.logo}
            onLogoBite={() => handleTabBite('logo')}
          />

          <MobileSubNav />

          <div
            className={`flex-1 ${
              hideRightRail
                ? ''
                : 'min-[1191px]:grid min-[1191px]:grid-cols-[minmax(560px,1fr)_300px]'
            }`}
          >
            <div id="main-content" tabIndex={-1} className="min-w-0 outline-none">
              <div key={location.pathname} className="savor-route-enter">
                {children}
              </div>
            </div>

            {/* 300px Right Rail (Desktop >1190px; hidden on Schedule Builder & Under the Hood) */}
            {!hideRightRail && (
              <aside
                aria-label="Weekly overview rail"
                className="hidden border-l border-savor-border bg-savor-surface/90 px-5 py-7 backdrop-blur-sm min-[1191px]:block"
              >
                {rightRail || <DashboardRightRail />}
              </aside>
            )}
          </div>

          {/* Full-width scroll-to-see footer spanning past both main and right rail */}
          <AppFooter onJumpToCalendar={handleJumpToCalendar} />
        </div>
      </div>

      {/* Fixed 4-Tab Mobile Bottom Navigation (< 768px) */}
      <MobileBottomNav
        pendingConfirmationsCount={pendingConfirmationsCount}
        tabBiteStates={tabBiteStates}
        onTabBite={handleTabBite}
      />

      {/* How It Works Modal */}
      <Modal
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        titleId="how-it-works-title"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-savor-activeFg">
              Swiggy Schedule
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
              3. Confirm or skip, never auto-purchased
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
