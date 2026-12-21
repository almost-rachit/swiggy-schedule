import React from 'react';

export function Card({
  as: Component = 'div',
  interactive = false,
  className = '',
  children,
  ...props
}) {
  return (
    <Component
      className={`rounded-2xl border border-savor-border bg-savor-surface shadow-savor-card ${
        interactive ? 'savor-card-interactive' : 'savor-card-surface'
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

export function SubtleCard({ as: Component = 'div', className = '', children, ...props }) {
  return (
    <Component
      className={`rounded-xl border border-savor-border bg-savor-subtle ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
