import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { fetchDishAlternativesApi } from '../services/aiService.js';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';

/**
 * Compact 1-tap inline substitution tray displaying the top 3 alternative meals
 * in a similar price range matching taste, cuisine, diet, and live availability.
 */
export default function SwapMealTray({
  dishId,
  dishName,
  mealType,
  busy = false,
  onSwap,
  onClose,
}) {
  const [alternatives, setAlternatives] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!dishId) return undefined;
    let cancelled = false;
    setLoading(true);
    fetchDishAlternativesApi({ dishId, mealType, limit: 3 })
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
  }, [dishId, mealType]);

  return (
    <div
      aria-label={`Swap alternatives for ${dishName || 'meal'}`}
      className="mt-3 rounded-2xl border border-savor-softBorder bg-savor-softBg/60 p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-savor-softFg">
          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Swap in 1 tap (schedule stays active)</span>
        </div>
        {onClose && (
          <button
            type="button"
            aria-label="Close swap suggestions"
            onClick={onClose}
            className="grid h-6 w-6 place-items-center rounded-full text-savor-muted hover:bg-savor-surface hover:text-savor-fg"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-savor-mutedBg savor-shimmer" />
          ))}
        </div>
      ) : alternatives.length === 0 ? (
        <p className="text-xs text-savor-secondary">
          No similar alternatives available right now.
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {alternatives.map((alt) => {
            const reason = Array.isArray(alt.reason_tags) ? alt.reason_tags[0] : null;
            return (
              <button
                key={alt.id}
                type="button"
                disabled={busy}
                onClick={() => onSwap(alt)}
                className="flex min-w-0 items-center gap-2.5 rounded-xl border border-savor-border bg-savor-surface p-2 text-left transition-colors hover:border-savor-primary hover:bg-savor-subtle disabled:opacity-50"
              >
                <DishPhoto dish={alt} className="h-11 w-11 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <FoodTypeBadge dish={alt} />
                    <span className="truncate text-xs font-bold text-savor-fg">
                      {alt.name}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-savor-secondary tabular-nums">
                    ₹{alt.total_payable}
                    {reason ? ` · ${reason}` : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
