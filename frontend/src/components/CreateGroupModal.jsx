import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import Modal, { ModalCloseButton } from './ui/Modal.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import Button from './ui/Button.jsx';

const WEEKDAYS = [
  { id: 1, short: 'Mon' },
  { id: 2, short: 'Tue' },
  { id: 3, short: 'Wed' },
  { id: 4, short: 'Thu' },
  { id: 5, short: 'Fri' },
  { id: 6, short: 'Sat' },
  { id: 0, short: 'Sun' },
];

function buildSuggestedGroupName(days = [], mealType = 'dinner') {
  const dayLabel = days
    .map((d) => WEEKDAYS.find((w) => w.id === d)?.short)
    .filter(Boolean)
    .slice(0, 3)
    .join(' ');
  const mealLabel = mealType === 'lunch' ? 'Lunch' : 'Dinner';
  return dayLabel ? `${dayLabel} ${mealLabel} Squad` : `Campus ${mealLabel} Crew`;
}

export default function CreateGroupModal({
  open = false,
  onClose,
  restaurants = [],
  catalogue = [],
  onCreate,
}) {
  const [hasCustomName, setHasCustomName] = useState(false);
  const [name, setName] = useState(() => buildSuggestedGroupName([1, 3, 5], 'dinner'));
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id || '');
  const [mealType, setMealType] = useState('dinner');
  const [time, setTime] = useState('20:30');
  const [days, setDays] = useState([1, 3, 5]);
  const [campusBatch, setCampusBatch] = useState(true);
  const [friends, setFriends] = useState('Arjun, Dev');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const effectiveRestId = restaurantId || restaurants[0]?.id || '';

  function toggleDay(dayId) {
    setDays((prev) => {
      const next = prev.includes(dayId)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayId)
          : prev
        : [...prev, dayId];
      if (!hasCustomName) {
        setName(buildSuggestedGroupName(next, mealType));
      }
      return next;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a group name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const memberNames = friends
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      await onCreate({
        name: name.trim(),
        restaurant_id: effectiveRestId,
        meal_type: mealType,
        scheduled_time: time,
        days_of_week: days,
        campus_batch: campusBatch,
        member_names: memberNames,
      });
      setHasCustomName(false);
      setName(buildSuggestedGroupName(days, mealType));
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not create group.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      disabled={saving}
      titleId="create-group-title"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="create-group-title" className="text-lg font-bold text-savor-fg">
            New Swiggy Friends group
          </h2>
          <p className="mt-0.5 text-xs text-savor-secondary">
            Pick one restaurant so everyone splits a single delivery.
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

        <div className="space-y-1.5">
          <label
            htmlFor="group-name-input"
            className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
          >
            Group name
          </label>
          <input
            id="group-name-input"
            type="text"
            value={name}
            onChange={(e) => {
              setHasCustomName(true);
              setName(e.target.value);
            }}
            placeholder="Mon Wed Fri Dinner Squad"
            className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg placeholder:text-savor-muted focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Partner restaurant
          </span>
          <div className="grid gap-2 sm:grid-cols-2">
            {restaurants.map((rest) => {
              const active = effectiveRestId === rest.id;
              const sampleDish = catalogue.find(
                (i) => i.restaurant_id === rest.id && i.availability_status
              );
              return (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => setRestaurantId(rest.id)}
                  className={`flex items-center gap-2.5 rounded-2xl border p-2 text-left transition-colors ${
                    active
                      ? 'border-savor-primary bg-savor-softBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <DishPhoto
                    dish={sampleDish || rest.name}
                    className="h-11 w-11 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-savor-fg">
                      {rest.name}
                    </div>
                    <div className="text-[11px] text-savor-secondary tabular-nums">
                      ~₹{sampleDish?.price || 110} avg
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Meal slot
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {['lunch', 'dinner'].map((slot) => (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={mealType === slot}
                  onClick={() => {
                    setMealType(slot);
                    setTime(slot === 'lunch' ? '13:00' : '20:30');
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
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="group-time-input"
              className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
            >
              Time
            </label>
            <input
              id="group-time-input"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-9 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm tabular-nums text-savor-fg"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Days
          </span>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((wd) => {
              const active = days.includes(wd.id);
              return (
                <button
                  key={wd.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDay(wd.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  {wd.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="group-friends-input"
            className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
          >
            Swiggy Friends (comma separated)
          </label>
          <input
            id="group-friends-input"
            type="text"
            value={friends}
            onChange={(e) => setFriends(e.target.value)}
            placeholder="e.g., Arjun, Dev, Sid"
            className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg placeholder:text-savor-muted focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-savor-border bg-savor-subtle px-3.5 py-2.5 text-xs font-semibold text-savor-fg">
          <span>Use Campus Batch (₹0 delivery)</span>
          <input
            type="checkbox"
            checked={campusBatch}
            onChange={(e) => setCampusBatch(e.target.checked)}
            className="h-4 w-4 accent-savor-primary"
          />
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-savor-border pt-4">
          <Button variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving} disabled={saving}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Creating...' : 'Create group'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
