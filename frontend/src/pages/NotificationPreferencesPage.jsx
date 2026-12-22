import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  Clock,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import {
  fetchNotificationPreferences,
  saveNotificationPreferences,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../services/automationService.js';
import { ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button from '../components/ui/Button.jsx';
import { Card, SubtleCard } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { FieldLabel, TextInput } from '../components/ui/Input.jsx';

const DEFAULT_PREFS = {
  in_app_enabled: true,
  browser_push_enabled: false,
  reminder_lead_minutes: 30,
  category_confirmations: true,
  category_missed: true,
  category_price_alerts: true,
  category_holidays: true,
  quiet_hours_enabled: false,
  quiet_hours_start: '22:30',
  quiet_hours_end: '07:00',
};

function getBrowserPermissionState() {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export default function NotificationPreferencesPage() {
  const { showToast } = useMealPlanner();
  const { theme, toggleTheme } = useTheme();

  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [permissionState, setPermissionState] = useState(getBrowserPermissionState);
  const [smartPrefs, setSmartPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('swiggy_smart_notif_prefs') || '{}');
      return {
        consolidate: saved.consolidate !== false,
        prioritizeUrgent: saved.prioritizeUrgent !== false,
        whatsapp: Boolean(saved.whatsapp),
      };
    } catch {
      return { consolidate: true, prioritizeUrgent: true, whatsapp: false };
    }
  });

  function updateSmartPref(key, value) {
    setSmartPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem('swiggy_smart_notif_prefs', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  async function loadPrefs() {
    setLoading(true);
    setError('');
    try {
      const res = await fetchNotificationPreferences();
      setPrefs({ ...DEFAULT_PREFS, ...(res?.preferences || {}) });
      setPermissionState(getBrowserPermissionState());
    } catch (err) {
      setError(err.message || 'Could not load notification preferences');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPrefs();
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await saveNotificationPreferences(prefs);
      setPrefs({ ...DEFAULT_PREFS, ...(res?.preferences || prefs) });
      showToast('Notification preferences saved!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not save notification preferences', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleEnableBrowserPush() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (prefs.browser_push_enabled) {
        await unsubscribeBrowserPush().catch(() => {});
        const next = { ...prefs, browser_push_enabled: false };
        setPrefs(next);
        await saveNotificationPreferences({ browser_push_enabled: false });
        showToast('Browser push alerts disabled.', 'info');
      } else {
        if (permissionState === 'unsupported') {
          showToast('Browser notifications are not supported on this device.', 'warning');
          return;
        }
        if (permissionState === 'denied') {
          showToast(
            'Notifications are blocked in your browser settings. Enable them to receive push alerts.',
            'warning'
          );
          return;
        }
        // Gracefully attempt push subscription, falling back to permission-only opt-in if VAPID absent
        try {
          await subscribeBrowserPush();
        } catch (pushErr) {
          setPermissionState(getBrowserPermissionState());
          if (getBrowserPermissionState() === 'denied') {
            showToast('Permission denied. You will still get in-app notifications.', 'warning');
            return;
          }
          showToast(pushErr.message || 'Enabled preference with in-app fallback.', 'info');
        }
        setPermissionState(getBrowserPermissionState());
        const next = { ...prefs, browser_push_enabled: true };
        setPrefs(next);
        await saveNotificationPreferences({ browser_push_enabled: true });
      }
    } finally {
      setPushBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="w-full min-w-0 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <LoadingState message="Loading notification preferences..." />
      </main>
    );
  }

  if (error) {
    return (
      <main className="w-full min-w-0 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <ErrorState
          title="Could not load preferences"
          description={error}
          onRetry={loadPrefs}
        />
      </main>
    );
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-savor-secondary hover:text-savor-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
          <h1 className="mt-2 savor-page-title">Notification Preferences</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Timing, alert types, and quiet hours.
          </p>
        </div>
      </div>

      <Card as="form" onSubmit={handleSave} className="space-y-6 p-6">
        {/* Delivery Channels */}
        <section className="space-y-3">
          <h2 className="savor-card-title">Delivery Channels</h2>

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-savor-sm border border-savor-border bg-savor-subtle p-4">
            <div>
              <div className="text-sm font-semibold text-savor-fg">
                In-App Notification Center
              </div>
              <p className="text-xs text-savor-secondary">
                Show unread reminders, price drift alerts, and holiday warnings under the header bell.
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs.in_app_enabled)}
              onChange={(e) =>
                setPrefs((prev) => ({ ...prev, in_app_enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-savor-primary"
            />
          </label>

          <SubtleCard className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-savor-fg">
                  Browser Push Notifications (Opt-In)
                </span>
                <Badge
                  tone={
                    permissionState === 'granted'
                      ? 'success'
                      : permissionState === 'denied'
                      ? 'error'
                      : permissionState === 'unsupported'
                      ? 'neutral'
                      : 'info'
                  }
                >
                  {permissionState === 'granted'
                    ? 'Granted'
                    : permissionState === 'denied'
                    ? 'Blocked'
                    : permissionState === 'unsupported'
                    ? 'Unsupported'
                    : 'Not enabled'}
                </Badge>
              </div>
              <p className="text-xs text-savor-secondary">
                {permissionState === 'denied'
                  ? 'Blocked in browser settings. In-app alerts remain active so you never miss a cutoff.'
                  : permissionState === 'unsupported'
                  ? 'This browser does not support Web Push. Use the in-app Notification Center.'
                  : 'Never auto-prompted on page load. Opt in here to get desktop reminders before meal cutoffs.'}
              </p>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pushBusy}
              disabled={permissionState === 'unsupported'}
              onClick={handleEnableBrowserPush}
            >
              {!pushBusy &&
                (prefs.browser_push_enabled ? (
                  <BellOff className="h-4 w-4" aria-hidden="true" />
                ) : permissionState === 'denied' ? (
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                ))}
              {prefs.browser_push_enabled ? 'Disable Push' : 'Enable Browser Push'}
            </Button>
          </SubtleCard>
        </section>

        {/* Reminder Lead Time */}
        <fieldset className="space-y-3 border-t border-savor-border pt-5">
          <legend className="flex items-center gap-2 savor-card-title">
            <Clock className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            Reminder Lead Time
          </legend>
          <div className="grid grid-cols-3 gap-2.5">
            {[30, 60, 90].map((mins) => {
              const selected = Number(prefs.reminder_lead_minutes) === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setPrefs((prev) => ({ ...prev, reminder_lead_minutes: mins }))
                  }
                  className={`min-h-[48px] rounded-savor-sm border p-3 text-center transition-colors tabular-nums ${
                    selected
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  <div className="text-sm font-bold">{mins}m</div>
                  <div className="mt-0.5 text-xs">before cutoff</div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Category Toggles */}
        <section className="space-y-3 border-t border-savor-border pt-5">
          <h2 className="savor-card-title">Alert Categories</h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {[
              {
                key: 'category_confirmations',
                label: 'Confirmation Reminders',
                desc: 'Pre-cutoff reminders to confirm or swap meals.',
              },
              {
                key: 'category_missed',
                label: 'Missed / Expired Alerts',
                desc: 'Alerts when a confirmation deadline passes.',
              },
              {
                key: 'category_price_alerts',
                label: 'Price Drift & Availability',
                desc: 'Alerts when dish prices change or go out of stock.',
              },
              {
                key: 'category_holidays',
                label: 'Holiday Reminders',
                desc: 'Heads-up when active schedules fall on holidays.',
              },
            ].map((cat) => (
              <label
                key={cat.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-savor-sm border border-savor-border bg-savor-surface p-3.5 hover:bg-savor-subtle"
              >
                <div>
                  <div className="text-xs font-bold text-savor-fg">{cat.label}</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">{cat.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[cat.key])}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, [cat.key]: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 accent-savor-primary"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Quiet Hours (IST) */}
        <section className="space-y-3 border-t border-savor-border pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Moon className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                <h2 className="savor-card-title">Quiet Hours</h2>
              </div>
              <p className="mt-1 text-xs text-savor-secondary">
                Suppress non-urgent price, holiday, and routine alerts during this window. Critical confirmation deadlines remain clear.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable quiet hours"
              checked={Boolean(prefs.quiet_hours_enabled)}
              onChange={(e) =>
                setPrefs((prev) => ({ ...prev, quiet_hours_enabled: e.target.checked }))
              }
              className="mt-1 h-4 w-4 accent-savor-primary"
            />
          </div>

          {prefs.quiet_hours_enabled && (
            <div className="grid gap-3 rounded-savor-sm border border-savor-border bg-savor-subtle p-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="quiet-start">Start Time (IST)</FieldLabel>
                <TextInput
                  id="quiet-start"
                  type="time"
                  value={prefs.quiet_hours_start}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, quiet_hours_start: e.target.value }))
                  }
                  className="tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="quiet-end">End Time (IST)</FieldLabel>
                <TextInput
                  id="quiet-end"
                  type="time"
                  value={prefs.quiet_hours_end}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, quiet_hours_end: e.target.value }))
                  }
                  className="tabular-nums"
                />
              </div>
            </div>
          )}
        </section>

        {/* Smart Digest & Channel Management (#17) */}
        <section className="space-y-3 border-t border-savor-border pt-5">
          <div>
            <h2 className="text-sm font-bold text-savor-fg">Smart digest &amp; channels</h2>
            <p className="text-xs text-savor-secondary">
              Reduce alert fatigue by grouping reminders and highlighting urgent cutoffs.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              {
                key: 'consolidate',
                label: 'Combine meal reminders',
                desc: '1 digest instead of separate pings',
              },
              {
                key: 'prioritizeUrgent',
                label: 'Prioritize urgent cutoffs',
                desc: 'Surface deadlines under 15 mins first',
              },
              {
                key: 'whatsapp',
                label: 'WhatsApp channel (preview)',
                desc: 'Mirror deadline alerts to WhatsApp',
              },
            ].map((item) => {
              const active = Boolean(smartPrefs[item.key]);
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => updateSmartPref(item.key, !active)}
                  className={`rounded-xl border p-3 text-left text-xs transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg/60'
                      : 'border-savor-border bg-savor-subtle hover:bg-savor-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-savor-fg">
                    <span>{item.label}</span>
                    <span className={active ? 'text-savor-primary' : 'text-savor-muted'}>
                      {active ? 'On' : 'Off'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-savor-secondary">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex justify-end gap-2 border-t border-savor-border pt-4">
          <Button type="submit" loading={saving}>
            {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving...' : 'Save Preferences'}
          </Button>
        </div>
      </Card>

      {/* Quiet, tucked-away appearance toggle (WCAG accessible) */}
      <div className="flex items-center justify-between px-1 pt-2">
        <button
          type="button"
          onClick={() => {
            const next = toggleTheme();
            showToast(
              next === 'dark' ? 'Dark mode enabled' : 'Light mode enabled',
              'info'
            );
          }}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Toggle dark mode'}
          aria-pressed={theme === 'dark'}
          data-testid="hidden-theme-toggle"
          title="Appearance"
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-xs text-savor-muted/55 transition-colors hover:bg-savor-mutedBg hover:text-savor-fg focus-visible:text-savor-fg"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="tabular-nums">Appearance</span>
        </button>
      </div>
      <div className="flex justify-center pt-1 min-[761px]:hidden">
        <Link
          to="/under-the-hood"
          className="text-xs font-medium text-savor-muted hover:text-savor-fg hover:underline"
        >
          Under the Hood
        </Link>
      </div>
    </main>
  );
}
