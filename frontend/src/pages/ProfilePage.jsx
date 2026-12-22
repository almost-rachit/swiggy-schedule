import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Compass,
  EyeOff,
  Gift,
  LogOut,
  MapPin,
  Moon,
  Store,
  Sun,
  Type,
  User,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { DEMO_DELIVERY_LOCATIONS } from '../utils/constants.js';
import { Card } from '../components/ui/Card.jsx';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { theme, toggleTheme, textSize, setTextSize } = useTheme();
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const isDark = theme === 'dark';

  const displayName = user?.name || 'Demo Student';
  let deliveryAddress = DEMO_DELIVERY_LOCATIONS[0];
  try {
    deliveryAddress =
      localStorage.getItem('swiggy_demo_delivery_address') || DEMO_DELIVERY_LOCATIONS[0];
  } catch {
    // ignore storage errors
  }

  async function handleSignOut() {
    await signOut();
    navigate('/login');
  }

  const navRows = [
    {
      to: '/budget',
      label: 'Food Budget',
      desc: 'Daily, weekly or monthly caps',
      icon: Wallet,
    },
    {
      to: '/exam-mode',
      label: 'Exam & Late-Night Mode',
      desc: 'Study slots & late-night kitchens',
      icon: Moon,
    },
    {
      to: '/ai-config',
      label: 'Food Preferences',
      desc: 'Diet, spice, nutrition & budget',
      icon: Utensils,
    },
    {
      to: '/discover',
      label: 'Campus Discover',
      desc: 'Popular meals, ratings & offers',
      icon: Compass,
    },
    {
      to: '/notifications/preferences',
      label: 'Notification Settings',
      desc: 'Lead time & quiet hours',
      icon: Bell,
    },
    {
      to: '/welcome',
      label: 'Welcome Tour',
      desc: 'Quick product overview',
      icon: Compass,
    },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:pt-8">
      <div>
        <h1 className="savor-page-title">Profile</h1>
        <p className="mt-1 text-sm text-savor-secondary">
          Manage your account, taste preferences, alerts, and display settings.
        </p>
      </div>

      {/* User Header Card */}
      <Card className="flex items-center gap-4 p-5">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-savor-softBorder bg-savor-softBg text-savor-primary">
          <User className="h-7 w-7" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-bold text-savor-fg">{displayName}</h2>
            <span className="rounded-full bg-savor-softBg px-2.5 py-0.5 text-xs font-semibold text-savor-softFg">
              Student
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-savor-secondary">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-savor-primary" aria-hidden="true" />
            <span className="truncate">{deliveryAddress}</span>
          </p>
        </div>
      </Card>

      {/* Responsive 2-column grid on Desktop, clean single column on Mobile */}
      <div className="grid gap-5 md:grid-cols-2 md:items-start">
      {/* Main Settings Rows */}
      <Card className="divide-y divide-savor-border overflow-hidden">
        {navRows.map((row) => {
          const Icon = row.icon;
          return (
            <Link
              key={row.to}
              to={row.to}
              className="flex min-h-[60px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-savor-subtle"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-savor-subtle text-savor-primary">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-savor-fg">{row.label}</div>
                <div className="text-xs text-savor-secondary">{row.desc}</div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
            </Link>
          );
        })}

        {/* Dark Mode Toggle Row */}
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={toggleTheme}
          className="flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-savor-subtle"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-savor-subtle text-savor-primary">
            {isDark ? (
              <Moon className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Sun className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-savor-fg">Dark Mode</div>
            <div className="text-xs text-savor-secondary">
              {isDark ? 'On' : 'Off'}
            </div>
          </div>
          <span
            className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
              isDark
                ? 'border-savor-primary bg-savor-primary'
                : 'border-savor-borderStrong bg-savor-mutedBg'
            }`}
            aria-hidden="true"
          >
            <span
              className={`h-4 w-4 rounded-full bg-savor-surface shadow-sm transition-transform ${
                isDark ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        {/* Text Size Accessibility Row */}
        <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-savor-subtle text-savor-primary">
              <Type className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-sm font-semibold text-savor-fg">Text size</div>
              <div className="text-xs text-savor-secondary">Easier reading across screens</div>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-savor-border bg-savor-subtle p-1">
            {[
              { id: 'normal', label: 'Normal' },
              { id: 'large', label: 'Large' },
              { id: 'xl', label: 'XL' },
            ].map((opt) => {
              const active = textSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTextSize(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-savor-surface text-savor-primary shadow-sm'
                      : 'text-savor-secondary hover:text-savor-fg'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Secondary Quiet Links */}
      <Card className="divide-y divide-savor-border overflow-hidden">
        <Link
          to="/rewards"
          className="flex min-h-[52px] items-center gap-3.5 px-4 py-3 text-sm font-medium text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
        >
          <Gift className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
          <span className="flex-1">Campus Rewards &amp; Referrals</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
        </Link>
        <button
          type="button"
          aria-expanded={hiddenOpen}
          onClick={() => setHiddenOpen((prev) => !prev)}
          className="flex min-h-[52px] w-full items-center gap-3.5 px-4 py-3 text-left text-sm font-medium text-savor-muted transition-colors hover:bg-savor-subtle hover:text-savor-fg"
        >
          <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">Hidden</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
              hiddenOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {hiddenOpen && (
          <>
            <Link
              to="/partner"
              className="flex min-h-[52px] items-center gap-3.5 bg-savor-subtle/50 px-6 py-3 text-sm font-medium text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
            >
              <Store className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
              <span className="flex-1">Restaurant Partner Portal</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
            </Link>
            <Link
              to="/impact"
              className="flex min-h-[52px] items-center gap-3.5 bg-savor-subtle/50 px-6 py-3 text-sm font-medium text-savor-secondary transition-colors hover:bg-savor-subtle hover:text-savor-fg"
            >
              <Wrench className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
              <span className="flex-1">Swiggy Impact &amp; MCP</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-savor-muted" aria-hidden="true" />
            </Link>
          </>
        )}

        <button
          type="button"
          onClick={handleSignOut}
          className="flex min-h-[52px] w-full items-center gap-3.5 px-4 py-3 text-left text-sm font-semibold text-savor-errorFg transition-colors hover:bg-savor-errorBg"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </Card>
      </div>
    </main>
  );
}
