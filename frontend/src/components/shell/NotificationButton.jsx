import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { formatFriendlyDate } from '../../utils/istDate.js';
import DishPhoto from '../ui/DishPhoto.jsx';
import Button from '../ui/Button.jsx';

function formatShortRelativeTime(iso) {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

function humanizeNotification(notif) {
  const rawTitle = String(notif.title || '').trim();
  const rawMsg = String(notif.message || '').trim();

  // Strip raw ISO dates (YYYY-MM-DD) & verbose holiday/reminder sentences
  const isoMatch = rawMsg.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  const friendlyDate = isoMatch ? formatFriendlyDate(isoMatch[1]) : null;

  if (notif.category === 'holiday') {
    const cleanHoliday = rawTitle
      .replace(/^Holiday Ahead:\s*/i, '')
      .replace(/^Holiday:\s*/i, '')
      .trim();
    const quotedSched = rawMsg.match(/"([^"]+)"/)?.[1];
    return {
      title: friendlyDate ? `${cleanHoliday} · ${friendlyDate}` : cleanHoliday || 'Holiday ahead',
      subtitle: quotedSched ? `${quotedSched} scheduled · Skip?` : 'Scheduled meal · Skip?',
      actionLabel: 'Skip day',
    };
  }

  if (notif.category === 'price_alert') {
    return {
      title: rawTitle.replace(/^Price Drift Detected$/i, 'Price updated'),
      subtitle: rawMsg.replace(/Past confirmed orders are unchanged\.?/i, '').trim().slice(0, 48),
      actionLabel: 'View',
    };
  }

  if (notif.category === 'unavailable') {
    return {
      title: rawTitle.replace(/^Scheduled Dish Unavailable$/i, 'Dish sold out'),
      subtitle: rawMsg.replace(/Edit the schedule to pick a replacement\.?/i, 'Pick a quick swap.').trim().slice(0, 48),
      actionLabel: 'Swap',
    };
  }

  const conciseTitle = rawTitle.replace(/^Confirmation Reminder$/i, 'Meal ready to confirm');
  const conciseSubtitle = rawMsg
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (m) => formatFriendlyDate(m))
    .slice(0, 52);

  return {
    title: conciseTitle,
    subtitle: conciseSubtitle,
    actionLabel: notif.action_label === 'Review Calendar' ? 'View' : (notif.action_label || 'View'),
  };
}

function SteamingBowlIllustration() {
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 64 64"
      fill="none"
      className="mx-auto text-savor-primary"
      aria-hidden="true"
    >
      <path
        d="M22 18c0-3 2.5-4 2.5-7M32 16c0-3 2.5-4 2.5-7M42 18c0-3 2.5-4 2.5-7"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M12 28h40c0 12.5-8.5 22-20 22S12 40.5 12 28Z"
        fill="var(--savor-soft-bg)"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M22 54h20"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="26" cy="36" r="2.2" fill="currentColor" opacity="0.55" />
      <circle cx="35" cy="39" r="2.8" fill="var(--savor-veg)" opacity="0.7" />
      <circle cx="40" cy="34" r="2" fill="currentColor" opacity="0.45" />
    </svg>
  );
}

