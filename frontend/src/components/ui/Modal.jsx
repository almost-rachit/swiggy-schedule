import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  open,
  onClose,
  titleId,
  disabled = false,
  maxWidthClass = 'max-w-md',
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !disabled && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, disabled, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-savor-fg/40 px-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!disabled && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full ${maxWidthClass} rounded-savor-lg border border-savor-border bg-savor-surface p-6 shadow-savor-modal`}
      >
        {children}
      </div>
    </div>
  );
}

export function ModalCloseButton({ onClick, disabled = false, label = 'Close modal' }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg disabled:opacity-50"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
