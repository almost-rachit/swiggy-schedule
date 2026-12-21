import React from 'react';
import {
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import Button from './ui/Button.jsx';
import { AiBadge, Badge } from './ui/Badge.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import BillDetailsToggle from './ui/BillDetailsToggle.jsx';

/**
 * Reusable Savor-tokenized dish suggestion card with appetizing photo,
 * Veg/Egg/Non-Veg mark, collapsible bill details, Swap dish & Like/Avoid controls.
 */
export default function AiRecommendationCard({
  foodItem,
  pricing,
  budgetCap = null,
  explanation = '',
  reasons = [],
  source = null,
  status = 'pending_confirmation',
  isLiked = false,
  isDisliked = false,
  onSwap = null,
  onFeedback = null,
  swapping = false,
  feedbackBusy = false,
  compact = false,
  showDishHeader = true,
  swapLabel = 'Swap dish',
  className = '',
}) {
  if (!foodItem) {
    return (
      <div
        className={`rounded-2xl border border-savor-warningBorder bg-savor-warningBg p-3.5 text-xs text-savor-warningFg ${className}`}
      >
        <div className="font-bold">No matching dish found</div>
        <p className="mt-1 leading-relaxed">
          {explanation ||
            'No available dishes fit your food preferences and budget cap. Try raising your budget or relaxing a filter.'}
        </p>
      </div>
    );
  }

  const totalPayable = Number(pricing?.total_payable ?? 0);
  const effectiveCap = budgetCap && Number(budgetCap) > 0 ? Number(budgetCap) : null;
  const fitsBudget = effectiveCap !== null ? totalPayable <= effectiveCap : true;
  const canInteractiveMutate = status === 'pending_confirmation';

  const normalizedReasons =
    Array.isArray(reasons) && reasons.length > 0
      ? reasons
      : explanation
      ? [explanation]
      : [];

  return (
    <div
      className={`group rounded-2xl border border-savor-aiBorder bg-savor-aiBg/65 ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
    >
      {/* Top Row: Photo + Dish Details + Single Clean Price */}
      {showDishHeader && (
        <div className="flex items-start gap-3">
          <DishPhoto
            dish={foodItem}
            className={compact ? 'h-14 w-14 rounded-xl' : 'h-16 w-16 rounded-2xl'}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <AiBadge
                label={
                  source === 'user_swap'
                    ? 'Your pick'
                    : source === 'gemini_api'
                    ? 'Smart pick'
                    : 'Picked for you'
                }
              />
              {foodItem.spice_level && (
                <Badge tone="neutral" className="bg-savor-surface capitalize">
                  {foodItem.spice_level}
                </Badge>
              )}
              {effectiveCap !== null && (
                <Badge
                  tone={fitsBudget ? 'success' : 'warning'}
                  className="tabular-nums"
                >
                  {fitsBudget
                    ? `Under ₹${effectiveCap}`
                    : `Over ₹${effectiveCap}`}
                </Badge>
              )}
            </div>

            <div className="mt-1.5 flex items-start gap-1.5">
              <FoodTypeBadge dish={foodItem} className="mt-1" />
              <h3
                className={`leading-snug font-bold text-savor-fg ${
                  compact ? 'text-sm' : 'text-base'
                }`}
              >
                {foodItem.name}
              </h3>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 text-xs text-savor-secondary">
              <span className="truncate font-medium">
                {foodItem.restaurant_name || 'Partner Restaurant'}
                {foodItem.cuisine ? ` · ${foodItem.cuisine}` : ''}
              </span>

              {totalPayable > 0 && (
                <BillDetailsToggle
                  pricing={compact ? null : pricing}
                  totalAmount={totalPayable}
                  size={compact ? 'sm' : 'md'}
                  align="left"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Why This Dish? */}
      {normalizedReasons.length > 0 && (
        <div className={`${showDishHeader ? 'mt-3' : ''} rounded-xl border border-savor-border bg-savor-surface px-3 py-2.5 text-xs`}>
          <div className="flex items-center gap-1.5 font-semibold text-savor-aiFg">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Why we picked this</span>
          </div>
          <ul className="mt-1.5 space-y-1 text-savor-secondary">
            {normalizedReasons.slice(0, compact ? 2 : 3).map((reason, idx) => (
              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-savor-aiFg"
                  aria-hidden="true"
                />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Swap & Feedback Controls */}
      {(onSwap || onFeedback) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {onSwap && canInteractiveMutate && (
              <Button
                variant="secondary"
                size="sm"
                loading={swapping}
                disabled={swapping || feedbackBusy}
                onClick={onSwap}
                className="border-savor-aiBorder bg-savor-surface text-savor-aiFg hover:bg-savor-subtle"
              >
                {!swapping && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                {swapping ? 'Swapping...' : swapLabel}
              </Button>
            )}
          </div>

          {onFeedback && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={feedbackBusy || swapping}
                onClick={() => onFeedback(isLiked ? 'clear' : 'like')}
                aria-pressed={isLiked}
                title="Prefer similar dishes"
                className={
                  isLiked
                    ? 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
                    : 'bg-savor-surface'
                }
              >
                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                {isLiked ? 'Liked' : 'Like'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={feedbackBusy || swapping}
                onClick={() => onFeedback(isDisliked ? 'clear' : 'dislike')}
                aria-pressed={isDisliked}
                title="Skip this dish in future picks"
                className={
                  isDisliked
                    ? 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
                    : 'bg-savor-surface'
                }
              >
                <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                {isDisliked ? 'Avoided' : 'Avoid'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
