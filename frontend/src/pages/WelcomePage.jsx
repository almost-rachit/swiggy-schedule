import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Clock3,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { markWelcomeSeen } from '../utils/welcome.js';
import BiteableIcon from '../components/ui/BiteableIcon.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { MealSlotBadge } from '../components/ui/Badge.jsx';
import ConfirmCelebration from '../components/ConfirmCelebration.jsx';

const PREVIEW_DISHES = [
  {
    id: '20000000-0000-4000-8000-000000000003',
    name: 'Masala Dosa & Idli Combo',
    restaurant: 'Dakshin Express',
    price: 120,
    mealType: 'lunch',
    when: 'Today · 1:00 PM',
    dietary_type: 'veg',
    tag: 'South Indian',
    src: '/dishes/masala-dosa-idli-combo.jpg',
  },
  {
    id: '20000000-0000-4000-8000-000000000001',
    name: 'Paneer Rice Bowl',
    restaurant: 'Hostel Bowl Co.',
    price: 120,
    mealType: 'lunch',
    when: 'Tomorrow · 1:00 PM',
    dietary_type: 'veg',
    tag: 'Campus Batch · ₹0 delivery',
    src: '/dishes/paneer-rice-bowl.jpg',
  },
  {
    id: '20000000-0000-4000-8000-000000000008',
    name: 'Chettinad Veg Biryani',
    restaurant: 'Dakshin Express',
    price: 145,
    mealType: 'dinner',
    when: 'Tomorrow · 9:15 PM',
    dietary_type: 'veg',
    tag: 'Student Rewards',
    src: '/dishes/chettinad-veg-biryani.jpg',
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name: 'Rajma Chawal Bowl',
    restaurant: 'Hostel Bowl Co.',
    price: 100,
    mealType: 'lunch',
    when: 'Wed · 1:00 PM',
    dietary_type: 'veg',
    tag: 'Campus Batch · ₹0 delivery',
    src: '/dishes/rajma-chawal-bowl.jpg',
  },
];

const STEPS = [
  {
    num: '01',
    icon: CalendarDays,
    title: 'Set your campus routine',
    desc: 'Pick class-break lunches, hostel mess-skip days, or late-night study fuel with ₹0 Campus Batch delivery.',
  },
  {
    num: '02',
    icon: Bell,
    title: 'Confirm in 1 tap before cutoff',
    desc: 'We nudge you before ordering time so kitchens prep smoothly. Nothing orders without your yes.',
  },
  {
    num: '03',
    icon: Sparkles,
    title: 'Save with Student Rewards',
    desc: 'Swipe to confirm or swap via Swiggy Food MCP, waive delivery fees in campus slots, and pause during breaks.',
  },
];

