import React from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-savor-primary text-savor-inverse hover:bg-savor-primaryHover shadow-sm border border-transparent',
  secondary:
    'border border-savor-border bg-savor-surface text-savor-fg hover:bg-savor-mutedBg',
  ghost:
    'border border-transparent bg-transparent text-savor-secondary hover:bg-savor-mutedBg hover:text-savor-fg',
  destructive:
    'border border-savor-errorBorder bg-savor-surface text-savor-errorFg hover:bg-savor-errorBg',
  destructiveSolid:
    'border border-transparent bg-savor-errorSolid text-savor-inverse hover:bg-savor-errorSolidHover shadow-sm',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs rounded-savor-sm gap-1.5',
  md: 'h-9 px-4 text-xs rounded-savor-sm gap-1.5',
  lg: 'h-10 px-5 text-sm rounded-savor-sm gap-2',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className = '',
} = {}) {
  return [
    'inline-flex shrink-0 items-center justify-center font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 active:scale-[0.985]',
    'disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    SIZE_CLASSES[size] || SIZE_CLASSES.md,
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
