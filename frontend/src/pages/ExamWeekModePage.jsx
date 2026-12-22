import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarPlus,
  Clock,
  Moon,
  Star,
  Store,
  Zap,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import MacroChips from '../components/ui/MacroChips.jsx';

const EXAM_MODE_STORAGE_KEY = 'swiggy_exam_week_mode';

const STUDY_ROUTINES = [
  {
    id: 'early-revision',
    title: 'Before 9 AM Revision',
    time: '08:15',
    timeLabel: '8:15 AM',
    mealType: 'lunch',
    note: 'Light breakfast before morning paper',
    icon: BookOpen,
  },
  {
    id: 'evening-chai',
    title: '4:30 PM Study Break',
    time: '16:30',
    timeLabel: '4:30 PM',
    mealType: 'lunch',
    note: 'Quick chai and toasted bite',
    icon: Zap,
  },
  {
    id: 'late-night',
    title: '11:30 PM Late-Night Fuel',
    time: '23:30',
    timeLabel: '11:30 PM',
    mealType: 'dinner',
    note: 'Warm bowl for late revision',
    icon: Moon,
  },
  {
    id: 'all-nighter',
    title: '1:00 AM All-Nighter',
    time: '01:00',
    timeLabel: '1:00 AM',
    mealType: 'dinner',
    note: 'Quick noodles from late-night kitchens',
    icon: Moon,
  },
];

