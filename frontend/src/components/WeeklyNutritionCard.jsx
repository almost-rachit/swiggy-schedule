import React, { useMemo } from 'react';
import { Salad } from 'lucide-react';
import { Card } from './ui/Card.jsx';

/**
 * Weekly Nutritional Insights & Variety card (shown on Order History / Insights).
 * Uses approximate meal estimates and clearly avoids unsupported health claims.
 */
export default function WeeklyNutritionCard({ confirmations = [], getCatalogueItemById }) {
  const stats = useMemo(() => {
    const activeMeals = (confirmations || []).filter(
      (c) => c.status === 'confirmed' || c.status === 'pending_confirmation'
    );
    if (activeMeals.length === 0) return null;

    let kcalSum = 0;
    let proteinSum = 0;
    let carbsSum = 0;
    let fatSum = 0;
    let counted = 0;
    const cuisines = new Set();
    const uniqueDishes = new Set();

    for (const m of activeMeals) {
      const food =
        m.food_item || (m.food_item_id && getCatalogueItemById ? getCatalogueItemById(m.food_item_id) : null);
      if (!food) continue;
      kcalSum += Number(food.approx_calories ?? food.approxCalories ?? 480);
      proteinSum += Number(food.approx_protein_grams ?? food.approxProteinGrams ?? 14);
      carbsSum += Number(food.approx_carbs_grams ?? food.approxCarbsGrams ?? 58);
      fatSum += Number(food.approx_fat_grams ?? food.approxFatGrams ?? 14);
      counted += 1;
      if (food.cuisine) cuisines.add(food.cuisine);
      if (food.name) uniqueDishes.add(food.name);
    }

    if (counted === 0) return null;

    return {
      mealsCount: counted,
      avgKcal: Math.round(kcalSum / counted),
      avgProtein: Math.round(proteinSum / counted),
      avgCarbs: Math.round(carbsSum / counted),
      avgFat: Math.round(fatSum / counted),
      cuisineCount: cuisines.size,
      uniqueDishCount: uniqueDishes.size,
      cuisineList: Array.from(cuisines).slice(0, 4),
    };
  }, [confirmations, getCatalogueItemById]);

  if (!stats) return null;

  return (
    <Card as="section" aria-label="Weekly nutritional insights" className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-savor-softBg text-savor-softFg">
            <Salad className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-savor-fg">Weekly Nutrition &amp; Variety</h2>
            <p className="text-xs text-savor-secondary tabular-nums">
              Across {stats.mealsCount} lined-up meal{stats.mealsCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <span className="rounded-full border border-savor-softBorder bg-savor-softBg px-3 py-1 text-xs font-semibold text-savor-softFg tabular-nums">
          {stats.uniqueDishCount} dishes · {stats.cuisineCount}{' '}
          {stats.cuisineCount === 1 ? 'cuisine' : 'cuisines'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular-nums">
        <div className="rounded-xl bg-savor-subtle p-3">
          <div className="text-[11px] font-medium text-savor-muted">Avg Calories</div>
          <div className="mt-0.5 text-lg font-bold text-savor-fg">~{stats.avgKcal}</div>
          <div className="text-[11px] text-savor-muted">kcal / meal</div>
        </div>
        <div className="rounded-xl bg-savor-subtle p-3">
          <div className="text-[11px] font-medium text-savor-muted">Avg Protein</div>
          <div className="mt-0.5 text-lg font-bold text-savor-primary">~{stats.avgProtein}g</div>
          <div className="text-[11px] text-savor-muted">per meal</div>
        </div>
        <div className="rounded-xl bg-savor-subtle p-3">
          <div className="text-[11px] font-medium text-savor-muted">Avg Carbs</div>
          <div className="mt-0.5 text-lg font-bold text-savor-fg">~{stats.avgCarbs}g</div>
          <div className="text-[11px] text-savor-muted">per meal</div>
        </div>
        <div className="rounded-xl bg-savor-subtle p-3">
          <div className="text-[11px] font-medium text-savor-muted">Avg Fat</div>
          <div className="mt-0.5 text-lg font-bold text-savor-fg">~{stats.avgFat}g</div>
          <div className="text-[11px] text-savor-muted">per meal</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-3 text-[11px] text-savor-muted">
        <div className="flex flex-wrap items-center gap-1.5">
          {stats.cuisineList.map((c) => (
            <span
              key={c}
              className="rounded-full bg-savor-subtle px-2 py-0.5 font-medium text-savor-secondary"
            >
              {c}
            </span>
          ))}
        </div>
        <span>Approximate values from menu data; not medical or dietary advice.</span>
      </div>
    </Card>
  );
}
