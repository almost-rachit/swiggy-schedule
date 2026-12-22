import React from 'react';
import { Brain, Leaf } from 'lucide-react';
import Button from './ui/Button.jsx';

export default function AutoSkipSuggestionBar({
  suggestion = null,
  busy = false,
  onSkip,
  onDismiss,
}) {
  if (!suggestion) return null;

  const isPattern = suggestion.reason === 'skip_pattern';
  const Icon = isPattern ? Brain : Leaf;
  const dateLabel =
    suggestion.startDate === suggestion.endDate
      ? suggestion.startDate
      : `${suggestion.startDate} to ${suggestion.endDate}`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-savor-warningBorder bg-savor-warningBg px-4 py-3 text-xs">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-savor-surface text-savor-warningFg">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 font-bold text-savor-fg">
            <span className="truncate">
              {suggestion.label} · {dateLabel}
            </span>
            {isPattern && (
              <span className="rounded-full bg-savor-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-savor-warningFg">
                {suggestion.confidence === 'high' ? 'Likely skip' : 'Pattern'}
              </span>
            )}
          </div>
          {suggestion.explanation && (
            <p className="leading-snug text-savor-fg">{suggestion.explanation}</p>
          )}
          <div className="text-savor-secondary tabular-nums">
            {suggestion.mealCount} meal{suggestion.mealCount === 1 ? '' : 's'} lined up · Save ₹
            {suggestion.estimatedSavings} &amp; ~{suggestion.estimatedFoodSavedGrams}g food
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          size="sm"
          loading={busy}
          disabled={busy}
          onClick={() => onSkip(suggestion)}
        >
          {suggestion.mealCount === 1 ? 'Skip meal' : 'Skip meals'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => onDismiss(suggestion.suggestionId)}
        >
          Keep
        </Button>
      </div>
    </div>
  );
}
