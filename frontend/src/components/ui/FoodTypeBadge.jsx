import React from 'react';
import { resolveFoodMarkType } from '../../utils/dishImages.js';

/**
 * Universally recognized Indian Veg / Egg / Non-Veg square-with-dot dietary mark.
 * Uses both Savor Tailwind classes and inline CSS custom properties so contrast
 * stays crisp and unmistakable in every theme and load state.
 */
export default function FoodTypeBadge({
  dish = null,
  type = null,
  showLabel = false,
  size = 'sm',
  className = '',
}) {
  const resolved = type ? resolveFoodMarkType(type) : resolveFoodMarkType(dish);

  const meta =
    resolved === 'non_veg'
      ? {
          label: 'Non-Veg',
          borderClass: 'border-savor-nonveg',
          bgClass: 'bg-savor-nonvegBg',
          dotClass: 'bg-savor-nonveg',
          textClass: 'text-savor-nonveg',
          fgVar: 'var(--savor-nonveg)',
          bgVar: 'var(--savor-nonveg-bg)',
        }
      : resolved === 'egg'
      ? {
          label: 'Egg',
          borderClass: 'border-savor-egg',
          bgClass: 'bg-savor-eggBg',
          dotClass: 'bg-savor-egg',
          textClass: 'text-savor-egg',
          fgVar: 'var(--savor-egg)',
          bgVar: 'var(--savor-egg-bg)',
        }
      : {
          label: 'Veg',
          borderClass: 'border-savor-veg',
          bgClass: 'bg-savor-vegBg',
          dotClass: 'bg-savor-veg',
          textClass: 'text-savor-veg',
          fgVar: 'var(--savor-veg)',
          bgVar: 'var(--savor-veg-bg)',
        };

  const boxSize = size === 'md' ? 'h-4 w-4' : 'h-[15px] w-[15px]';
  const dotSize = size === 'md' ? 'h-2 w-2' : 'h-[7px] w-[7px]';

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 ${className}`}
      title={meta.label}
    >
      <span
        role="img"
        aria-label={meta.label}
        style={{ borderColor: meta.fgVar, backgroundColor: meta.bgVar }}
        className={`grid ${boxSize} place-items-center rounded-[4px] border-2 ${meta.borderClass} ${meta.bgClass}`}
      >
        <span
          style={{ backgroundColor: meta.fgVar }}
          className={`${dotSize} rounded-full ${meta.dotClass}`}
          aria-hidden="true"
        />
      </span>
      {showLabel && (
        <span
          style={{ color: meta.fgVar }}
          className={`text-xs font-semibold ${meta.textClass}`}
        >
          {meta.label}
        </span>
      )}
    </span>
  );
}
