import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';

const VARIANT_CONFIG = {
  success: {
    container: 'border-savor-successBorder bg-savor-successBg text-savor-successFg',
    icon: CheckCircle2,
    iconClass: 'text-savor-successFg',
    barClass: 'bg-savor-successFg',
    role: 'status',
  },
  info: {
    container: 'border-savor-infoBorder bg-savor-infoBg text-savor-infoFg',
    icon: Info,
    iconClass: 'text-savor-infoFg',
    barClass: 'bg-savor-infoFg',
    role: 'status',
  },
  warning: {
    container: 'border-savor-warningBorder bg-savor-warningBg text-savor-warningFg',
    icon: AlertTriangle,
    iconClass: 'text-savor-warningFg',
    barClass: 'bg-savor-warningFg',
    role: 'alert',
  },
  error: {
    container: 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg',
    icon: XCircle,
    iconClass: 'text-savor-errorFg',
    barClass: 'bg-savor-errorFg',
    role: 'alert',
  },
};

export default function ToastBanner() {
  const { toast, dismissToast } = useMealPlanner();
  if (!toast) return null;

  const variant = VARIANT_CONFIG[toast.type] || VARIANT_CONFIG.success;
  const Icon = variant.icon;
  const durationMs = toast.durationMs || 3500;

  async function handleActionClick() {
    const fn = toast.action?.onClick;
    dismissToast();
    if (fn) {
      try {
        await fn();
      } catch {
        // Error toast will be triggered by context action handler if needed
      }
    }
  }

  return (
    <div
      key={toast.id}
      role={variant.role}
      aria-live={variant.role === 'alert' ? 'assertive' : 'polite'}
      className={`savor-toast-in fixed inset-x-4 bottom-20 z-[60] flex max-w-sm items-center gap-2.5 overflow-hidden rounded-2xl border px-4 py-3 text-xs font-semibold shadow-savor-popover min-[761px]:bottom-6 min-[761px]:left-auto min-[761px]:right-6 ${variant.container}`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${variant.iconClass}`} aria-hidden="true" />
      <span className="flex-1 leading-snug">{toast.message}</span>
      {toast.action?.label && (
        <button
          type="button"
          onClick={handleActionClick}
          className="shrink-0 rounded-xl border border-current px-2.5 py-1 text-xs font-bold transition-colors hover:bg-savor-surface"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="rounded-xl p-1 text-current opacity-75 transition-opacity hover:opacity-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>

      {/* Subtle auto-dismiss countdown progress */}
      <span
        aria-hidden="true"
        style={{ animationDuration: `${durationMs}ms` }}
        className={`savor-toast-progress absolute bottom-0 left-0 right-0 h-0.5 opacity-45 ${variant.barClass}`}
      />
    </div>
  );
}
