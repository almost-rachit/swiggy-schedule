import React from 'react';
import { Link } from 'react-router-dom';
import { Utensils } from 'lucide-react';

/**
 * Full-width scroll-to-see consumer footer spanning below both main content
 * and the optional right rail (never fixed or sticky).
 */
export default function AppFooter({ onJumpToCalendar }) {
  return (
    <footer className="mt-14 w-full border-t border-savor-border bg-savor-surface px-4 pb-24 pt-7 text-xs text-savor-secondary sm:px-6 lg:px-8 min-[761px]:pb-7">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        {/* Brand */}
        <div className="space-y-1.5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-savor-fg"
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-savor-primary text-savor-inverse">
              <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>
              swiggy<span className="font-medium text-savor-muted"> schedule</span>
            </span>
          </Link>
          <p className="text-xs text-savor-muted">Weekly campus meals, sorted.</p>
        </div>

        {/* Compact Quick Links */}
        <nav aria-label="Footer navigation">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-savor-secondary">
            <li>
              <Link to="/" className="hover:text-savor-fg hover:underline">
                Overview
              </Link>
            </li>
            <li>
              <Link to="/create-schedule" className="hover:text-savor-fg hover:underline">
                New Schedule
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={onJumpToCalendar}
                className="hover:text-savor-fg hover:underline"
              >
                Calendar
              </button>
            </li>
            <li>
              <Link to="/confirmations" className="hover:text-savor-fg hover:underline">
                Confirmations
              </Link>
            </li>
            <li>
              <Link to="/history" className="hover:text-savor-fg hover:underline">
                Order History
              </Link>
            </li>
            <li>
              <Link
                to="/notifications/preferences"
                className="hover:text-savor-fg hover:underline"
              >
                Settings
              </Link>
            </li>
            <li>
              <Link to="/welcome" className="hover:text-savor-fg hover:underline">
                Welcome tour
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-4 text-xs text-savor-muted tabular-nums">
        <span>© 2026 Swiggy Schedule</span>
        <span>IST timings · Demo mode (no real charges)</span>
      </div>
    </footer>
  );
}
