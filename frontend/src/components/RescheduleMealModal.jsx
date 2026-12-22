import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Clock, X } from 'lucide-react';
import Modal, { ModalCloseButton } from './ui/Modal.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import Button from './ui/Button.jsx';
import {
  addDaysToDateStr,
  formatFriendlyDate,
  formatTime12h,
  getTodayIstDateStr,
} from '../utils/istDate.js';

const LUNCH_SLOTS = ['12:30', '13:00', '13:30'];
const DINNER_SLOTS = ['20:00', '20:30', '21:00'];

function formatShortChipLabel(dateStr, todayIst) {
  if (dateStr === todayIst) return 'Today';
  const tomorrow = addDaysToDateStr(todayIst, 1);
  if (dateStr === tomorrow) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Direct in-calendar rescheduling modal with fast IST date chips,
 * Lunch/Dinner slot toggles, 60-minute conflict detection, and 1-click free slot suggestion.
 */
export default function RescheduleMealModal({
  open = false,
  onClose,
  occurrence = null,
  food = null,
  onConfirmReschedule,
}) {
  const todayIst = getTodayIstDateStr();
  const [date, setDate] = useState(todayIst);
  const [mealType, setMealType] = useState('lunch');
  const [time, setTime] = useState('13:00');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [suggestedFreeTime, setSuggestedFreeTime] = useState('');

  useEffect(() => {
    if (!open || !occurrence) return;
    setDate(occurrence.scheduled_date || todayIst);
    const nextMealType = occurrence.meal_type === 'dinner' ? 'dinner' : 'lunch';
    setMealType(nextMealType);
    const rawTime = String(occurrence.preferred_time || (nextMealType === 'dinner' ? '20:30' : '13:00'));
    setTime(rawTime.slice(0, 5));
    setErrorMsg('');
    setSuggestedFreeTime('');
  }, [open, occurrence, todayIst]);

  const quickDates = useMemo(
    () => Array.from({ length: 5 }, (_, idx) => addDaysToDateStr(todayIst, idx)),
    [todayIst]
  );

  const timeSlots = mealType === 'dinner' ? DINNER_SLOTS : LUNCH_SLOTS;

  async function handleSave(e) {
    if (e) e.preventDefault();
    if (!occurrence || saving) return;
    setSaving(true);
    setErrorMsg('');
    setSuggestedFreeTime('');
    try {
      await onConfirmReschedule({
        occurrenceId: occurrence.id,
        date,
        time,
        mealType,
        dishName: food?.name || occurrence.schedule_title || 'Meal',
      });
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not reschedule this meal.');
      const suggested = err?.details?.suggestedFreeTime || '';
      if (suggested) setSuggestedFreeTime(suggested);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      disabled={saving}
      titleId="reschedule-meal-title"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="reschedule-meal-title" className="text-lg font-bold text-savor-fg">
            Reschedule meal
          </h2>
          <p className="mt-0.5 text-xs text-savor-secondary">
            Move just this meal. Your recurring schedule stays the same.
          </p>
        </div>
        <ModalCloseButton onClick={onClose} disabled={saving} />
      </div>

      {/* Meal Context Header */}
      {occurrence && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-savor-border bg-savor-subtle p-3">
          <DishPhoto
            dish={food || occurrence.schedule_title}
            className="h-14 w-14 shrink-0 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <FoodTypeBadge dish={food} />
              <span className="truncate text-sm font-bold text-savor-fg">
                {food?.name || occurrence.schedule_title || 'Scheduled Meal'}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-savor-secondary tabular-nums">
              <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              <span>
                Currently {formatFriendlyDate(occurrence.scheduled_date)} ·{' '}
                {formatTime12h(occurrence.preferred_time)}
              </span>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="mt-5 space-y-5">
        {/* Date Quick Picks + Native Input */}
        <div className="space-y-2">
          <label
            htmlFor="reschedule-date-input"
            className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
          >
            New date
          </label>
          <div className="flex flex-wrap gap-1.5">
            {quickDates.map((d) => {
              const active = date === d;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setDate(d);
                    setErrorMsg('');
                    setSuggestedFreeTime('');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {formatShortChipLabel(d, todayIst)}
                </button>
              );
            })}
          </div>
          <input
            id="reschedule-date-input"
            type="date"
            min={todayIst}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setErrorMsg('');
              setSuggestedFreeTime('');
            }}
            className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm tabular-nums text-savor-fg focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        {/* Meal Slot Toggle + Quick Time Chips */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Meal slot &amp; time
          </span>
          <div className="grid grid-cols-2 gap-2">
            {['lunch', 'dinner'].map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={mealType === slot}
                onClick={() => {
                  setMealType(slot);
                  setTime(slot === 'dinner' ? '20:30' : '13:00');
                  setErrorMsg('');
                  setSuggestedFreeTime('');
                }}
                className={`h-9 rounded-full border text-xs font-semibold capitalize transition-colors ${
                  mealType === slot
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                }`}
              >
                {slot}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {timeSlots.map((slotTime) => {
              const active = time === slotTime;
              return (
                <button
                  key={slotTime}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTime(slotTime);
                    setErrorMsg('');
                    setSuggestedFreeTime('');
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  {formatTime12h(slotTime)}
                </button>
              );
            })}
            <input
              type="time"
              aria-label="Custom delivery time"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                setErrorMsg('');
                setSuggestedFreeTime('');
              }}
              className="h-9 rounded-xl border border-savor-input bg-savor-surface px-2.5 text-xs font-semibold tabular-nums text-savor-fg focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
            />
          </div>
        </div>

        {/* Conflict Warning + 1-Click Free Slot */}
        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-savor-warningBorder bg-savor-warningBg px-3.5 py-2.5 text-xs font-medium text-savor-warningFg"
          >
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </span>
            {suggestedFreeTime && (
              <button
                type="button"
                onClick={() => {
                  setTime(suggestedFreeTime);
                  setErrorMsg('');
                  setSuggestedFreeTime('');
                }}
                className="shrink-0 rounded-full border border-savor-warningBorder bg-savor-surface px-3 py-1 text-xs font-bold text-savor-primary hover:bg-savor-softBg"
              >
                Use {formatTime12h(suggestedFreeTime)}
              </button>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-savor-border pt-4">
          <Button variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving} disabled={saving}>
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Moving...' : 'Save new time'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
