import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { DEMO_DELIVERY_LOCATIONS } from '../../utils/constants.js';

export default function DeliveryLocation({
  label = 'DELIVERY ADDRESS (DEMO)',
  address = DEMO_DELIVERY_LOCATIONS[0],
  onSelectAddress,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Select delivery address"
        className="flex items-center gap-2 rounded-savor-sm px-2.5 py-1.5 text-left transition-colors hover:bg-savor-mutedBg"
      >
        <MapPin className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />
        <span className="grid gap-0.5 leading-tight">
          <small className="text-[11px] font-semibold uppercase tracking-wider text-savor-muted">
            {label}
          </small>
          <strong className="flex items-center gap-1 text-xs font-semibold text-savor-fg">
            <span className="max-w-[160px] truncate sm:max-w-[220px]">{address}</span>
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
          aria-label="Demo delivery locations"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-savor border border-savor-border bg-savor-surface p-1.5 shadow-savor-popover"
        >
          <div className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
            Demo Delivery Locations
          </div>
          {DEMO_DELIVERY_LOCATIONS.map((loc) => {
            const active = loc === address;
            return (
              <button
                key={loc}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  if (onSelectAddress) onSelectAddress(loc);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-savor-sm px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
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
