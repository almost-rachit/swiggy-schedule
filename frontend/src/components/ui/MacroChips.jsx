import React from 'react';

/**
 * Displays approximate dish macros (calories, protein, carbs, fat) compactly.
 * Intentionally avoids medical or unsupported health claims.
 */
export default function MacroChips({ dish, compact = false, className = '' }) {
  if (!dish) return null;
  const kcal = Number(dish.approx_calories ?? dish.approxCalories ?? 0);
  const protein = Number(dish.approx_protein_grams ?? dish.approxProteinGrams ?? 0);
  const carbs = Number(dish.approx_carbs_grams ?? dish.approxCarbsGrams ?? 0);
  const fat = Number(dish.approx_fat_grams ?? dish.approxFatGrams ?? 0);

  if (kcal <= 0 && protein <= 0 && carbs <= 0 && fat <= 0) return null;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center rounded-full bg-savor-subtle px-2.5 py-0.5 text-[11px] font-medium text-savor-secondary tabular-nums ${className}`}
        title="Approximate nutritional estimates"
      >
        ~{kcal} kcal · {protein}g P · {carbs}g C · {fat}g F
      </span>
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
