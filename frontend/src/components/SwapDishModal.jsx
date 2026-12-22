import React, { useEffect, useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import Modal, { ModalCloseButton } from './ui/Modal.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import Button from './ui/Button.jsx';
import { Badge } from './ui/Badge.jsx';
import { fetchDishAlternativesApi } from '../services/aiService.js';

/**
 * Photo-first visual dish picker shown when tapping "Swap dish".
 * Uses /api/recommendations/alternatives to rank swaps by past orders,
 * budget, spice level, diet, and nutrition focus.
 */
export default function SwapDishModal({
  open = false,
  onClose,
  currentDish = null,
  catalogueItems = [],
  mealType = null,
  budgetCap = null,
  dietaryType = 'any',
  busy = false,
  onPickDish,
  onSurpriseMe,
}) {
  const effectiveCap = budgetCap && Number(budgetCap) > 0 ? Number(budgetCap) : null;
  const [rankedAlts, setRankedAlts] = useState(null);
  const [loadingRanked, setLoadingRanked] = useState(false);

  useEffect(() => {
    if (!open || !currentDish?.id) {
      setRankedAlts(null);
      return;
    }
    let cancelled = false;
    setLoadingRanked(true);
    fetchDishAlternativesApi({
      dishId: currentDish.id,
      mealType: mealType || undefined,
      limit: 6,
    })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.alternatives)) {
          setRankedAlts(res.alternatives);
        }
      })
      .catch(() => {
        if (!cancelled) setRankedAlts(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingRanked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentDish?.id, mealType]);

  const alternatives = useMemo(() => {
    if (Array.isArray(rankedAlts) && rankedAlts.length > 0) {
      return rankedAlts.map((alt) => ({
        ...alt,
        restaurantName: alt.restaurant_name,
        dietaryType: alt.dietary_type,
        totalPayable: Number(alt.total_payable ?? alt.price ?? 0),
        reasonTag: Array.isArray(alt.reason_tags) ? alt.reason_tags[0] : null,
      }));
    }

    const currentId = currentDish?.id || null;
    const filtered = (catalogueItems || []).filter((item) => {
      if (!item.available) return false;
      if (currentId && item.id === currentId) return false;
      return true;
    });

    return filtered
      .sort((a, b) => {
        const aDietOk =
          dietaryType === 'any' ||
          (dietaryType === 'veg'
            ? a.dietaryType === 'veg'
            : dietaryType === 'vegan'
            ? Boolean(a.is_vegan)
            : dietaryType === 'eggetarian'
            ? a.dietaryType === 'veg' || Boolean(a.contains_egg)
            : true);
        const bDietOk =
          dietaryType === 'any' ||
          (dietaryType === 'veg'
            ? b.dietaryType === 'veg'
            : dietaryType === 'vegan'
            ? Boolean(b.is_vegan)
            : dietaryType === 'eggetarian'
            ? b.dietaryType === 'veg' || Boolean(b.contains_egg)
            : true);
        const aBudgetOk = effectiveCap === null || a.totalPayable <= effectiveCap;
        const bBudgetOk = effectiveCap === null || b.totalPayable <= effectiveCap;

        const aScore = (aDietOk ? 2 : 0) + (aBudgetOk ? 1 : 0);
        const bScore = (bDietOk ? 2 : 0) + (bBudgetOk ? 1 : 0);
        if (bScore !== aScore) return bScore - aScore;
        return a.totalPayable - b.totalPayable;
      })
      .map((item) => ({
        ...item,
        reasonTag:
          currentDish?.cuisine && item.cuisine === currentDish.cuisine
            ? 'Same cuisine'
            : null,
      }));
  }, [rankedAlts, catalogueItems, currentDish, dietaryType, effectiveCap]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      disabled={busy}
      titleId="swap-dish-title"
      maxWidthClass="max-w-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="swap-dish-title" className="text-lg font-bold text-savor-fg">
            Swap your meal
          </h2>
          <p className="mt-0.5 text-xs text-savor-secondary">
            {currentDish?.name
              ? `Replacing ${currentDish.name}`
              : 'Pick a dish below or let us surprise you.'}
            {effectiveCap !== null ? ` · Budget cap ₹${effectiveCap}` : ''}
          </p>
        </div>
        <ModalCloseButton onClick={onClose} disabled={busy} />
      </div>

      {/* 1-tap AI surprise button */}
      {onSurpriseMe && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-savor-aiBorder bg-savor-aiBg/70 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-savor-aiFg">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Not sure what to pick? Let us rotate a fresh option for you.</span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            disabled={busy}
            onClick={() => onSurpriseMe()}
            className="border-savor-aiBorder bg-savor-surface text-savor-aiFg hover:bg-savor-subtle"
          >
            {!busy && <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
            Surprise me
          </Button>
        </div>
      )}

      {/* Photo Grid of Alternative Dishes */}
      <div className="mt-4 max-h-[54vh] space-y-2.5 overflow-y-auto pr-1">
        {loadingRanked && alternatives.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-savor-borderStrong bg-savor-subtle p-6 text-center text-xs text-savor-secondary">
            Finding smart matches for your taste...
          </div>
        ) : alternatives.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-savor-borderStrong bg-savor-subtle p-6 text-center text-xs text-savor-secondary">
            No other dishes are available right now.
          </div>
        ) : (
          alternatives.map((dish) => {
            const overBudget = effectiveCap !== null && dish.totalPayable > effectiveCap;
            return (
              <div
                key={dish.id}
                className={`group flex items-center gap-3 rounded-2xl border p-2.5 transition-colors ${
                  overBudget
                    ? 'border-savor-border bg-savor-subtle/70 opacity-75'
                    : 'border-savor-border bg-savor-surface hover:border-savor-softBorder hover:bg-savor-subtle'
                }`}
              >
                <DishPhoto dish={dish} className="h-16 w-16 rounded-xl" />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <FoodTypeBadge dish={dish} />
                    <span className="truncate text-sm font-bold text-savor-fg">
                      {dish.name}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-savor-secondary">
                    {dish.restaurantName} · {dish.cuisine}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <span className="font-bold text-savor-fg">₹{dish.totalPayable}</span>
                    {dish.reasonTag && !overBudget && (
                      <span className="rounded-full bg-savor-softBg px-2 py-0.5 text-xs font-semibold text-savor-softFg">
                        {dish.reasonTag}
                      </span>
                    )}
                    {overBudget && (
                      <Badge tone="warning" className="px-2 py-0 text-xs">
                        Over ₹{effectiveCap}
                      </Badge>
                    )}
                  </div>
                </div>

                <Button
                  variant={overBudget ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={busy || overBudget}
                  onClick={() => onPickDish(dish)}
                  className="shrink-0"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{overBudget ? 'Over cap' : 'Pick this'}</span>
                </Button>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4 flex justify-end border-t border-savor-border pt-3">
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
