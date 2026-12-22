import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  Clock,
  Flame,
  Sparkles,
  Star,
  Store,
  Tag,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE } from '../utils/constants.js';
import { CAMPUS_EVENTS } from '../utils/holidays.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import MacroChips from '../components/ui/MacroChips.jsx';

const CAMPUS_OFFERS = [
  {
    id: 'offer-batch',
    tag: 'Campus Batch',
    title: '₹0 delivery fee',
    subtitle: 'Lunch & dinner hostel gate drops',
    code: 'HOSTELBATCH',
  },
  {
    id: 'offer-late',
    tag: 'Limited time',
    title: '₹20 off late-night combos',
    subtitle: 'Valid 10 PM to 2 AM near Block B',
    code: 'NIGHTFUEL',
  },
  {
    id: 'offer-budget',
    tag: 'Student deal',
    title: 'Bowls starting at ₹95',
    subtitle: 'Everyday pocket-friendly campus picks',
    code: 'CAMPUS95',
  },
];

const OUTLET_META = {
  'Hostel Bowl Co.': {
    campusTag: 'Popular',
    rating: 4.6,
    reviews: 184,
    quote: 'Consistent paneer portions and always reaches Block B on time.',
    highlight: 'Open till 2:00 AM',
  },
  'Madras Tiffin House': {
    campusTag: 'New outlet',
    rating: 4.5,
    reviews: 92,
    quote: 'Best morning dosa combo before a 9 AM lab.',
    highlight: 'Fast morning prep',
  },
  'Wok & Roll Hostel Kitchen': {
    campusTag: 'Popular',
    rating: 4.4,
    reviews: 138,
    quote: 'Go-to noodles spot during late assignment nights.',
    highlight: 'Open till 3:00 AM',
  },
  'Campus Kitchen Express': {
    campusTag: 'Budget friendly',
    rating: 4.3,
    reviews: 116,
    quote: 'Simple homestyle thalis without blowing the weekly budget.',
    highlight: 'Under ₹140 avg',
  },
};

const FILTERS = [
  { id: 'all', label: 'All picks' },
  { id: 'popular', label: 'Popular' },
  { id: 'affordable', label: 'Under ₹120' },
  { id: 'new', label: 'New outlets' },
  { id: 'late', label: 'Open late' },
];

