import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { DEMO_DELIVERY_LOCATIONS } from '../../utils/constants.js';

export default function DeliveryLocation({
  label = 'Deliver to',
  address = DEMO_DELIVERY_LOCATIONS[0],
  onSelectAddress,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);

    const activeIdx = Math.max(0, DEMO_DELIVERY_LOCATIONS.indexOf(address));
    const timer = window.setTimeout(() => {
      optionRefs.current[activeIdx]?.focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, address]);

  function handleListKeyDown(e, index) {
    const count = DEMO_DELIVERY_LOCATIONS.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      optionRefs.current[(index + 1) % count]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      optionRefs.current[(index - 1 + count) % count]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      optionRefs.current[count - 1]?.focus();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Select delivery address"
        className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-savor-mutedBg sm:gap-2 sm:px-2.5"
      >
        <MapPin className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />
        <span className="grid gap-0.5 leading-tight">
          <small className="text-xs font-medium text-savor-muted">
            {label}
          </small>
          <strong className="flex items-center gap-1 text-xs font-semibold text-savor-fg">
            <span className="max-w-[105px] truncate min-[430px]:max-w-[150px] sm:max-w-[220px]">
              {address}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-savor-muted transition-transform ${
                open ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </strong>
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Saved delivery addresses"
          className="savor-popover-in absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-savor-border bg-savor-surface p-1.5 shadow-savor-popover"
        >
          <div className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
            Saved Addresses
          </div>
          {DEMO_DELIVERY_LOCATIONS.map((loc, idx) => {
            const active = loc === address;
            return (
              <button
                key={loc}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={active}
                onKeyDown={(e) => handleListKeyDown(e, idx)}
                onClick={() => {
                  if (onSelectAddress) onSelectAddress(loc);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-savor-activeBg text-savor-activeFg'
                    : 'text-savor-fg hover:bg-savor-subtle'
                }`}
              >
                <span className="truncate">{loc}</span>
                {active && <Check className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