export default function ExamWeekModePage() {
  const navigate = useNavigate();
  const { catalogueItems, showToast } = useMealPlanner();

  const [examModeOn, setExamModeOn] = useState(() => {
    try {
      return localStorage.getItem(EXAM_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [orderMode, setOrderMode] = useState('schedule'); // 'schedule' | 'order_now'

  function toggleExamMode() {
    const next = !examModeOn;
    setExamModeOn(next);
    try {
      localStorage.setItem(EXAM_MODE_STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
    showToast(
      next
        ? 'Exam-Week Mode on. Late-night kitchens highlighted.'
        : 'Exam-Week Mode turned off.',
      'info'
    );
  }

  const lateNightDishes = useMemo(() => {
    return (catalogueItems || [])
      .filter((item) => {
        if (!item.available) return false;
        const isLateTagged = Array.isArray(item.meal_tags) && item.meal_tags.includes('late_night');
        const isLateKitchen = Boolean(item.open_late);
        const isAffordable = Number(item.totalPayable || item.price || 0) <= 145;
        return (isLateTagged || (isLateKitchen && isAffordable));
      })
      .sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  }, [catalogueItems]);

  const openLateKitchens = useMemo(() => {
    const seen = new Map();
    for (const item of catalogueItems || []) {
      if (!item.open_late) continue;
      if (!seen.has(item.restaurant_id)) {
        seen.set(item.restaurant_id, {
          id: item.restaurant_id,
          name: item.restaurantName,
          rating: item.restaurantRating,
          eta: item.etaMinutes,
          hours: item.late_night_hours || 'Open till 2:00 AM',
        });
      }
    }
    return Array.from(seen.values());
  }, [catalogueItems]);

  return (
    <main className="mx-auto w-full max-w-5xl min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      {/* Header + Exam-Week Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Exam &amp; Late-Night</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Affordable study snacks, meals around your timetable, and kitchens open late.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Order timing"
            className="inline-flex rounded-full border border-savor-border bg-savor-subtle p-1"
          >
            {[
              { id: 'schedule', label: 'Schedule' },
              { id: 'order_now', label: 'Order now' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={orderMode === m.id}
                onClick={() => setOrderMode(m.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  orderMode === m.id
                    ? 'bg-savor-surface text-savor-primary shadow-sm'
                    : 'text-savor-secondary hover:text-savor-fg'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={examModeOn}
            onClick={toggleExamMode}
            className={`inline-flex min-h-[42px] items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
              examModeOn
                ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
            }`}
          >
            <Moon className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />
            <span>Exam-Week Mode: {examModeOn ? 'On' : 'Off'}</span>
          </button>
        </div>
      </div>

      {/* Study Routine Quick-Schedule Slots (hidden in Order now mode) */}
      {orderMode === 'schedule' ? (
      <section aria-label="Study routine slots" className="space-y-3">
        <h2 className="text-base font-bold text-savor-fg">Schedule around your study routine</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STUDY_ROUTINES.map((slot) => {
            const Icon = slot.icon;
            return (
              <Card key={slot.id} interactive className="flex flex-col justify-between gap-3 p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-savor-softBg text-savor-softFg">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-savor-subtle px-2.5 py-0.5 text-xs font-bold tabular-nums text-savor-fg">
                      {slot.timeLabel}
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-savor-fg">{slot.title}</div>
                    <div className="mt-0.5 text-xs text-savor-secondary">{slot.note}</div>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full justify-center"
                  onClick={() => navigate(`/create-schedule?preset=late-night`)}
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Schedule slot
                </Button>
              </Card>
            );
          })}
        </div>
      </section>
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-savor-softBorder bg-savor-softBg/45 px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-2 font-bold text-savor-fg">
            <Zap className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            Immediate late-night delivery · ETA 20 to 30 min to Hostel Block B
          </span>
          <span className="text-savor-secondary">Pick any dish below to order right away</span>
        </Card>
      )}

      {/* Open Late Partner Kitchens */}
      {openLateKitchens.length > 0 && (
        <section aria-label="Kitchens open late" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-savor-fg">Open late on campus</h2>
            <span className="rounded-full bg-savor-successBg px-2.5 py-0.5 text-xs font-semibold text-savor-successFg">
              {openLateKitchens.length} kitchens open
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {openLateKitchens.map((k) => (
              <Card key={k.id} className="flex items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-softBg text-savor-primary">
                    <Store className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-savor-fg">{k.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-savor-secondary tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 text-savor-primary" aria-hidden="true" />
                        {k.rating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {k.eta} mins
                      </span>
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-savor-softBorder bg-savor-softBg px-2.5 py-1 text-xs font-bold text-savor-softFg">
                  {k.hours}
                </span>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Affordable Late-Night Snacks & Meals */}
      <section aria-label="Late-night snacks and meals" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-savor-fg">Affordable late-night picks</h2>
          <span className="text-xs text-savor-secondary tabular-nums">
            {lateNightDishes.length} options under ₹145
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lateNightDishes.map((dish) => (
            <Card key={dish.id} interactive className="flex flex-col overflow-hidden">
              <DishPhoto dish={dish} className="aspect-[16/10] w-full rounded-none">
                {dish.late_night_hours && (
                  <div className="absolute left-3 top-3">
                    <span className="inline-flex items-center gap-1 rounded-full border border-savor-border bg-savor-surface px-2.5 py-1 text-xs font-bold text-savor-primary shadow-sm">
                      <Moon className="h-3 w-3" aria-hidden="true" />
                      {dish.late_night_hours}
                    </span>
                  </div>
                )}
              </DishPhoto>
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-center gap-1.5">
                    <FoodTypeBadge dish={dish} />
                    <h3 className="truncate text-sm font-bold text-savor-fg">{dish.name}</h3>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-savor-secondary">
                    {dish.restaurantName}
                  </p>
                  <MacroChips dish={dish} compact className="mt-2" />
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-savor-border pt-3">
                  <span className="text-base font-bold tabular-nums text-savor-fg">
                    ₹{dish.totalPayable}
                  </span>
                  <Button
                    size="sm"
                    onClick={() => {
                      if (orderMode === 'order_now') {
                        showToast(`Added ${dish.name} (₹${dish.totalPayable}) for immediate delivery.`, 'success');
                      } else {
                        navigate(`/create-schedule?dish=${encodeURIComponent(dish.id)}`);
                      }
                    }}
                  >
                    {orderMode === 'order_now' ? 'Order now' : 'Schedule'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
