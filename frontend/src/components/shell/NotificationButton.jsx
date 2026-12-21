import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  Clock,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { formatIstDateTime } from '../../utils/istDate.js';
import Button from '../ui/Button.jsx';
import { Badge } from '../ui/Badge.jsx';

const CATEGORY_META = {
  reminder: { label: 'Reminder', tone: 'primary', icon: Clock },
  missed: { label: 'Missed', tone: 'error', icon: AlertTriangle },
  price_alert: { label: 'Price Alert', tone: 'warning', icon: AlertTriangle },
  unavailable: { label: 'Unavailable', tone: 'warning', icon: AlertTriangle },
  holiday: { label: 'Holiday', tone: 'info', icon: CalendarClock },
  system: { label: 'System', tone: 'neutral', icon: Sparkles },
};

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function NotificationButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    notifications,
    unreadNotificationsCount,
    notificationsLoading,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    confirmations,
  } = useMealPlanner();

  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const pendingConfirmationsCount = confirmations.filter(
    (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
  ).length;

  const badgeCount = unreadNotificationsCount;

  const syncOnFocus = useCallback(() => {
    if (document.visibilityState === 'visible') {
      refreshNotifications();
    }
  }, [refreshNotifications]);

  // Lightweight focus sync + 60s poll when tab is active
  useEffect(() => {
    window.addEventListener('focus', syncOnFocus);
    const timer = window.setInterval(syncOnFocus, 60000);
    return () => {
      window.removeEventListener('focus', syncOnFocus);
      window.clearInterval(timer);
    };
  }, [syncOnFocus]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return undefined;
    refreshNotifications();

    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, refreshNotifications]);

  async function handleMarkRead(id) {
    if (busyId) return;
    setBusyId(id);
    try {
      await markNotificationRead(id);
    } finally {
      setBusyId('');
    }
  }

  async function handleDismiss(id) {
    if (busyId) return;
    setBusyId(id);
    try {
      await dismissNotification(id);
    } finally {
      setBusyId('');
    }
  }

  async function handleMarkAll() {
    if (markingAll || unreadNotificationsCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
    } finally {
      setMarkingAll(false);
    }
  }

  function handleActionClick(notification) {
    if (!notification.is_read) {
      markNotificationRead(notification.id).catch(() => {});
    }
    setOpen(false);
    navigate(notification.action_url || '/confirmations');
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          badgeCount > 0
            ? `Notifications (${badgeCount} unread)`
            : 'Notifications'
        }
        className="relative grid h-10 w-10 place-items-center rounded-full text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full border-2 border-savor-surface bg-savor-primary px-1 text-xs font-bold leading-none tabular-nums text-savor-inverse">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="savor-popover-in fixed inset-x-3 top-[68px] z-50 flex max-h-[min(560px,calc(100vh-88px))] flex-col overflow-hidden rounded-savor border border-savor-border bg-savor-surface shadow-savor-popover sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[390px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-savor-border px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-savor-fg">Notifications</h2>
              {unreadNotificationsCount > 0 && (
                <Badge tone="primary" className="tabular-nums">
                  {unreadNotificationsCount} unread
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadNotificationsCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={markingAll}
                  onClick={handleMarkAll}
                  className="px-2 text-xs"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark all read
                </Button>
              )}
              <Link
                to="/notifications/preferences"
                aria-label="Notification preferences"
                title="Notification preferences"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-savor-sm text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-savor-sm text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Pending Confirmations Quick Strip */}
          {pendingConfirmationsCount > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-savor-border bg-savor-subtle px-4 py-2.5 text-xs">
              <span className="font-semibold text-savor-fg tabular-nums">
                {pendingConfirmationsCount} meal
                {pendingConfirmationsCount === 1 ? '' : 's'} awaiting confirmation
              </span>
              <Link
                to="/confirmations"
                onClick={() => setOpen(false)}
                className="font-bold text-savor-primary hover:underline"
              >
                Review now →
              </Link>
            </div>
          )}

          {/* Notification Feed */}
          <div className="flex-1 overflow-y-auto divide-y divide-savor-border">
            {notificationsLoading && notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-savor-secondary">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell
                  className="mx-auto h-7 w-7 text-savor-muted"
                  aria-hidden="true"
                />
                <div className="mt-2 text-sm font-semibold text-savor-fg">
                  You&apos;re all caught up
                </div>
                <p className="mt-1 text-xs text-savor-secondary">
                  Confirmation reminders, price-drift alerts, and holiday notices will appear here.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const meta = CATEGORY_META[notif.category] || CATEGORY_META.system;
                const Icon = meta.icon;
                const isUnread = !notif.is_read;

                return (
                  <article
                    key={notif.id}
                    className={`p-3.5 transition-colors ${
                      isUnread ? 'bg-savor-activeBg/25' : 'bg-savor-surface'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-savor-sm ${
                          isUnread
                            ? 'bg-savor-activeBg text-savor-primary'
                            : 'bg-savor-mutedBg text-savor-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <span className="text-xs text-savor-muted tabular-nums">
                            {formatRelativeTime(notif.created_at)}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-bold text-savor-fg">
                            {notif.title}
                          </h3>
                          {isUnread && (
                            <span
                              className="mt-1 h-2 w-2 shrink-0 rounded-full bg-savor-primary"
                              aria-label="Unread"
                            />
                          )}
                        </div>

                        <p className="text-xs leading-relaxed text-savor-secondary">
                          {notif.message}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span
                            title={`${formatIstDateTime(notif.created_at)} IST`}
                            className="text-xs text-savor-muted tabular-nums"
                          >
                            {formatRelativeTime(notif.created_at)}
                          </span>

                          <div className="flex items-center gap-1">
                            {notif.action_url && (
                              <button
                                type="button"
                                onClick={() => handleActionClick(notif)}
                                className="rounded-savor-sm px-2 py-1 text-xs font-bold text-savor-primary hover:bg-savor-activeBg"
                              >
                                {notif.action_label || 'Open'}
                              </button>
                            )}
                            {isUnread && (
                              <button
                                type="button"
                                title="Mark as read"
                                aria-label={`Mark "${notif.title}" as read`}
                                disabled={busyId === notif.id}
                                onClick={() => handleMarkRead(notif.id)}
                                className="grid h-8 w-8 place-items-center rounded-savor-sm text-savor-secondary hover:bg-savor-mutedBg hover:text-savor-fg disabled:opacity-50"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Dismiss"
                              aria-label={`Dismiss "${notif.title}"`}
                              disabled={busyId === notif.id}
                              onClick={() => handleDismiss(notif.id)}
                              className="grid h-8 w-8 place-items-center rounded-savor-sm text-savor-secondary hover:bg-savor-errorBg hover:text-savor-errorFg disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-savor-border bg-savor-subtle px-4 py-2.5 text-xs">
            <Link
              to="/notifications/preferences"
              onClick={() => setOpen(false)}
              className="font-semibold text-savor-secondary hover:text-savor-fg"
            >
              Notification Settings
            </Link>
            <Link
              to="/confirmations"
              onClick={() => setOpen(false)}
              className="font-semibold text-savor-primary hover:underline"
            >
              Order Confirmations →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
