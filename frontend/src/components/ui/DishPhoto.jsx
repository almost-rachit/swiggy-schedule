import React, { useLayoutEffect, useRef, useState } from 'react';
import { getDishImageUrl } from '../../utils/dishImages.js';

function IllustratedPlateFallback({ label }) {
  return (
    <div
      className="grid h-full w-full place-items-center bg-savor-softBg/70 text-savor-softFg"
      role="img"
      aria-label={label}
    >
      <svg
        viewBox="0 0 64 64"
        className="h-2/3 w-2/3 max-h-16 max-w-16"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="32"
          cy="32"
          r="24"
          fill="var(--savor-surface)"
          stroke="var(--savor-soft-border)"
          strokeWidth="2.5"
        />
        <circle
          cx="32"
          cy="32"
          r="15"
          fill="var(--savor-soft-bg)"
          stroke="var(--savor-primary)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <path
          d="M23 33c2.5-6 15.5-6 18 0"
          stroke="var(--savor-primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="28" cy="27" r="2" fill="var(--savor-veggie-base)" />
        <circle cx="36" cy="27" r="2" fill="var(--savor-veggie-light)" />
      </svg>
    </div>
  );
}

/**
 * Rounded appetizing dish photograph with synchronous cache detection,
 * subtle Savor shimmer while loading, hover zoom (inside `.group`),
 * and an illustrated Savor plate fallback if an image ever fails.
 */
export default function DishPhoto({
  dish = null,
  src = null,
  alt = '',
  className = 'h-16 w-16 rounded-xl',
  imgClassName = '',
  zoomOnHover = true,
  loading = 'eager',
  children = null,
}) {
  const resolvedSrc = src || getDishImageUrl(dish);
  const resolvedAlt =
    alt ||
    (typeof dish === 'object' && dish
      ? dish.name || dish.food_name_snapshot || dish.dishName || 'Meal dish'
      : 'Meal dish');

  const imgRef = useRef(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (!img) {
      setStatus('loading');
      return;
    }
    if (img.complete) {
      setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
    } else {
      setStatus('loading');
    }
  }, [resolvedSrc]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-savor-mutedBg ring-1 ring-inset ring-savor-fg/5 ${
        status === 'loading' ? 'savor-shimmer' : ''
      } ${className}`}
    >
      {status !== 'error' ? (
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={resolvedAlt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`h-full w-full select-none object-cover transition-opacity duration-300 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0'
          } ${zoomOnHover ? 'savor-photo-zoom' : ''} ${imgClassName}`}
        />
      ) : (
        <IllustratedPlateFallback label={resolvedAlt} />
      )}
      {children}
    </div>
  );
}
