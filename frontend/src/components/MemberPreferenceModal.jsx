import React, { useEffect, useState } from 'react';
import { Check, Flame, X } from 'lucide-react';
import Modal, { ModalCloseButton } from './ui/Modal.jsx';
import DishPhoto from './ui/DishPhoto.jsx';
import FoodTypeBadge from './ui/FoodTypeBadge.jsx';
import Button from './ui/Button.jsx';

const DIET_OPTIONS = [
  { id: 'veg', label: 'Veg' },
  { id: 'egg', label: 'Egg' },
  { id: 'non_veg', label: 'Non-Veg' },
];

const SPICE_OPTIONS = [
  { id: 'mild', label: 'Mild' },
  { id: 'medium', label: 'Medium' },
  { id: 'spicy', label: 'Spicy' },
];

export default function MemberPreferenceModal({
  open = false,
  onClose,
  member = null,
  restaurantName = '',
  restaurantMenu = [],
  onSave,
}) {
  const [dishId, setDishId] = useState('');
  const [diet, setDiet] = useState('veg');
  const [spice, setSpice] = useState('medium');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !member) return;
    setDishId(member.selected_dish_id || restaurantMenu[0]?.id || '');
    setDiet(member.dietary_preference || 'veg');
    setSpice(member.spice_level || 'medium');
    setNote(member.custom_note || '');
  }, [open, member, restaurantMenu]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!member || saving) return;
    setSaving(true);
    try {
      await onSave(member.id, {
        selected_dish_id: dishId,
        dietary_preference: diet,
        spice_level: spice,
        custom_note: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      disabled={saving}
      titleId="customize-member-title"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="customize-member-title" className="text-lg font-bold text-savor-fg">
            Customize {member?.display_name || 'roommate'}
          </h2>
          <p className="mt-0.5 text-xs text-savor-secondary">
            Only dishes from {restaurantName} (single-restaurant order).
          </p>
        </div>
        <ModalCloseButton onClick={onClose} disabled={saving} />
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-5">
        {/* Diet & Spice */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Diet
            </span>
            <div className="flex flex-wrap gap-1.5">
              {DIET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={diet === opt.id}
                  onClick={() => setDiet(opt.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    diet === opt.id
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Spice level
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SPICE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={spice === opt.id}
                  onClick={() => setSpice(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    spice === opt.id
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                  }`}
                >
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dish Picker (Single Restaurant Only) */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Pick dish from {restaurantName}
          </span>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {restaurantMenu.map((dish) => {
              const selected = dishId === dish.id;
              return (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => setDishId(dish.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-savor-primary bg-savor-softBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <DishPhoto dish={dish} className="h-12 w-12 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <FoodTypeBadge dish={dish} />
                      <span className="truncate text-sm font-bold text-savor-fg">
                        {dish.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs capitalize text-savor-secondary tabular-nums">
                      {dish.spice_level || 'medium'} spice · ₹{dish.price}
                    </div>
                  </div>
                  {selected && (
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-savor-primary text-savor-inverse">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Kitchen Note */}
        <div className="space-y-1.5">
          <label
            htmlFor="member-note-input"
            className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
          >
            Kitchen note (optional)
          </label>
          <input
            id="member-note-input"
            type="text"
            maxLength={60}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Less oil, extra raita"
            className="h-10 w-full rounded-xl border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg placeholder:text-savor-muted focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-savor-border pt-4">
          <Button variant="ghost" size="sm" disabled={saving} onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving} disabled={saving}>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save choice'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
