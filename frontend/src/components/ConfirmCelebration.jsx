import React from 'react';
import { Check } from 'lucide-react';

const SPARKS = [
  { sx: '-28px', sy: '-24px', size: '6px', color: 'bg-savor-successFg', delay: '0ms' },
  { sx: '28px', sy: '-22px', size: '6px', color: 'bg-savor-primary', delay: '20ms' },
  { sx: '-34px', sy: '6px', size: '5px', color: 'bg-savor-softBorder', delay: '40ms' },
  { sx: '34px', sy: '8px', size: '5px', color: 'bg-savor-successFg', delay: '30ms' },
  { sx: '-12px', sy: '28px', size: '5px', color: 'bg-savor-primary', delay: '50ms' },
  { sx: '14px', sy: '-32px', size: '5px', color: 'bg-savor-softFg', delay: '10ms' },
];

/**
 * Lightweight checkmark pop + radiating sparkle burst rendered strictly
 * with Savor CSS tokens (respects prefers-reduced-motion).
 */
export default function ConfirmCelebration({ triggerKey = 0, label = 'All set!' }) {
  if (!triggerKey) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      data-testid="confirm-celebration"
      className="savor-celebrate-overlay absolute inset-0 z-40 grid place-items-center"
    >
      <div className="savor-celebrate-badge relative flex items-center gap-2 rounded-full border border-savor-successBorder bg-savor-surface px-4 py-2 text-sm font-bold text-savor-successFg shadow-savor-popover">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-savor-successBg text-savor-successFg">
          <Check className="h-4 w-4 stroke-[2.5]" />
        </span>
        <span>{label}</span>

        {SPARKS.map((sp, idx) => (
          <span
            key={idx}
            className={`savor-celebrate-spark ${sp.color}`}
            style={{
              width: sp.size,
              height: sp.size,
              left: '50%',
              top: '50%',
              marginLeft: '-3px',
              marginTop: '-3px',
              '--sx': sp.sx,
              '--sy': sp.sy,
              animationDelay: sp.delay,
            }}
          />
        ))}
      </div>
    </div>
  );
}
