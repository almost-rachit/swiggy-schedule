import React from 'react';
import { Link } from 'react-router-dom';
import { Clock3, ShieldCheck, Utensils } from 'lucide-react';

/**
 * Scroll-to-see footer placed strictly inside the scrollable main flow
 * at the very bottom of AppShell (never fixed or sticky).
 */
export default function AppFooter({ onJumpToCalendar }) {
  return (
    <footer className="mt-14 border-t border-savor-border bg-savor-surface/70 px-4 pb-24 pt-8 text-xs text-savor-secondary backdrop-blur-sm sm:px-6 lg:px-7 min-[761px]:pb-8">
      <div className="w-full space-y-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.1fr]">
          {/* Brand */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold tracking-tight text-savor-fg">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-savor-primary text-savor-inverse">
                <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Swiggy Autopilot</span>
            </div>
            <p className="max-w-xs leading-relaxed text-savor-secondary">
              Smart recurring lunch and dinner scheduling — every order waits for your explicit confirmation.
            </p>
          </div>

          {/* Quick Navigation */}
          <nav aria-label="Footer navigation" className="space-y-2">
            <div className="font-semibold uppercase tracking-wider text-savor-muted">
              Quick Links
            </div>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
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
                  className="text-left hover:text-savor-fg hover:underline"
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
                  Notification Settings
                </Link>
              </li>
              <li>
                <Link to="/welcome" className="hover:text-savor-fg hover:underline">
                  Welcome tour
                </Link>
              </li>
            </ul>
          </nav>

          {/* Operational & Demo Disclaimers */}
          <div className="space-y-2.5">
            <div className="font-semibold uppercase tracking-wider text-savor-muted">
              Schedule &amp; Mode
            </div>
            <div className="flex items-start gap-2 leading-relaxed">
              <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-savor-primary" aria-hidden="true" />
              <span>All meal schedules and confirmations run in IST · Asia/Kolkata.</span>
            </div>
            <div className="flex items-start gap-2 leading-relaxed">
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-savor-aiFg"
                aria-hidden="true"
              />
              <span>
                Orders run in simulated autopilot mode — no real charges or stored payment credentials.
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-savor-border pt-4 text-savor-muted tabular-nums">
          <span>© 2026 Swiggy Autopilot</span>
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-savor-successFg" aria-hidden="true" />
            <span>Status: Ready · v1.0</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
