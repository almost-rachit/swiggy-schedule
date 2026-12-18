import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Search, Star } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE } from '../utils/constants.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';

export default function FixedFoodPage() {
  const navigate = useNavigate();
  const {
    catalogueItems,
    catalogueLoading,
    catalogueError,
    refreshCatalogue,
    selectedFixedFoodId,
    setSelectedFixedFoodId,
  } = useMealPlanner();

  const [query, setQuery] = useState('');
  const [dietFilter, setDietFilter] = useState('all');
  const [onlyUnder150, setOnlyUnder150] = useState(false);

  const filtered = useMemo(() => {
    return catalogueItems.filter((item) => {
      if (dietFilter === 'veg' && item.dietaryType !== 'veg') return false;
      if (dietFilter === 'non_veg' && item.dietaryType !== 'non_veg') return false;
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
  }, [catalogueItems, dietFilter, onlyUnder150, query]);

  function handleSelectDish(item) {
    if (!item.available) return;
    setSelectedFixedFoodId(item.id);
    navigate('/create-schedule');
  }

  return (
    <main className="mx-auto max-w-[870px] space-y-6 px-[17px] pb-24 pt-[27px] min-[761px]:px-[36px] min-[761px]:pt-[40px] lg:pb-12">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="savor-eyebrow">Catalogue</div>
          <h1 className="mt-1 savor-page-title">Fixed Food Selection</h1>
          <p className="mt-1 text-xs text-savor-secondary tabular-nums sm:text-sm">
            Pick a dish to repeat automatically on your scheduled days. Prices include delivery and
            ₹{PLATFORM_FEE} platform fee.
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
            placeholder="Search dishes, restaurants, or cuisines..."
            aria-label="Search dishes"
            className="h-10 w-full rounded-savor-sm border border-savor-input bg-savor-surface pl-9 pr-3 text-sm text-savor-fg placeholder:text-savor-muted transition-colors focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'veg', label: 'Pure Veg' },
            { id: 'non_veg', label: 'Non-Veg' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDietFilter(tab.id)}
              className={`rounded-savor-sm px-3 py-2 text-xs font-semibold transition-colors ${
                dietFilter === tab.id
                  ? 'bg-savor-primary text-savor-inverse'
                  : 'bg-savor-mutedBg text-savor-secondary hover:text-savor-fg'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setOnlyUnder150((prev) => !prev)}
            className={`rounded-savor-sm border px-3 py-2 text-xs font-semibold tabular-nums transition-colors ${
              onlyUnder150
                ? 'border-savor-aiFg bg-savor-aiBg text-savor-aiFg'
                : 'border-savor-border text-savor-secondary hover:bg-savor-mutedBg'
            }`}
          >
            Total ≤ ₹150
          </button>
        </div>
      </Card>

      {/* Dish Grid */}
      {catalogueLoading ? (
        <LoadingState message="Loading verified restaurant catalogue..." />
      ) : catalogueError ? (
        <ErrorState
          title="Could not load food catalogue"
          description={catalogueError}
          onRetry={refreshCatalogue}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching dishes found"
          description="Try clearing your search or switching dietary/budget filters."
          actionLabel="Reset Filters"
          onAction={() => {
            setQuery('');
            setDietFilter('all');
            setOnlyUnder150(false);
          }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((item) => {
            const isSelected = selectedFixedFoodId === item.id;
            return (
              <Card
                key={item.id}
                as="article"
                className={`flex flex-col justify-between p-5 transition-colors ${
                  !item.available
                    ? 'bg-savor-subtle opacity-75'
                    : isSelected
                    ? 'border-savor-primary ring-2 ring-savor-primary/20'
                    : 'hover:border-savor-borderStrong'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Badge
                      tone={item.dietaryType === 'veg' ? 'ai' : 'error'}
                      className="uppercase"
                    >
                      {item.dietaryType === 'veg' ? 'Veg' : 'Non-Veg'}
                    </Badge>

                    {!item.available ? (
                      <Badge tone="warning">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Unavailable
                      </Badge>
                    ) : isSelected ? (
                      <Badge tone="primary">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Selected
                      </Badge>
                    ) : null}
                  </div>

                  <h2 className="mt-2.5 text-base font-bold text-savor-fg">{item.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-savor-secondary">
                    {item.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-savor-secondary tabular-nums">
                    <span className="font-semibold text-savor-fg">{item.restaurantName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-savor-aiFg">
                      <Star
                        className="h-3.5 w-3.5 fill-savor-aiFg text-savor-aiFg"
                        aria-hidden="true"
                      />
                      {item.restaurantRating}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.etaMinutes} mins
                    </span>
                  </div>
                </div>

                <div className="mt-4 border-t border-savor-border pt-3">
                  <div className="flex items-end justify-between gap-2">
                    <div className="tabular-nums">
                      <div className="text-base font-bold text-savor-fg">
                        ₹{item.totalPayable}
                      </div>
                      <div className="text-xs text-savor-secondary">
                        ₹{item.price} item + ₹{item.deliveryFee + PLATFORM_FEE} fees
                      </div>
                    </div>

                    <Button
                      size="md"
                      variant={
                        !item.available
                          ? 'secondary'
                          : isSelected
                          ? 'primary'
                          : 'primary'
                      }
                      disabled={!item.available}
                      onClick={() => handleSelectDish(item)}
                      className={
                        isSelected && item.available
                          ? 'bg-savor-ink hover:bg-savor-ink/90'
                          : ''
                      }
                    >
                      {!item.available
                        ? 'Unavailable'
                        : isSelected
                        ? 'Use in Schedule'
                        : 'Select Dish'}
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
