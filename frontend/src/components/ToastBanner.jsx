import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';

const VARIANT_CONFIG = {
  success: {
    container: 'border-savor-successBorder bg-savor-successBg text-savor-successFg',
    icon: CheckCircle2,
    iconClass: 'text-savor-successFg',
    role: 'status',
  },
  info: {
    container: 'border-savor-infoBorder bg-savor-infoBg text-savor-infoFg',
    icon: Info,
    iconClass: 'text-savor-infoFg',
    role: 'status',
  },
  warning: {
    container: 'border-savor-warningBorder bg-savor-warningBg text-savor-warningFg',
    icon: AlertTriangle,
    iconClass: 'text-savor-warningFg',
    role: 'alert',
  },
  error: {
    container: 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg',
    icon: XCircle,
    iconClass: 'text-savor-errorFg',
    role: 'alert',
  },
};

export default function ToastBanner() {
  const { toast, dismissToast } = useMealPlanner();
  if (!toast) return null;

  const variant = VARIANT_CONFIG[toast.type] || VARIANT_CONFIG.success;
  const Icon = variant.icon;

  return (
    <div
      role={variant.role}
      aria-live={variant.role === 'alert' ? 'assertive' : 'polite'}
      className={`fixed bottom-16 right-4 z-[60] flex max-w-sm items-center gap-2.5 rounded-savor border px-4 py-3 text-xs font-semibold shadow-savor-popover lg:bottom-6 ${variant.container}`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${variant.iconClass}`} aria-hidden="true" />
      <span className="flex-1 leading-snug">{toast.message}</span>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="rounded-savor-sm p-1 text-current/70 transition-colors hover:bg-savor-fg/10 hover:text-current"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
