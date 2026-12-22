import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarOff,
  PartyPopper,
  Plane,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import Modal, { ModalCloseButton } from './ui/Modal.jsx';
import Button from './ui/Button.jsx';
import { addDaysToDateStr, getTodayIstDateStr } from '../utils/istDate.js';

const REASON_OPTIONS = [
  { id: 'travel', label: 'Travelling', icon: Plane },
  { id: 'exam_break', label: 'Exam break', icon: BookOpen },
  { id: 'campus_event', label: 'Campus event', icon: PartyPopper },
  { id: 'eating_out', label: 'Eating out', icon: Utensils },
];

export default function AvailabilityModal({
  open = false,
  onClose,
  mode = 'away', // 'away' | 'pause'
  periods = [],
  schedules = [],
  onSavePeriod,
  onDeletePeriod,
}) {
  const todayIst = getTodayIstDateStr();
  const [reason, setReason] = useState(mode === 'pause' ? 'exam_break' : 'travel');
  const [label, setLabel] = useState('');
  const [startDate, setStartDate] = useState(addDaysToDateStr(todayIst, 1));
  const [endDate, setEndDate] = useState(addDaysToDateStr(todayIst, 3));
  const [autoPause, setAutoPause] = useState(true);
  const [selectedScheduleIds, setSelectedScheduleIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setReason(mode === 'pause' ? 'exam_break' : 'travel');
    setError('');
    setLabel('');
    setStartDate(addDaysToDateStr(todayIst, 1));
    setEndDate(addDaysToDateStr(todayIst, mode === 'pause' ? 4 : 2));
    setAutoPause(true);
    setSelectedScheduleIds([]);
  }, [open, mode, todayIst]);

  function applyQuickRange(daysFromToday, spanDays) {
    const start = addDaysToDateStr(todayIst, daysFromToday);
    setStartDate(start);
    setEndDate(addDaysToDateStr(start, spanDays));
  }

  function toggleSchedule(id) {
    setSelectedScheduleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!startDate || !endDate || endDate < startDate) {
      setError('Pick a valid date range.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSavePeriod({
        startDate,
        endDate,
        reason,
        label:
          label.trim() ||
          REASON_OPTIONS.find((r) => r.id === reason)?.label ||
          'Away',
        autoPauseSchedules: autoPause,
        scheduleIds: selectedScheduleIds.length > 0 ? selectedScheduleIds : null,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save dates.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      disabled={saving}
      titleId="availability-modal-title"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="availability-modal-title" className="text-lg font-bold text-savor-fg">
            {mode === 'pause' ? 'Pause for dates' : 'Mark away'}
          </h2>
          <p className="mt-0.5 text-xs text-savor-secondary">
            Skip meals early to save money and cut food waste. Resumes automatically.
          </p>
        </div>
        <ModalCloseButton onClick={onClose} disabled={saving} />
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {error && (
          <div className="rounded-xl border border-savor-errorBorder bg-savor-errorBg px-3 py-2 text-xs font-medium text-savor-errorFg">
            {error}
          </div>
        )}

        {/* Reason Chips */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Reason
          </span>
          <div className="grid grid-cols-2 gap-2">
            {REASON_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = reason === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReason(opt.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Date Range Chips */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Date range
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyQuickRange(1, 0)}
              className="rounded-full border border-savor-border bg-savor-surface px-3 py-1 text-xs font-semibold text-savor-secondary hover:bg-savor-subtle"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange(1, 2)}
              className="rounded-full border border-savor-border bg-savor-surface px-3 py-1 text-xs font-semibold text-savor-secondary hover:bg-savor-subtle"
            >
              Next 3 days
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange(1, 6)}
              className="rounded-full border border-savor-border bg-savor-surface px-3 py-1 text-xs font-semibold text-savor-secondary hover:bg-savor-subtle"
            >
              Exam week
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="avail-start" className="mb-1 block text-[11px] font-medium text-savor-muted">
                From
              </label>
              <input
                id="avail-start"
                type="date"
                min={todayIst}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-2.5 text-xs tabular-nums text-savor-fg"
              />
            </div>
            <div>
              <label htmlFor="avail-end" className="mb-1 block text-[11px] font-medium text-savor-muted">
                To
              </label>
              <input
                id="avail-end"
                type="date"
                min={startDate || todayIst}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-2.5 text-xs tabular-nums text-savor-fg"
              />
            </div>
          </div>
        </div>

        {/* Optional Label */}
        <input
          type="text"
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Optional note (e.g., Home for New Year)"
          aria-label="Availability label"
          className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg placeholder:text-savor-muted focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
        />

        {/* Selective Schedule Scope (if schedules provided) */}
        {schedules.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-savor-muted">
              Apply to ({selectedScheduleIds.length === 0 ? 'all schedules' : `${selectedScheduleIds.length} selected`})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {schedules.map((s) => {
                const active = selectedScheduleIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSchedule(s.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary'
                    }`}
                  >
                    {s.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-savor-border bg-savor-subtle px-3.5 py-2.5 text-xs font-semibold text-savor-fg">
          <span>Pause recurring meals on these dates</span>
          <input
            type="checkbox"
            checked={autoPause}
            onChange={(e) => setAutoPause(e.target.checked)}
            className="h-4 w-4 accent-savor-primary"
          />
        </label>

        {/* Active Pause Windows */}
        {periods.length > 0 && (
          <div className="space-y-2 border-t border-savor-border pt-3">
            <span className="block text-xs font-semibold text-savor-secondary">
              Upcoming away windows
            </span>
            <div className="space-y-1.5">
              {periods.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-savor-border bg-savor-surface px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-savor-fg">{p.label}</div>
                    <div className="text-[11px] text-savor-muted tabular-nums">
                      {p.start_date === p.end_date
                        ? p.start_date
                        : `${p.start_date} to ${p.end_date}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${p.label}`}
                    onClick={() => onDeletePeriod(p.id)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-savor-errorFg hover:bg-savor-errorBg"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Resume
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-savor-border pt-4">
          <Button variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving} disabled={saving}>
            <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save & pause'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
