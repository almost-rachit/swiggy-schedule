import React, { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Clean single price display with optional expandable "Bill details" breakdown,
 * keeping accounting formulas tucked away until the user wants to inspect them.
 */
export default function BillDetailsToggle({
  pricing,
  totalAmount = null,
  align = 'left',
  size = 'md',
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const total = Number(pricing?.total_payable ?? totalAmount ?? 0);
  if (!total && !pricing) return null;

  const hasBreakdown =
    pricing &&
    (pricing.item_price !== undefined ||
      pricing.delivery_fee !== undefined ||
      pricing.platform_fee !== undefined);

  const priceClass =
    size === 'lg'
      ? 'text-xl font-bold tracking-tight text-savor-fg'
      : size === 'sm'
      ? 'text-sm font-bold text-savor-fg'
      : 'text-base font-bold text-savor-fg';

  return (
    <div
      className={`tabular-nums ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
    >
      <div
        className={`inline-flex flex-wrap items-baseline gap-2 ${
          align === 'right' ? 'justify-end' : 'justify-start'
        }`}
      >
        <span className={priceClass}>₹{total}</span>
        {hasBreakdown && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium text-savor-secondary underline-offset-2 transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
          >
            <span>Bill details</span>
            {open ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {hasBreakdown && open && (
        <dl
          id={panelId}
          className="mt-2 grid min-w-[180px] gap-1 rounded-xl border border-savor-border bg-savor-subtle px-3 py-2 text-left text-xs text-savor-secondary"
        >
          <div className="flex items-center justify-between gap-4">
            <dt>Dish</dt>
            <dd className="font-semibold text-savor-fg">₹{pricing.item_price}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>Delivery</dt>
            <dd className="font-semibold text-savor-fg">₹{pricing.delivery_fee}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt>Platform fee</dt>
            <dd className="font-semibold text-savor-fg">₹{pricing.platform_fee}</dd>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4 border-t border-savor-border pt-1 font-bold text-savor-fg">
            <dt>Total</dt>
            <dd>₹{total}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
