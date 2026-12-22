import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE } from '../utils/constants.js';
import {
  fetchDishAlternativesApi,
  fetchPersonalizedRecommendationsApi,
} from '../services/aiService.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import MacroChips from '../components/ui/MacroChips.jsx';

function UnavailableAlternativesTray({ dish, onPickAlternative }) {
  const [alternatives, setAlternatives] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchDishAlternativesApi({ dishId: dish.id, limit: 3 })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.alternatives)) {
          setAlternatives(res.alternatives);
        }
      })
      .catch(() => {
        if (!cancelled) setAlternatives([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dish.id]);

  return (
    <div className="mt-4 rounded-xl border border-savor-warningBorder bg-savor-warningBg/60 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-savor-warningFg">Try instead</span>
        {loading && (
          <span className="text-xs text-savor-secondary">Finding matches...</span>
        )}
      </div>

      {!loading && alternatives.length === 0 ? (
        <p className="text-xs text-savor-secondary">
          No close substitutes right now.
        </p>
      ) : (
        <div className="space-y-2">
          {alternatives.map((alt) => {
            const reason = Array.isArray(alt.reason_tags) ? alt.reason_tags[0] : null;
            return (
              <div
                key={alt.id}
                className="flex items-center gap-2.5 rounded-lg border border-savor-border bg-savor-surface p-2"
              >
                <DishPhoto dish={alt} className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <FoodTypeBadge dish={alt} />
                    <span className="truncate text-xs font-bold text-savor-fg">
                      {alt.name}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-savor-secondary tabular-nums">
                    {reason ? `${reason} · ` : ''}₹{alt.total_payable}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => onPickAlternative(alt)}
                  className="shrink-0 px-2.5"
                >
                  Pick this
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function FixedFoodPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    catalogueItems,
    catalogueLoading,
    catalogueError,
    refreshCatalogue,
    selectedFixedFoodId,
    setSelectedFixedFoodId,
    aiPreferences,
  } = useMealPlanner();

  const [query, setQuery] = useState('');
  const [dietFilter, setDietFilter] = useState(() =>
    searchParams.get('filter') === 'picked' ? 'picked' : 'all'
  );
  const [onlyUnder150, setOnlyUnder150] = useState(false);
  const [pickedIds, setPickedIds] = useState([]);
  const [pickedMetaById, setPickedMetaById] = useState({});

  useEffect(() => {
    let cancelled = false;
    fetchPersonalizedRecommendationsApi({ limit: 8 })
      .then((res) => {
        if (cancelled) return;
        const recs = Array.isArray(res?.recommendations) ? res.recommendations : [];
        setPickedIds(recs.map((r) => r.id));
        const map = {};
        recs.forEach((r) => {
          map[r.id] = r;
        });
        setPickedMetaById(map);
      })
      .catch(() => {
        if (!cancelled) {
          setPickedIds([]);
          setPickedMetaById({});
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    aiPreferences.dietaryType,
    aiPreferences.spiceLevel,
    aiPreferences.nutritionFocus,
    aiPreferences.dailyBudget,
  ]);

  const filtered = useMemo(() => {
    let list = catalogueItems.filter((item) => {
      if (dietFilter === 'picked') {
        if (pickedIds.length > 0 && !pickedIds.includes(item.id)) return false;
        if (!item.available) return false;
      } else if (dietFilter === 'veg' && item.dietaryType !== 'veg') {
        return false;
      } else if (dietFilter === 'non_veg' && item.dietaryType !== 'non_veg') {
        return false;
      }
      if (onlyUnder150 && item.totalPayable > 150) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        const match =
          item.name.toLowerCase().includes(q) ||
          item.restaurantName.toLowerCase().includes(q) ||
          item.cuisine.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (dietFilter === 'picked' && pickedIds.length > 0) {
      const rank = new Map(pickedIds.map((id, idx) => [id, idx]));
      list = [...list].sort(
        (a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99)
      );
    }
    return list;
  }, [catalogueItems, dietFilter, onlyUnder150, query, pickedIds]);

  function handleSelectDish(item) {
    if (item.available === false) return;
    setSelectedFixedFoodId(item.id);
    navigate(`/create-schedule?dish=${encodeURIComponent(item.id)}`);
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="savor-page-title">Menu</h1>
          <p className="mt-1 text-sm text-savor-secondary tabular-nums">
            Pick a favorite to repeat on your schedule. All prices include delivery.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={refreshCatalogue}
          disabled={catalogueLoading}
        >
          <RefreshCw
            className={`h-4 w-4 ${catalogueLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {/* Search & Filters */}
      <Card
        as="section"
        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-savor-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search dishes, kitchens, or cuisines..."
            aria-label="Search dishes"
            className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface pl-9 pr-3 text-sm text-savor-fg placeholder:text-savor-muted transition-colors focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'picked', label: 'Picked for you', icon: Sparkles },
            { id: 'veg', label: 'Pure Veg' },
            { id: 'non_veg', label: 'Non-Veg' },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={dietFilter === tab.id}
                onClick={() => setDietFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  dietFilter === tab.id
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-transparent bg-savor-mutedBg text-savor-secondary hover:text-savor-fg'
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                {tab.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setOnlyUnder150((prev) => !prev)}
            className={`rounded-full border px-3.5 py-2 text-xs font-semibold tabular-nums transition-colors ${
              onlyUnder150
                ? 'border-savor-aiFg bg-savor-aiBg text-savor-aiFg'
                : 'border-savor-border text-savor-secondary hover:bg-savor-mutedBg'
            }`}
          >
            Under ₹150
          </button>
        </div>
      </Card>

      {/* Photo-First Swiggy-Style Dish Grid */}
      {catalogueLoading ? (
        <LoadingState message="Loading today's menu..." />
      ) : catalogueError ? (
        <ErrorState
          title="Could not load menu"
          description={catalogueError}
          onRetry={refreshCatalogue}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching dishes"
          description="Try clearing your search or loosening a filter."
          actionLabel="Reset filters"
          onAction={() => {
            setQuery('');
            setDietFilter('all');
            setOnlyUnder150(false);
          }}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {filtered.map((item) => {
            const isSelected = selectedFixedFoodId === item.id;
            const pickMeta = pickedMetaById[item.id];
            const topReason =
              dietFilter === 'picked' && Array.isArray(pickMeta?.reason_tags)
                ? pickMeta.reason_tags[0]
                : null;

            return (
              <Card
                key={item.id}
                as="article"
                interactive={item.available}
                className={`group flex flex-col overflow-hidden ${
                  !item.available
                    ? 'border-savor-warningBorder/70 bg-savor-subtle'
                    : isSelected
                    ? 'border-savor-softBorder ring-2 ring-savor-softBorder/50'
                    : ''
                }`}
              >
                <DishPhoto
                  dish={item}
                  className={`aspect-[16/10] w-full rounded-none ${
                    !item.available ? 'opacity-60 grayscale-[35%]' : ''
                  }`}
                >
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-savor-border bg-savor-surface px-2.5 py-1 text-xs font-semibold text-savor-fg shadow-sm">
                      <FoodTypeBadge dish={item} />
                      <span>{item.cuisine}</span>
                    </span>
                  </div>

                  {!item.available ? (
                    <div className="absolute right-3 top-3">
                      <Badge tone="warning" className="shadow-sm">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Currently unavailable
                      </Badge>
                    </div>
                  ) : topReason ? (
                    <div className="absolute right-3 top-3">
                      <Badge tone="primary" className="shadow-sm">
                        {topReason}
                      </Badge>
                    </div>
                  ) : isSelected ? (
                    <div className="absolute right-3 top-3">
                      <Badge tone="primary" className="shadow-sm">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Selected
                      </Badge>
                    </div>
                  ) : null}
                </DishPhoto>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-savor-fg">{item.name}</h2>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-savor-aiBg px-2 py-0.5 text-xs font-bold tabular-nums text-savor-aiFg">
                        <Star
                          className="h-3 w-3 fill-savor-aiFg text-savor-aiFg"
                          aria-hidden="true"
                        />
                        {item.restaurantRating}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-savor-secondary">
                      {item.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-savor-secondary tabular-nums">
                      <span className="font-semibold text-savor-fg">
                        {item.restaurantName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                        {item.etaMinutes} mins
                      </span>
                      {Number(item.approxProteinGrams) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.approxProteinGrams}g protein</span>
                        </>
                      )}
                    </div>

                    <MacroChips dish={item} compact className="mt-2" />

                    {!item.available && (
                      <UnavailableAlternativesTray
                        dish={item}
                        onPickAlternative={(alt) => handleSelectDish({ ...alt, available: true })}
                      />
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-savor-border pt-3.5">
                    <div className="tabular-nums">
                      <div className="text-lg font-bold leading-none text-savor-fg">
                        ₹{item.totalPayable}
                      </div>
                      <div className="mt-1 text-xs text-savor-muted">
                        incl. delivery &amp; ₹{PLATFORM_FEE} fee
                      </div>
                    </div>

                    <Button
                      size="md"
                      disabled={!item.available}
                      onClick={() => handleSelectDish(item)}
                    >
                      {!item.available ? 'Unavailable' : 'Schedule this'}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}
