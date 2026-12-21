import React, { useEffect, useId, useRef, useState } from 'react';
import { Utensils } from 'lucide-react';

const VEGGIE_CRUMB_OFFSETS = [
  { dx: 11, dy: -9, size: 3.0, tone: 'var(--savor-veggie-base)' },
  { dx: 14, dy: -1, size: 2.4, tone: 'var(--savor-veggie-light)' },
  { dx: 9, dy: 9, size: 2.8, tone: 'var(--savor-veggie-deep)' },
  { dx: -9, dy: -11, size: 2.3, tone: 'var(--savor-veggie-light)' },
  { dx: -12, dy: 4, size: 2.6, tone: 'var(--savor-veggie-base)' },
];

const LINE_CRUMB_OFFSETS = [
  { dx: 10, dy: -8, size: 2.7, tone: 'currentColor' },
  { dx: 13, dy: -1, size: 2.3, tone: 'var(--savor-primary)' },
  { dx: 8, dy: 8, size: 2.5, tone: 'currentColor' },
  { dx: -8, dy: -10, size: 2.2, tone: 'var(--savor-veggie-light)' },
  { dx: -11, dy: 4, size: 2.4, tone: 'currentColor' },
];

const LOGO_CRUMB_OFFSETS = [
  { dx: 16, dy: -11, size: 3.6, tone: 'var(--savor-primary)' },
  { dx: 19, dy: 0, size: 3.0, tone: 'var(--savor-veggie-light)' },
  { dx: 13, dy: 12, size: 3.2, tone: 'var(--savor-fg-inverse)' },
  { dx: -11, dy: -14, size: 2.8, tone: 'var(--savor-veggie-base)' },
  { dx: -15, dy: 6, size: 3.0, tone: 'var(--savor-veggie-light)' },
];

/**
 * Permanently mounted scalloped bite circles per icon variant.
 * Keeping every <circle> mounted and transitioning `r` smoothly down to `0` ensures
 * EVERY regrow transition — including 75% -> 100% (stage 1 -> 0) — animates visibly.
 */
const BITE_PROFILES = {
  carrot: {
    origin: { x: 14, y: 8 },
    circles: [
      { cx: 17.8, cy: 5.8, r: 4.6, fromStage: 1 },
      { cx: 14.5, cy: 4.6, r: 3.5, fromStage: 1 },
      { cx: 15.8, cy: 7.2, r: 6.4, fromStage: 2 },
      { cx: 12.2, cy: 9.8, r: 4.5, fromStage: 2 },
      { cx: 14.6, cy: 7.8, r: 8.4, fromStage: 3 },
      { cx: 10.6, cy: 11.4, r: 5.6, fromStage: 3 },
      { cx: 12.8, cy: 14.2, r: 3.6, fromStage: 3 },
    ],
  },
  pepper: {
    origin: { x: 15, y: 8 },
    circles: [
      { cx: 18.2, cy: 7.8, r: 4.4, fromStage: 1 },
      { cx: 15.6, cy: 6.4, r: 3.2, fromStage: 1 },
      { cx: 17.4, cy: 9.6, r: 6.5, fromStage: 2 },
      { cx: 13.8, cy: 7.4, r: 4.8, fromStage: 2 },
      { cx: 16.2, cy: 10.6, r: 8.4, fromStage: 3 },
      { cx: 12.2, cy: 8.6, r: 5.8, fromStage: 3 },
      { cx: 10.2, cy: 13.4, r: 3.4, fromStage: 3 },
    ],
  },
  logo: {
    origin: { x: 17, y: 7 },
    circles: [
      { cx: 21.2, cy: 4.2, r: 5.6, fromStage: 1 },
      { cx: 17.2, cy: 2.2, r: 4.2, fromStage: 1 },
      { cx: 22.8, cy: 9.0, r: 3.9, fromStage: 1 },
      { cx: 19.6, cy: 6.2, r: 8.4, fromStage: 2 },
      { cx: 14.4, cy: 3.8, r: 6.2, fromStage: 2 },
      { cx: 21.0, cy: 13.4, r: 5.6, fromStage: 2 },
      { cx: 17.6, cy: 7.4, r: 10.8, fromStage: 3 },
      { cx: 11.6, cy: 5.4, r: 8.4, fromStage: 3 },
      { cx: 19.2, cy: 16.2, r: 7.6, fromStage: 3 },
      { cx: 12.4, cy: 12.6, r: 4.4, fromStage: 3 },
    ],
  },
  line: {
    origin: { x: 16, y: 7 },
    circles: [
      { cx: 19.2, cy: 5.6, r: 4.8, fromStage: 1 },
      { cx: 16.2, cy: 3.4, r: 3.8, fromStage: 1 },
      { cx: 20.6, cy: 9.6, r: 3.2, fromStage: 1 },
      { cx: 18.4, cy: 6.8, r: 7.2, fromStage: 2 },
      { cx: 14.6, cy: 4.8, r: 5.4, fromStage: 2 },
      { cx: 19.2, cy: 12.2, r: 4.6, fromStage: 2 },
      { cx: 12.4, cy: 8.8, r: 3.6, fromStage: 2 },
      { cx: 16.6, cy: 7.8, r: 9.6, fromStage: 3 },
      { cx: 11.4, cy: 6.8, r: 7.2, fromStage: 3 },
      { cx: 17.8, cy: 15.4, r: 6.4, fromStage: 3 },
      { cx: 11.6, cy: 13.2, r: 4.4, fromStage: 3 },
    ],
  },
};

