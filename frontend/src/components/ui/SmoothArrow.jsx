import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const SIZE_MAP = {
  xs: 'h-[13px] w-[13px]',
  sm: 'h-[15px] w-[15px]',
  md: 'h-[17px] w-[17px]',
};

/**
 * Crisp, reusable animated SVG arrow/chevron primitive.
 * Inside an interactive parent with `.group`, smoothly glides on hover/focus-visible
 * while respecting prefers-reduced-motion.
 */
export default function SmoothArrow({
  direction = 'right',
  variant = 'arrow',
  size = 'sm',
  className = '',
}) {
  const isLeft = direction === 'left';
  const Icon =
    variant === 'chevron'
      ? isLeft
        ? ChevronLeft
        : ChevronRight
      : isLeft
      ? ArrowLeft
      : ArrowRight;

  const sizeClass = SIZE_MAP[size] || SIZE_MAP.sm;
  const glideClass = isLeft
    ? 'group-hover:-translate-x-1 group-focus-visible:-translate-x-1'
    : 'group-hover:translate-x-1 group-focus-visible:translate-x-1';

  return (
    <Icon
      strokeWidth={1.9}
      aria-hidden="true"
      className={`inline-block shrink-0 align-middle transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none ${glideClass} ${sizeClass} ${className}`}
    />
  );
}
