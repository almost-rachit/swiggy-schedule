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

      {hasBreakdown && open && (() => {
        const itemPrice = Number(pricing.item_price ?? 0);
        const deliveryFee = Number(pricing.delivery_fee ?? 0);
        const originalDeliveryFee = Number(pricing.original_delivery_fee ?? (pricing.campus_batch ? 15 : deliveryFee));
        const platformFee = Number(pricing.platform_fee ?? 0);
        const explicitDiscount = Number(pricing.discount ?? pricing.student_rewards_savings ?? 0);
        const batchSavings = pricing.campus_batch
          ? Math.max(0, originalDeliveryFee - deliveryFee)
          : 0;
        const totalSavings = Math.max(explicitDiscount, batchSavings);
        const individualTotal = pricing.campus_batch
          ? total + batchSavings
          : itemPrice + originalDeliveryFee + platformFee;

        return (
          <dl
            id={panelId}
            className="mt-2 grid min-w-[220px] gap-1.5 rounded-xl border border-savor-border bg-savor-subtle px-3 py-2.5 text-left text-xs text-savor-secondary"
          >
            <div className="flex items-center justify-between gap-4">
              <dt>Food price</dt>
              <dd className="font-semibold text-savor-fg">₹{itemPrice}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="flex items-center gap-1.5">
                <span>Delivery charge</span>
                {pricing.campus_batch && (
                  <span className="rounded-full bg-savor-successBg px-1.5 py-0.5 text-[10px] font-semibold text-savor-successFg">
                    Batch ₹0
                  </span>
                )}
              </dt>
              <dd
                className={`font-semibold ${
                  pricing.campus_batch ? 'text-savor-successFg' : 'text-savor-fg'
                }`}
              >
                {pricing.campus_batch ? (
                  <span>
                    {originalDeliveryFee > 0 ? (
                      <span className="mr-1 text-savor-muted line-through">
                        ₹{originalDeliveryFee}
                      </span>
                    ) : null}
                    ₹0
                  </span>
                ) : (
                  `₹${deliveryFee}`
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt>Platform fee</dt>
              <dd className="font-semibold text-savor-fg">₹{platformFee}</dd>
            </div>
            {totalSavings > 0 && (
              <div className="flex items-center justify-between gap-4 text-savor-successFg">
                <dt>Student Rewards discount</dt>
                <dd className="font-semibold">-₹{totalSavings}</dd>
              </div>
            )}
            <div className="mt-0.5 flex items-center justify-between gap-4 border-t border-savor-border pt-1.5 font-bold text-savor-fg">
              <dt>Final payable</dt>
              <dd>₹{total}</dd>
            </div>
            {pricing.campus_batch && batchSavings > 0 && (
              <div className="mt-1 rounded-lg bg-savor-successBg px-2.5 py-1.5 text-[11px] leading-snug text-savor-successFg">
                <div className="font-semibold tabular-nums">
                  Individual: ₹{individualTotal} vs Batch: ₹{total} (Save ₹{batchSavings})
                </div>
                <p className="mt-0.5 opacity-90">
                  Swiggy Student Rewards waives delivery when riders drop batched meals at your hostel gate.
                </p>
              </div>
            )}
            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium text-savor-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-savor-primary" aria-hidden="true" />
              <span>Live menu &amp; cart via Swiggy MCP</span>
            </div>
          </dl>
        );
      })()}
    </div>
  );
}
