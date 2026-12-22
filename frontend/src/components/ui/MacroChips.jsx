import React, { useEffect, useRef, useState } from 'react';

/**
 * Displays approximate dish macros (calories, protein, carbs, fat) compactly.
 * Compact pill is clickable/tappable to reveal abbreviation legend.
 * Closes on outside click or Escape. Intentionally avoids medical claims.
 */
export default function MacroChips({ dish, compact = false, className = '' }) {
  const [showLegend, setShowLegend] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!showLegend) return undefined;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowLegend(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowLegend(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showLegend]);

  if (!dish) return null;
  const kcal = Number(dish.approx_calories ?? dish.approxCalories ?? 0);
  const protein = Number(dish.approx_protein_grams ?? dish.approxProteinGrams ?? 0);
  const carbs = Number(dish.approx_carbs_grams ?? dish.approxCarbsGrams ?? 0);
  const fat = Number(dish.approx_fat_grams ?? dish.approxFatGrams ?? 0);

  if (kcal <= 0 && protein <= 0 && carbs <= 0 && fat <= 0) return null;

  if (compact) {
    return (
      <div ref={containerRef} className={`inline-flex flex-col items-start gap-1 ${className}`}>
        <button
          type="button"
          aria-expanded={showLegend}
          onClick={(e) => {
            e.stopPropagation();
            setShowLegend((prev) => !prev);
          }}
          className="inline-flex items-center rounded-full border border-transparent bg-savor-subtle px-2.5 py-0.5 text-[11px] font-medium text-savor-secondary tabular-nums transition-colors hover:border-savor-border hover:text-savor-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-savor-primary"
          title="Tap to explain nutrition abbreviations"
        >
          ~{kcal} kcal · {protein}g P · {carbs}g C · {fat}g F
        </button>
        {showLegend && (
          <span
            role="note"
            className="rounded-lg border border-savor-border bg-savor-surface px-2.5 py-1 text-[10px] font-medium text-savor-secondary shadow-sm"
          >
            kcal = Calories · P = Protein · C = Carbs · F = Fat
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 text-[11px] font-medium tabular-nums ${className}`}
      title="Approximate nutritional estimates"
    >
      <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-savor-fg">
        ~{kcal} kcal
      </span>
      <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-savor-secondary">
        {protein}g protein
      </span>
      <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-savor-secondary">
        {carbs}g carbs
      </span>
      <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-savor-secondary">
        {fat}g fat
      </span>
    </div>
  );
}