export default function CampusDiscoverPage() {
  const navigate = useNavigate();
  const { catalogueItems } = useMealPlanner();
  const [activeFilter, setActiveFilter] = useState('all');

  const outlets = useMemo(() => {
    const map = new Map();
    for (const item of catalogueItems) {
      const name = item.restaurant_name || 'Campus Kitchen';
      if (!map.has(name)) {
        const meta = OUTLET_META[name] || {
          campusTag: item.open_late ? 'Open late' : 'Campus pick',
          rating: Number(item.restaurant_rating || 4.3),
          reviews: 64,
          quote: 'Trusted by students near Hostel Block B.',
          highlight: item.late_night_hours || 'Quick campus drop',
        };
        map.set(name, {
          name,
          ...meta,
          openLate: Boolean(item.open_late),
          dishCount: 0,
          minPrice: Infinity,
          sampleDish: item,
        });
      }
      const entry = map.get(name);
      entry.dishCount += 1;
      entry.minPrice = Math.min(entry.minPrice, Number(item.price || 0));
    }
    return Array.from(map.values()).sort((a, b) => b.rating - a.rating);
  }, [catalogueItems]);

  const dishes = useMemo(() => {
    const enriched = catalogueItems
      .filter((item) => item.available !== false && item.availability_status !== false)
      .map((item) => {
        const meta = OUTLET_META[item.restaurant_name] || {};
        const totalPayable =
          Number(item.totalPayable ?? item.total_payable) ||
          Number(item.price || 0) + Number(item.delivery_fee ?? 15) + PLATFORM_FEE;
        const ordersThisWeek =
          meta.campusTag === 'Popular' ? 42 + (Number(item.price || 0) % 27) : 18 + (Number(item.price || 0) % 19);
        return {
          ...item,
          totalPayable,
          rating: meta.rating || Number(item.restaurant_rating || 4.3),
          reviews: meta.reviews || 48,
          campusTag: meta.campusTag || 'Campus pick',
          ordersThisWeek,
        };
      });

    const filtered = enriched.filter((dish) => {
      if (activeFilter === 'popular') return dish.campusTag === 'Popular';
      if (activeFilter === 'affordable') return Number(dish.price || 0) <= 120;
      if (activeFilter === 'new') return dish.campusTag === 'New outlet';
      if (activeFilter === 'late') return Boolean(dish.open_late);
      return true;
    });

    return filtered.sort((a, b) => b.ordersThisWeek - a.ordersThisWeek);
  }, [catalogueItems, activeFilter]);

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-savor-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-savor-primary" aria-hidden="true" />
            <span>Live Swiggy Food menu · Powered by Swiggy MCP</span>
          </div>
          <h1 className="savor-page-title">Campus Picks on Swiggy Food</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Popular meals, student-rated kitchens, and limited-time offers near Hostel Block B.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => navigate('/fixed-food')}>
          Swiggy Food Menu
        </Button>
      </div>

      {/* Limited-Time Campus Offers */}
      <section aria-label="Campus offers" className="grid gap-3 sm:grid-cols-3">
        {CAMPUS_OFFERS.map((offer) => (
          <Card
            key={offer.id}
            className="flex flex-col justify-between gap-2 border-savor-softBorder bg-savor-softBg/45 p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <Badge tone="neutral">{offer.tag}</Badge>
              <Tag className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            </div>
            <div>
              <div className="text-base font-bold text-savor-fg">{offer.title}</div>
              <p className="mt-0.5 text-xs text-savor-secondary">{offer.subtitle}</p>
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-savor-primary">
              Code: {offer.code}
            </div>
          </Card>
        ))}
      </section>

      {/* Campus Events & Academic Calendar (#21) */}
      <section aria-label="Campus academic events" className="space-y-3">
        <h2 className="text-base font-bold text-savor-fg">Upcoming campus calendar</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {CAMPUS_EVENTS.map((evt) => (
            <Card key={evt.id} className="flex flex-col justify-between gap-2 p-4">
              <div>
                <div className="text-xs font-semibold text-savor-primary">{evt.dateRange}</div>
                <div className="mt-0.5 text-sm font-bold text-savor-fg">{evt.title}</div>
                <p className="mt-1 text-xs text-savor-secondary">{evt.note}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => navigate(evt.link)}>
                {evt.suggestion}
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* Recommended Campus Restaurants */}
      <section aria-label="Campus restaurants" className="space-y-3">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-savor-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-savor-fg">Top kitchens on campus</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {outlets.map((outlet) => (
            <Card key={outlet.name} className="flex items-start gap-3 p-4">
              <DishPhoto
                dish={outlet.sampleDish}
                className="h-16 w-16 shrink-0 rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-bold text-savor-fg">{outlet.name}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-savor-successBg px-2 py-0.5 text-[11px] font-bold text-savor-successFg tabular-nums">
                    <Star className="h-3 w-3" aria-hidden="true" />
                    {outlet.rating.toFixed(1)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-savor-secondary">
                  <Badge tone={outlet.campusTag === 'New outlet' ? 'warning' : 'neutral'}>
                    {outlet.campusTag}
                  </Badge>
                  <span className="tabular-nums">{outlet.reviews} reviews</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {outlet.highlight}
                  </span>
                </div>
                <p className="mt-1.5 text-xs italic text-savor-secondary">
                  &ldquo;{outlet.quote}&rdquo;
                </p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Popular Campus Meals Grid */}
      <section aria-label="Popular campus meals" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-savor-fg">Popular with students</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const active = activeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveFilter(f.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dishes.map((dish) => (
            <Card key={dish.id} as="article" interactive className="flex flex-col overflow-hidden">
              <DishPhoto dish={dish} className="aspect-[16/10] w-full rounded-none">
                <div className="absolute left-3 top-3 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-savor-border bg-savor-surface px-2.5 py-0.5 text-[11px] font-bold text-savor-primary shadow-sm tabular-nums">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {dish.ordersThisWeek} orders/wk
                  </span>
                </div>
              </DishPhoto>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-1.5">
                      <div className="mt-1 shrink-0">
                        <FoodTypeBadge dish={dish} />
                      </div>
                      <h3 className="line-clamp-1 text-sm font-bold text-savor-fg">
                        {dish.name}
                      </h3>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-savor-successFg tabular-nums">
                      <Star className="h-3 w-3" aria-hidden="true" />
                      {dish.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-savor-secondary">
                    {dish.restaurant_name} · {dish.reviews} reviews
                  </p>
                  <MacroChips dish={dish} className="mt-2" />
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-savor-border pt-3">
                  <div className="tabular-nums">
                    <span className="text-base font-bold text-savor-fg">₹{dish.price}</span>
                    <span className="ml-1.5 text-[11px] text-savor-muted">
                      (₹{dish.totalPayable} incl. fees)
                    </span>
                  </div>
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(`/create-schedule?dish=${encodeURIComponent(dish.id)}`)
                    }
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Schedule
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
