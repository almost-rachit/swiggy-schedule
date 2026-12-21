import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({
  open,
  onClose,
  titleId,
  disabled = false,
  maxWidthClass = 'max-w-md',
  children,
}) {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const dialogEl = dialogRef.current;

    // Move focus to first focusable control inside dialog
    const focusTimer = window.setTimeout(() => {
      if (!dialogEl) return;
      const focusables = dialogEl.querySelectorAll(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogEl.focus();
      }
    }, 0);

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !disabled && onClose) {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogEl) {
        const focusables = Array.from(dialogEl.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (el) => el.offsetParent !== null
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, disabled, onClose]);

  if (!open) return null;

  return (
    <div
      className="savor-backdrop-in fixed inset-0 z-50 flex items-center justify-center px-4 backdrop-blur-[3px]"
      onClick={() => {
        if (!disabled && onClose) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className={`savor-modal-in relative max-h-[calc(100vh-32px)] w-full overflow-y-auto ${maxWidthClass} rounded-2xl border border-savor-border bg-savor-surface p-5 shadow-savor-modal sm:p-6`}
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
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg disabled:opacity-50"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
