import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Compass,
  Cpu,
  LogOut,
  MapPin,
  Moon,
  Sun,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';

function FoodieAvatarSvg({ size = 32 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className="shrink-0 rounded-full border border-savor-softBorder bg-savor-softBg"
      aria-hidden="true"
    >
      <circle cx="20" cy="15.5" r="6.5" fill="var(--savor-primary)" opacity="0.9" />
      <circle cx="17.8" cy="14.8" r="1" fill="var(--savor-fg-inverse)" />
      <circle cx="22.2" cy="14.8" r="1" fill="var(--savor-fg-inverse)" />
      <path
        d="M17.5 18c1.5 1.4 3.5 1.4 5 0"
        stroke="var(--savor-fg-inverse)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M9.5 34c1.2-6 5.2-9.5 10.5-9.5s9.3 3.5 10.5 9.5"
        fill="var(--savor-primary)"
        opacity="0.24"
      />
      <path
        d="M27 11l3-3M29 14h3"
        stroke="var(--savor-veg)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function ProfileFooter({ deliveryAddress = 'Hostel Block B, Campus Gate' }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const displayName = (user?.name || '').trim() || 'Demo Student';
  const isDark = theme === 'dark';

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-savor-border bg-savor-surface transition-colors hover:border-savor-softBorder hover:bg-savor-subtle sm:h-9 sm:w-auto sm:gap-2 sm:pl-1 sm:pr-2.5"
      >
        <FoodieAvatarSvg size={28} />
        <span className="hidden max-w-[116px] truncate text-xs font-semibold text-savor-fg sm:inline">
          {displayName}
        </span>
        <ChevronDown
          className={`hidden h-3.5 w-3.5 shrink-0 text-savor-muted transition-transform sm:inline ${
            menuOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Account menu"
          className="savor-popover-in fixed right-3 top-[64px] z-50 w-[min(272px,calc(100vw-24px))] rounded-2xl border border-savor-border bg-savor-surface p-2 shadow-savor-popover sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-64"
        >
          {/* User Header */}
          <div className="flex items-start gap-2.5 border-b border-savor-border px-2.5 pb-3 pt-1.5">
            <FoodieAvatarSvg size={36} />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <strong className="truncate text-sm font-bold text-savor-fg">
                  {displayName}
                </strong>
                <span className="shrink-0 rounded-full bg-savor-softBg px-1.5 py-0.5 text-[10px] font-bold text-savor-softFg">
                  Student
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-savor-muted">
                <MapPin className="h-3 w-3 shrink-0 text-savor-primary" aria-hidden="true" />
                <span className="truncate">{deliveryAddress}</span>
              </div>
            </div>
          </div>

          {/* Quick Rows */}
          <div className="mt-1.5 space-y-0.5">
            <Link
              to="/profile"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <User className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              <span>My Profile</span>
            </Link>

            <Link
              to="/budget"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Wallet className="h-4 w-4 text-savor-secondary" aria-hidden="true" />
              <span>Food budget</span>
            </Link>

            <Link
              to="/notifications/preferences"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Bell className="h-4 w-4 text-savor-secondary" aria-hidden="true" />
              <span>Notification settings</span>
            </Link>

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={isDark}
              onClick={() => toggleTheme()}
              className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <span className="inline-flex items-center gap-2.5">
                {isDark ? (
                  <Sun className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                )}
                <span>Dark mode</span>
              </span>
              <span
                aria-hidden="true"
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
                  isDark
                    ? 'justify-end border-savor-primary bg-savor-primary'
                    : 'justify-start border-savor-borderStrong bg-savor-mutedBg'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-full bg-savor-surface shadow-sm" />
              </span>
            </button>

            <Link
              to="/welcome"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Compass className="h-4 w-4 text-savor-secondary" aria-hidden="true" />
              <span>Welcome tour</span>
            </Link>

            <Link
              to="/impact"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Cpu className="h-4 w-4 text-savor-secondary" aria-hidden="true" />
              <span>Swiggy Impact &amp; MCP</span>
            </Link>

            <div className="my-1 border-t border-savor-border" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-errorFg transition-colors hover:bg-savor-errorBg"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