export default function WelcomePage({ onComplete = null }) {
  const navigate = useNavigate();
  const [dishIdx, setDishIdx] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [logoBite, setLogoBite] = useState({ stage: 0, regrowing: false, burstKey: 0 });
  const logoTimersRef = useRef([]);
  const logoStageRef = useRef(0);
  const burstSeqRef = useRef(1);

  useEffect(() => {
    const timers = logoTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleLogoBite = useCallback(() => {
    const cur = logoStageRef.current;
    if (cur >= 4) return;
    logoTimersRef.current.forEach((id) => window.clearTimeout(id));
    logoTimersRef.current = [];

    const next = cur + 1;
    logoStageRef.current = next;
    setLogoBite({ stage: next, regrowing: false, burstKey: burstSeqRef.current++ });

    const steps =
      next === 1
        ? [{ delay: 1650, stage: 0 }]
        : next === 2
        ? [
            { delay: 1050, stage: 1 },
            { delay: 750, stage: 0 },
          ]
        : next === 3
        ? [
            { delay: 750, stage: 2 },
            { delay: 680, stage: 1 },
            { delay: 680, stage: 0 },
          ]
        : [
            { delay: 280, stage: 3 },
            { delay: 580, stage: 2 },
            { delay: 580, stage: 1 },
            { delay: 580, stage: 0 },
          ];

    let elapsed = 0;
    for (const s of steps) {
      elapsed += s.delay;
      logoTimersRef.current.push(
        window.setTimeout(() => {
          logoStageRef.current = s.stage;
          setLogoBite((prev) => ({ ...prev, stage: s.stage, regrowing: true }));
        }, elapsed)
      );
    }
    logoTimersRef.current.push(
      window.setTimeout(() => {
        setLogoBite((prev) => ({ ...prev, regrowing: false }));
      }, elapsed + 480)
    );
  }, []);

  function enterApp() {
    markWelcomeSeen();
    if (onComplete) {
      onComplete();
    }
    navigate('/', { replace: true });
  }

  function scrollToHowItWorks() {
    const el = document.getElementById('welcome-how-it-works');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handlePreviewSwap() {
    setConfirmed(false);
    setDishIdx((prev) => (prev + 1) % PREVIEW_DISHES.length);
  }

  function handlePreviewConfirm() {
    setConfirmed(true);
    setCelebrationKey((k) => k + 1);
  }

  const activeDish = PREVIEW_DISHES[dishIdx];
  const nextDish = PREVIEW_DISHES[(dishIdx + 1) % PREVIEW_DISHES.length];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-savor-bg text-savor-fg">
      {/* Subtle Dotted-Blur Ambient Atmosphere */}
      <div className="savor-ambient-layer" aria-hidden="true">
        <div className="savor-dot-matrix" />
        <div className="savor-ambient-orb savor-ambient-orb--primary" />
        <div className="savor-ambient-orb savor-ambient-orb--secondary" />
      </div>

      {/* Minimal Top Header */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <button
          type="button"
          onClick={handleLogoBite}
          aria-label="Swiggy Schedule"
          className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-savor-fg"
        >
          <BiteableIcon
            tabKey="welcome-logo"
            isLogo
            stage={logoBite.stage}
            regrowing={logoBite.regrowing}
            burstKey={logoBite.burstKey}
          />
          <span>
            swiggy<span className="text-sm font-medium text-savor-muted"> schedule</span>
          </span>
        </button>

        <button
          type="button"
          onClick={enterApp}
          className="inline-flex items-center gap-1.5 rounded-full border border-savor-border bg-savor-surface/90 px-4 py-2 text-xs font-semibold text-savor-secondary backdrop-blur-sm transition-colors hover:border-savor-softBorder hover:bg-savor-softBg hover:text-savor-softFg"
        >
          <span>Skip to Home</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-16 px-5 pb-16 pt-6 sm:px-8 sm:pt-12 lg:space-y-20">
        {/* Split Editorial Hero */}
        <section className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-14">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-savor-softBorder bg-savor-softBg px-3.5 py-1.5 text-xs font-semibold text-savor-softFg">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Built for college &amp; hostel life</span>
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-savor-fg sm:text-5xl lg:text-[54px]">
              Never forget{' '}
              <span className="text-savor-primary">lunch</span> again.
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-savor-secondary sm:text-lg">
              Schedule mess-skip lunches and late-night study meals with ₹0 Campus Batch delivery via Swiggy Student Rewards. Only ordered when you tap confirm.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={enterApp} className="px-6 shadow-savor-card">
                <span>Start planning meals</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={scrollToHowItWorks}
                className="px-5"
              >
                See how it works
              </Button>
            </div>
          </div>

          {/* Interactive Mini Preview Card (Bisect-inspired hands-on demo) */}
          <div
            aria-label="Interactive meal preview"
            className="relative mx-auto w-full max-w-[430px] pb-5"
          >
            {/* Subtle peeking second card */}
            <Card
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 bottom-0 top-5 rounded-3xl bg-savor-subtle opacity-80"
            >
              <div className="sr-only">{nextDish.name}</div>
            </Card>

            <Card className="group relative overflow-hidden rounded-3xl shadow-savor-popover">
              <ConfirmCelebration
                triggerKey={celebrationKey}
                label="Locked in!"
              />

              <DishPhoto
                dish={activeDish}
                src={activeDish.src}
                alt={activeDish.name}
                className="aspect-[16/10] w-full rounded-none"
              >
                <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                  <MealSlotBadge mealType={activeDish.mealType} className="shadow-sm" />
                </div>
                <span className="absolute right-3.5 top-3.5 rounded-full border border-savor-border bg-savor-surface px-2.5 py-1 text-xs font-semibold text-savor-fg shadow-sm">
                  Live preview
                </span>
              </DishPhoto>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FoodTypeBadge dish={activeDish} size="md" />
                      <h2 className="truncate text-lg font-bold text-savor-fg">
                        {activeDish.name}
                      </h2>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-savor-secondary tabular-nums">
                      <span className="font-semibold text-savor-fg">
                        {activeDish.restaurant}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        {activeDish.when}
                      </span>
                    </p>
                  </div>

                  <span className="shrink-0 text-lg font-bold tabular-nums text-savor-fg">
                    ₹{activeDish.price}
                  </span>
                </div>

                {confirmed ? (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-savor-successBorder bg-savor-successBg px-4 py-3 text-xs font-semibold text-savor-successFg">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Nice! That&apos;s how fast daily confirmation feels.
                    </span>
                    <button
                      type="button"
                      onClick={handlePreviewSwap}
                      className="shrink-0 underline hover:opacity-80"
                    >
                      Try another
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Button onClick={handlePreviewConfirm}>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Confirm
                    </Button>
                    <Button variant="secondary" onClick={handlePreviewSwap}>
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Swap
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </section>

        {/* Clean 3-Step How It Works Strip */}
        <section
          id="welcome-how-it-works"
          className="scroll-mt-12 space-y-6 border-t border-savor-border pt-12"
        >
          <div className="max-w-xl">
            <p className="savor-eyebrow">How it works</p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-savor-fg sm:text-3xl">
              Three quick steps to effortless meals
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <Card key={step.num} className="flex flex-col gap-3 p-6">
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-savor-softBg text-savor-softFg">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold tabular-nums text-savor-muted">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-savor-fg">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-savor-secondary">
                    {step.desc}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Appetizing Dish Showcase Strip */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="savor-eyebrow">On the menu</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-savor-fg">
                Real favorites, ready to repeat
              </h2>
            </div>
            <button
              type="button"
              onClick={enterApp}
              className="inline-flex items-center gap-1 text-sm font-semibold text-savor-primary hover:underline"
            >
              Browse full menu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PREVIEW_DISHES.map((dish) => (
              <Card
                key={dish.id}
                interactive
                className="group overflow-hidden"
              >
                <DishPhoto
                  dish={dish}
                  src={dish.src}
                  alt={dish.name}
                  className="aspect-[4/3] w-full rounded-none"
                />
                <div className="space-y-1.5 p-4">
                  <div className="flex items-center gap-1.5">
                    <FoodTypeBadge dish={dish} />
                    <h3 className="truncate text-sm font-bold text-savor-fg">
                      {dish.name}
                    </h3>
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="truncate text-savor-secondary">
                      {dish.restaurant}
                    </span>
                    <span className="shrink-0 font-bold text-savor-fg">
                      ₹{dish.price}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Campus Research Proof Strip (n = 15 students) */}
        <section aria-label="Campus research insights" className="space-y-4">
          <div className="rounded-2xl border border-savor-border bg-savor-subtle px-5 py-3.5 text-center text-xs font-medium text-savor-secondary tabular-nums">
            Campus poll (n=15): 73% tired of daily food decisions &amp; delivery fees · 100% open to ₹0 batch pre-scheduling · 87% want confirm-before-order
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4 text-xs">
              <p className="italic text-savor-fg">
                &ldquo;Food must be delivered within the given time.&rdquo;
              </p>
              <p className="mt-1.5 text-[11px] font-semibold text-savor-muted">
                Campus respondent · Hostel Block B
              </p>
            </Card>
            <Card className="p-4 text-xs">
              <p className="italic text-savor-fg">
                &ldquo;Affordable campus delivery is a must so we don&apos;t have to leave campus every time we&apos;re hungry.&rdquo;
              </p>
              <p className="mt-1.5 text-[11px] font-semibold text-savor-muted">
                Campus respondent · Undergraduate Student
              </p>
            </Card>
          </div>
        </section>

        {/* Closing CTA Banner */}
        <Card className="flex flex-col items-start justify-between gap-6 rounded-3xl border-savor-softBorder bg-savor-softBg p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-savor-fg">
              Ready to sort your meals?
            </h2>
            <p className="text-sm text-savor-secondary">
              Jump straight into your meal lineup. Nothing is ever ordered without your okay.
            </p>
          </div>
          <Button size="lg" onClick={enterApp} className="shrink-0 px-6">
            <span>Go to Home</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Card>
      </main>

      <footer className="relative z-10 border-t border-savor-border bg-savor-surface/70 px-5 py-6 text-center text-xs text-savor-muted backdrop-blur-sm">
        © 2026 Swiggy Schedule · Swiggy Food prototype
      </footer>
    </div>
  );
}
