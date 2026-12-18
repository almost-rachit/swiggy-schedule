import React from 'react';

export function Card({ as: Component = 'div', className = '', children, ...props }) {
  return (
    <Component
      className={`rounded-savor border border-savor-border bg-savor-surface shadow-savor-card ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

export function SubtleCard({ as: Component = 'div', className = '', children, ...props }) {
  return (
    <Component
      className={`rounded-savor-sm border border-savor-border bg-savor-subtle ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}
