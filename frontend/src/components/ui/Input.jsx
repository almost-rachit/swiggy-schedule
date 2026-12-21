import React from 'react';

export function FieldLabel({ htmlFor, children, className = '' }) {
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-1.5 block text-xs font-semibold uppercase tracking-wide text-savor-secondary ${className}`}
    >
      {children}
    </label>
  );
}

export function TextInput({
  id,
  error = false,
  className = '',
  ...props
}) {
  return (
    <input
      id={id}
      aria-invalid={error ? true : undefined}
      className={`h-10 w-full rounded-savor-sm border bg-savor-surface px-3.5 text-sm text-savor-fg placeholder:text-savor-muted transition-colors focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20 disabled:cursor-not-allowed disabled:bg-savor-subtle disabled:text-savor-muted ${
        error ? 'border-savor-errorSolid' : 'border-savor-input'
      } ${className}`}
      {...props}
    />
  );
}

export function SelectInput({
  id,
  error = false,
  className = '',
  children,
  ...props
}) {
  return (
    <select
      id={id}
      aria-invalid={error ? true : undefined}
      className={`h-10 w-full rounded-savor-sm border bg-savor-surface px-3 text-sm text-savor-fg transition-colors focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20 disabled:cursor-not-allowed disabled:bg-savor-subtle ${
        error ? 'border-savor-errorSolid' : 'border-savor-input'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
