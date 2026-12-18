import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Check,
  Clock,
  RefreshCw,
  ShieldAlert,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../../context/MealPlannerContext.jsx';
import { formatIstDateTime } from '../../utils/istDate.js';
import {
  fetchAutomationStatus,
  fetchNotifications,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../../services/automationService.js';
import Button from '../ui/Button.jsx';
import { StatusBadge } from '../ui/Badge.jsx';

export default function NotificationButton({ unreadCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    confirmations,
    confirmationsLoading,
    confirmationsError,
    refreshConfirmations,
    confirmOrder,
    skipOrder,
  } = useMealPlanner();

  const [open, setOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState(null);
  const [scheduledReminders, setScheduledReminders] = useState([]);
  const [pushLoading, setPushLoading] = useState(false);
  const [busyOccurrenceId, setBusyOccurrenceId] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [permissionState, setPermissionState] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  const containerRef = useRef(null);
  const fetchingRef = useRef(false);

  const loadDropdownData = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      if (typeof Notification !== 'undefined') {
        setPermissionState(Notification.permission);
      }
      const [, autoData, notifData] = await Promise.all([
        refreshConfirmations(),
        fetchAutomationStatus().catch(() => null),
        fetchNotifications().catch(() => null),
      ]);
      if (autoData) {
        setPushStatus(autoData.push || null);
      }
      if (notifData?.notifications) {
        setScheduledReminders(notifData.notifications);
      }
    } finally {
      fetchingRef.current = false;
    }
  }, [refreshConfirmations]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return undefined;
    loadDropdownData();

    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, loadDropdownData]);

  const pendingItems = confirmations.filter(
    (c) => c.status === 'pending_confirmation' || c.status === 'unavailable'
  );
  const recentNotifications = confirmations
    .filter((c) => ['confirmed', 'skipped', 'expired'].includes(c.status))
    .slice(0, 3);
  const upcomingReminders = scheduledReminders
    .filter((n) => n.status === 'pending' || n.status === 'sent')
    .slice(0, 3);

  const badgeCount = pendingItems.length > 0 ? pendingItems.length : unreadCount;

  const handleSelectOccurrence = (occurrenceId) => {
    setOpen(false);
    navigate(
      occurrenceId
        ? `/confirmations?occurrenceId=${encodeURIComponent(occurrenceId)}`
        : '/confirmations'
    );
  };

  const handleConfirm = async (occurrenceId) => {
    if (busyOccurrenceId) return;
    setBusyOccurrenceId(occurrenceId);
    setFeedback(null);
    try {
      const res = await confirmOrder(occurrenceId);
      setFeedback({
        type: 'success',
        text: res?.message || 'Simulated meal order confirmed.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not confirm order.' });
    } finally {
      setBusyOccurrenceId('');
    }
  };

  const handleSkip = async (occurrenceId) => {
    if (busyOccurrenceId) return;
    setBusyOccurrenceId(occurrenceId);
    setFeedback(null);
    try {
      const res = await skipOrder(occurrenceId);
      setFeedback({
        type: 'success',
        text: res?.message || 'Meal skipped. No order placed.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not skip meal.' });
    } finally {
      setBusyOccurrenceId('');
    }
  };

  const handleTogglePush = async () => {
    if (pushLoading) return;
    setPushLoading(true);
    setFeedback(null);
    try {
      if (pushStatus?.enabled) {
        await unsubscribeBrowserPush();
        setFeedback({ type: 'success', text: 'Web Push notifications disabled.' });
      } else {
        await subscribeBrowserPush();
        setFeedback({ type: 'success', text: 'Web Push notifications enabled on this device.' });
      }
      if (typeof Notification !== 'undefined') {
        setPermissionState(Notification.permission);
      }
      const autoData = await fetchAutomationStatus().catch(() => null);
      if (autoData) setPushStatus(autoData.push || null);
    } catch (err) {
      if (typeof Notification !== 'undefined') {
        setPermissionState(Notification.permission);
      }
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setPushLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          badgeCount > 0
            ? `Notifications (${badgeCount} pending)`
            : 'Notifications and push settings'
        }
        className="relative grid h-9 w-9 place-items-center rounded-full text-savor-secondary transition-colors hover:bg-savor-mutedBg hover:text-savor-fg"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-[20px] place-items-center rounded-full border-2 border-savor-surface bg-savor-primary px-1 text-[10px] font-bold leading-none tabular-nums text-savor-inverse">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      <div
        role="dialog"
        aria-label="Notifications and meal confirmations"
        aria-hidden={!open}
        className={`fixed right-3 top-[62px] z-50 w-[calc(100vw-24px)] max-w-[390px] origin-top-right overflow-hidden rounded-savor-lg border border-savor-border bg-savor-surface shadow-savor-popover transition-all duration-200 ease-out min-[761px]:absolute min-[761px]:right-0 min-[761px]:top-[46px] min-[761px]:w-[380px] ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1.5 scale-95 opacity-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-savor-border px-4 py-3">
          <div>
            <div className="text-sm font-bold text-savor-fg">Notifications</div>
            <div className="text-xs text-savor-secondary tabular-nums">
              {pendingItems.length > 0
                ? `${pendingItems.length} meal${pendingItems.length > 1 ? 's' : ''} awaiting confirmation`
                : 'All caught up'}
            </div>
          </div>
          <button
            type="button"
            onClick={loadDropdownData}
            disabled={confirmationsLoading}
            aria-label="Refresh notifications"
            className="grid h-8 w-8 place-items-center rounded-full text-savor-muted transition-colors hover:bg-savor-mutedBg hover:text-savor-fg disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${confirmationsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="max-h-[70vh] divide-y divide-savor-border overflow-y-auto">
          {feedback && (
            <div
              className={`px-4 py-2.5 text-xs font-medium ${
                feedback.type === 'error'
                  ? 'bg-savor-errorBg text-savor-errorFg'
                  : 'bg-savor-successBg text-savor-successFg'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Pending Meal Confirmation Cards */}
          <div className="space-y-2.5 p-3.5">
            <div className="savor-eyebrow">Pending Confirmations</div>

            {confirmationsLoading && pendingItems.length === 0 ? (
              <div className="py-4 text-center text-xs text-savor-secondary">
                Loading pending meals...
              </div>
            ) : confirmationsError ? (
              <div className="rounded-savor-sm bg-savor-errorBg p-2.5 text-xs text-savor-errorFg">
                {confirmationsError}
              </div>
            ) : pendingItems.length === 0 ? (
              <div className="rounded-savor-sm border border-dashed border-savor-borderStrong p-3 text-center text-xs text-savor-secondary">
                No pending meal confirmations right now.
              </div>
            ) : (
              pendingItems.map((occ) => {
                const isBusy = busyOccurrenceId === occ.id;
                const foodName =
                  occ.food_item?.name || occ.cart_snapshot?.food_name || 'Scheduled Meal';
                const restaurantName =
                  occ.food_item?.restaurant_name ||
                  occ.cart_snapshot?.restaurant_name ||
                  'Partner Restaurant';
                const totalPrice = occ.pricing?.total_payable ?? occ.total_amount ?? 0;

                return (
                  <div
                    key={occ.id}
                    className="space-y-2.5 rounded-savor-sm border border-savor-border bg-savor-subtle p-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectOccurrence(occ.id)}
                      className="block w-full text-left transition-opacity hover:opacity-80"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-savor-fg">
                            {foodName}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-xs text-savor-secondary">
                            <UtensilsCrossed
                              className="h-3.5 w-3.5 shrink-0 text-savor-primary"
                              aria-hidden="true"
                            />
                            <span className="truncate">{restaurantName}</span>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full border border-savor-border bg-savor-surface px-2.5 py-0.5 text-xs font-bold tabular-nums text-savor-fg">
                          ₹{totalPrice}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-savor-secondary tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-savor-muted" aria-hidden="true" />
                        <span>
                          {occ.scheduled_date} at{' '}
                          {String(occ.preferred_time || '13:00').slice(0, 5)}
                        </span>
                      </div>
                    </button>

                    {occ.status === 'unavailable' ? (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleSelectOccurrence(occ.id)}
                        className="w-full"
                      >
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        Unavailable — Review Alternative
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          loading={isBusy}
                          disabled={Boolean(busyOccurrenceId) && !isBusy}
                          onClick={() => handleConfirm(occ.id)}
                          className="flex-1"
                        >
                          {!isBusy && <Check className="h-4 w-4" aria-hidden="true" />}
                          {isBusy ? 'Confirming...' : 'Confirm'}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(busyOccurrenceId)}
                          onClick={() => handleSkip(occ.id)}
                          className="flex-1"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                          Skip
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Scheduled Meal Reminders */}
          {upcomingReminders.length > 0 && (
            <div className="space-y-2 p-3.5">
              <div className="savor-eyebrow">Scheduled Meal Reminders</div>
              <div className="space-y-1.5">
                {upcomingReminders.map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    onClick={() => handleSelectOccurrence(rem.scheduled_order_id)}
                    className="flex w-full items-center justify-between gap-2 rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-left text-xs transition-colors hover:bg-savor-mutedBg"
                  >
                    <div className="flex min-w-0 items-center gap-1.5 pr-2 tabular-nums">
                      <BellRing className="h-4 w-4 shrink-0 text-savor-primary" aria-hidden="true" />
                      <span className="truncate font-semibold text-savor-fg">
                        Reminder at {formatIstDateTime(rem.notify_at)}
                      </span>
                    </div>
                    <span className="shrink-0 rounded border border-savor-border bg-savor-surface px-2 py-0.5 text-xs font-semibold capitalize text-savor-secondary">
                      {rem.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Recent Notifications */}
          {recentNotifications.length > 0 && (
            <div className="space-y-2 p-3.5">
              <div className="savor-eyebrow">Recent Activity</div>
              <div className="space-y-1.5">
                {recentNotifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectOccurrence(item.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-savor-sm bg-savor-subtle px-2.5 py-2 text-left text-xs transition-colors hover:bg-savor-mutedBg"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-semibold text-savor-fg">
                        {item.food_item?.name || 'Scheduled Meal'}
                      </div>
                      <div className="text-xs text-savor-secondary tabular-nums">
                        {item.scheduled_date}
                      </div>
                    </div>
                    <StatusBadge status={item.status} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Web Push Settings */}
          <div className="space-y-2 bg-savor-subtle p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-savor-fg">
                  Browser Push Notifications
                </div>
                <div className="text-xs text-savor-secondary tabular-nums">
                  {pushStatus?.enabled
                    ? `Enabled (${pushStatus.active_subscriptions || 1} device)`
                    : 'Disabled — using in-app alerts'}
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                loading={pushLoading}
                onClick={handleTogglePush}
              >
                {!pushLoading &&
                  (pushStatus?.enabled ? (
                    <BellOff className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                  ) : (
                    <Bell className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                  ))}
                {pushStatus?.enabled
                  ? pushLoading
                    ? 'Updating...'
                    : 'Disable'
                  : pushLoading
                  ? 'Enabling...'
                  : 'Enable'}
              </Button>
            </div>

            {permissionState === 'denied' && (
              <div className="flex items-start gap-1.5 rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg p-2 text-xs text-savor-warningFg">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Browser permission is blocked. Open Site Settings from your browser address bar,
                  set Notifications to <strong>Allow</strong>, then click Enable.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-savor-border bg-savor-surface px-4 py-2.5 text-center">
          <Link
            to="/confirmations"
            onClick={() => setOpen(false)}
            className="text-xs font-semibold text-savor-primary hover:underline"
          >
            Open Full Order Confirmations →
          </Link>
        </div>
      </div>
    </div>
  );
}