function CategoryThumb({ category, dish }) {
  if (dish) {
    return <DishPhoto dish={dish} className="h-10 w-10 rounded-xl" />;
  }
  if (category === 'budget') {
    return (
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-savor-warningBorder bg-savor-warningBg text-savor-warningFg">
        <Wallet className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }
  if (category === 'holiday') {
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-infoBg text-savor-infoFg">
        <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
    );
  }
  if (category === 'price_alert' || category === 'unavailable' || category === 'missed') {
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-warningBg text-savor-warningFg">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-activeBg text-savor-primary">
      <Clock className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

export default function NotificationButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    notifications,
    unreadNotificationsCount,
    notificationsLoading,
    refreshNotifications,
    confirmOrder,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    confirmations,
  } = useMealPlanner();

  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [busyId, setBusyId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const pendingConfirmationsCount = confirmations.filter(
    (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
  ).length;

  const badgeCount = unreadNotificationsCount;

  const syncOnFocus = useCallback(() => {
    if (document.visibilityState === 'visible') {
      refreshNotifications();
    }
  }, [refreshNotifications]);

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
        className="relative grid h-11 w-11 place-items-center rounded-xl border border-savor-border bg-savor-surface text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg md:h-10 md:w-10 md:rounded-full md:border-transparent md:bg-transparent"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full border-2 border-savor-surface bg-savor-primary px-1 text-xs font-bold leading-none tabular-nums text-savor-inverse">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {open && (() => {
        const sheetContent = (
        <>
          {/* Mobile Dim Backdrop (< 768px) */}
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="savor-backdrop-in fixed inset-0 z-[110] backdrop-blur-[2px] md:hidden"
          />
          <div
            role="dialog"
            aria-label="Notification center"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            className="savor-modal-in fixed inset-x-0 bottom-0 z-[120] flex max-h-[82dvh] flex-col overflow-hidden rounded-t-3xl border border-savor-border bg-savor-surface shadow-savor-modal md:inset-x-auto md:bottom-auto md:right-0 md:top-11 md:max-h-[min(520px,calc(100vh-88px))] md:w-[372px] md:rounded-2xl md:shadow-savor-popover md:absolute"
          >
            {/* Mobile Drag Handle */}
            <div
              aria-hidden="true"
              className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-savor-borderStrong md:hidden"
            />
            {/* Clean Header */}
            <div className="flex items-center justify-between gap-2 border-b border-savor-border px-4 py-3">
              <h2 className="text-sm font-bold text-savor-fg">Notifications</h2>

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
                  Clear all
                </Button>
              )}
              <Link
                to="/notifications/preferences"
                aria-label="Notification preferences"
                title="Alert settings"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Pending Meals Strip */}
          {pendingConfirmationsCount > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-savor-border bg-savor-softBg px-4 py-2 text-xs">
              <span className="font-semibold text-savor-softFg tabular-nums">
                {pendingConfirmationsCount} meal
                {pendingConfirmationsCount === 1 ? '' : 's'} waiting
              </span>
              <Link
                to="/confirmations"
                onClick={() => setOpen(false)}
                className="rounded-full bg-savor-surface px-2.5 py-0.5 text-xs font-bold text-savor-primary shadow-savor-sm transition-colors hover:bg-savor-subtle"
              >
                Review
              </Link>
            </div>
          )}

          {/* Visual-First Notification Feed */}
          <div className="flex-1 overflow-y-auto divide-y divide-savor-border">
            {notificationsLoading && notifications.length === 0 ? (
              <div className="space-y-2.5 p-4">
                <div className="h-14 rounded-xl bg-savor-mutedBg savor-shimmer" />
                <div className="h-14 rounded-xl bg-savor-mutedBg savor-shimmer" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-6 py-9 text-center">
                <SteamingBowlIllustration />
                <div className="mt-2.5 text-sm font-bold text-savor-fg">
                  All caught up
                </div>
                <p className="mt-1 text-xs text-savor-muted">
                  Meal nudges and holiday skips land here.
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const isUnread = !notif.is_read;
                const copy = humanizeNotification(notif);
                const linkedOcc = notif.scheduled_order_id
                  ? confirmations.find((c) => c.id === notif.scheduled_order_id)
                  : null;
                const dish = linkedOcc?.food_item || null;

                return (
                  <article
                    key={notif.id}
                    className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-savor-subtle ${
                      isUnread ? 'bg-savor-surface' : 'bg-savor-subtle/50'
                    }`}
                  >
                    <CategoryThumb category={notif.category} dish={dish} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <h3 className="truncate text-xs font-bold text-savor-fg">
                            {copy.title}
                          </h3>
                          {isUnread && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-savor-primary"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-savor-muted tabular-nums">
                          {formatShortRelativeTime(notif.created_at)}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-savor-secondary">
                          {copy.subtitle}
                        </p>

                        <div className="flex shrink-0 items-center gap-1">
                          {notif.category === 'reminder' &&
                            notif.occurrence_id &&
                            confirmOrder && (
                              <button
                                type="button"
                                disabled={busyId === notif.id}
                                onClick={async () => {
                                  setBusyId(notif.id);
                                  try {
                                    await confirmOrder(notif.occurrence_id);
                                    await markNotificationRead(notif.id).catch(() => {});
                                  } finally {
                                    setBusyId(null);
                                  }
                                }}
                                className="rounded-full bg-savor-primary px-2.5 py-0.5 text-[11px] font-semibold text-savor-inverse transition-opacity hover:opacity-90 disabled:opacity-50"
                              >
                                Confirm
                              </button>
                            )}
                          {notif.action_url && !(notif.category === 'reminder' && notif.occurrence_id) && (
                            <button
                              type="button"
                              onClick={() => handleActionClick(notif)}
                              className="rounded-full border border-savor-border bg-savor-surface px-2.5 py-0.5 text-[11px] font-semibold text-savor-primary transition-colors hover:border-savor-softBorder hover:bg-savor-softBg"
                            >
                              {copy.actionLabel}
                            </button>
                          )}
                          <button
                            type="button"
                            title="Dismiss"
                            aria-label={`Dismiss ${copy.title}`}
                            disabled={busyId === notif.id}
                            onClick={() => handleDismiss(notif.id)}
                            className="grid h-6 w-6 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-errorBg hover:text-savor-errorFg disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
        </>
        );
        return isMobile && typeof document !== 'undefined'
          ? createPortal(sheetContent, document.body)
          : sheetContent;
      })()}
    </div>
  );
}