function renderVeggieArtwork(variant) {
  if (variant === 'pepper') {
    return (
      <g>
        <path
          d="M12 6.8C12 4.9 13.1 3.6 14.7 3.4"
          stroke="var(--savor-veggie-stem)"
          strokeWidth="2.1"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M8.8 7.6C10.2 6.3 13.8 6.3 15.2 7.6L14 8.8C12.7 8.1 11.3 8.1 10 8.8Z"
          fill="var(--savor-veggie-deep)"
        />
        <path
          d="M7.6 8.2C5.1 8.4 4.2 11.3 4.8 15C5.4 18.4 7.4 20.6 9.8 20.2C10.7 20 11.4 19.6 12 19.1C12.6 19.6 13.3 20 14.2 20.2C16.6 20.6 18.6 18.4 19.2 15C19.8 11.3 18.9 8.4 16.4 8.2C14.8 8.1 13.6 8.6 12 8.6C10.4 8.6 9.2 8.1 7.6 8.2Z"
          fill="var(--savor-veggie-base)"
        />
        <ellipse
          cx="12"
          cy="14.1"
          rx="3.2"
          ry="5.1"
          fill="var(--savor-veggie-light)"
          opacity="0.32"
        />
        <path
          d="M7.8 10.6C7.1 12.2 7.1 14.4 7.7 16.2"
          stroke="var(--savor-veggie-light)"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.65"
          fill="none"
        />
      </g>
    );
  }

  return (
    <g>
      <path
        d="M15.8 7.6C16.2 5.4 17.6 4.1 19.7 3.9M16.2 8C18.3 8.1 19.8 6.9 20.4 5.2M14.7 6.8C13.9 5.1 14.2 3.5 15.6 2.8"
        stroke="var(--savor-veggie-stem)"
        strokeWidth="1.9"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M15.8 7.2C17.4 8.8 17.2 11.4 15.4 13.2L8.4 19.6C7.2 20.6 5.4 20.5 4.5 19.5C3.5 18.5 3.6 16.7 4.7 15.5L11.2 8.4C12.8 6.6 14.5 6 15.8 7.2Z"
        fill="var(--savor-veggie-base)"
      />
      <path
        d="M12.2 9.4L7.4 14.7"
        stroke="var(--savor-veggie-light)"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M13.6 12.1L15.1 13.4M10.4 15L11.9 16.3"
        stroke="var(--savor-veggie-deep)"
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.72"
      />
    </g>
  );
}

function renderLogoArtwork() {
  return (
    <g>
      <rect x="0" y="0" width="24" height="24" rx="7.2" fill="var(--savor-primary)" />
      <g color="var(--savor-fg-inverse)">
        <Utensils
          x={5.2}
          y={5.2}
          width={13.6}
          height={13.6}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      </g>
    </g>
  );
}

