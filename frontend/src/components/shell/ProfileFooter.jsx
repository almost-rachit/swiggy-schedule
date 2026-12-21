import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronUp, Compass, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function ProfileFooter() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const displayName = user?.name || 'Guest';
  const displaySub = user?.email || 'Not signed in';
  const initials = getInitials(user?.name, user?.email);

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
    <div ref={containerRef} className="relative flex w-full items-center gap-2 border-t border-savor-border pt-4">
      {menuOpen && (
        <div
          role="menu"
          aria-label="Account and app shortcuts"
          className="savor-popover-in absolute bottom-full left-0 right-0 z-50 mb-2 rounded-2xl border border-savor-border bg-savor-surface p-1.5 shadow-savor-popover"
        >
          <div className="border-b border-savor-border px-2.5 py-2">
            <div className="truncate text-xs font-bold text-savor-fg">{displayName}</div>
            <div className="truncate text-xs text-savor-muted">{displaySub}</div>
          </div>

          <div className="mt-1 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleTheme();
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}</span>
            </button>

            <Link
              to="/notifications/preferences"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Bell className="h-3.5 w-3.5 text-savor-secondary" aria-hidden="true" />
              <span>Alert settings</span>
            </Link>

            <Link
              to="/welcome"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-savor-fg transition-colors hover:bg-savor-subtle"
            >
              <Compass className="h-3.5 w-3.5 text-savor-secondary" aria-hidden="true" />
              <span>Welcome tour</span>
            </Link>
          </div>
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Open account menu"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-savor-subtle"
      >
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-savor-avatarBg text-xs font-bold text-savor-avatarFg">
          {initials}
        </div>
        <div className="grid min-w-0 flex-1 gap-0.5 leading-tight">
          <strong className="truncate text-xs font-semibold text-savor-fg">
            {displayName}
          </strong>
          <small className="truncate text-xs text-savor-muted">{displaySub}</small>
        </div>
        <ChevronUp
          className={`h-3.5 w-3.5 shrink-0 text-savor-muted transition-transform ${
            menuOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={logout}
        title="Sign out"
        aria-label="Sign out"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-savor-muted transition-colors hover:bg-savor-activeBg hover:text-savor-activeFg"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