export default function BiteableIcon({
  tabKey,
  icon: IconComponent = null,
  veggie = null,
  isLogo = false,
  stage = 0,
  regrowing = false,
  burstKey = 0,
  className = '',
}) {
  const reactId = useId();
  const maskId = `savor-bite-mask-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [bursts, setBursts] = useState([]);
  const [chomping, setChomping] = useState(false);
  const lastBurstRef = useRef(0);
  const timersRef = useRef([]);

  const isVeggie = Boolean(veggie);
  const profileKey = isLogo ? 'logo' : isVeggie ? veggie : 'line';

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!burstKey || burstKey === lastBurstRef.current) return;
    lastBurstRef.current = burstKey;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    setChomping(true);
    const chompTimer = window.setTimeout(() => setChomping(false), 170);
    timersRef.current.push(chompTimer);

    const spec = BITE_PROFILES[profileKey] || BITE_PROFILES.line;
    const id = burstKey;
    const shift = (stage % 3) * 1.4;
    const originX = Math.max(4, Math.min(18, spec.origin.x - shift));
    const originY = Math.max(4, Math.min(16, spec.origin.y + shift * 0.8));

    setBursts((prev) => [...prev.slice(-2), { id, x: originX, y: originY }]);

    const cleanTimer = window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 480);
    timersRef.current.push(cleanTimer);
  }, [burstKey, profileKey, stage]);

  const config = BITE_PROFILES[profileKey] || BITE_PROFILES.line;
  const remainingPct = stage >= 4 ? 0 : Math.max(0, 100 - stage * 25);
  const crumbs = isLogo
    ? LOGO_CRUMB_OFFSETS
    : isVeggie
    ? VEGGIE_CRUMB_OFFSETS
    : LINE_CRUMB_OFFSETS;

  const sizeClass = isLogo
    ? 'savor-bite-wrap--logo'
    : isVeggie
    ? 'savor-bite-wrap--veggie'
    : 'savor-bite-wrap--line';

  return (
    <span
      aria-hidden="true"
      data-bite-icon={tabKey || (isLogo ? 'logo' : veggie || 'icon')}
      data-veggie={veggie || undefined}
      data-mask-id={maskId}
      data-kind={isLogo ? 'logo' : isVeggie ? 'veggie' : 'line'}
      data-bite-stage={stage}
      data-remaining-pct={remainingPct}
      data-regrowing={regrowing ? 'true' : 'false'}
      data-chomp={chomping ? 'true' : 'false'}
      className={`savor-bite-wrap ${sizeClass} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="savor-bite-svg" focusable="false">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            {config.circles.map((circle, i) => (
              <circle
                key={i}
                cx={circle.cx}
                cy={circle.cy}
                r={stage >= circle.fromStage ? circle.r : 0}
                fill="black"
                className="savor-bite-circle"
                style={{ r: `${stage >= circle.fromStage ? circle.r : 0}px` }}
              />
            ))}
            <rect
              x="0"
              y="0"
              width="24"
              height="24"
              fill="black"
              className="savor-bite-full-cover"
              style={{ opacity: stage >= 4 ? 1 : 0 }}
            />
          </mask>
        </defs>
        <g mask={`url(#${maskId})`}>
          {isLogo ? (
            renderLogoArtwork()
          ) : isVeggie ? (
            renderVeggieArtwork(veggie)
          ) : IconComponent ? (
            <IconComponent
              x={0}
              y={0}
              width={24}
              height={24}
              strokeWidth={2}
              aria-hidden="true"
            />
          ) : null}
        </g>
      </svg>

      {bursts.map((burst) =>
        crumbs.map((crumb, idx) => (
          <span
            key={`${burst.id}-${idx}`}
            className="savor-bite-crumb"
            style={{
              left: `${(burst.x / 24) * 100}%`,
              top: `${(burst.y / 24) * 100}%`,
              width: `${crumb.size}px`,
              height: `${crumb.size}px`,
              marginLeft: `${-crumb.size / 2}px`,
              marginTop: `${-crumb.size / 2}px`,
              backgroundColor: crumb.tone,
              '--dx': `${crumb.dx + (idx % 2 === 0 ? 1 : -1)}px`,
              '--dy': `${crumb.dy}px`,
            }}
          />
        ))
      )}
    </span>
  );
}
