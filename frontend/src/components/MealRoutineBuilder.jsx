import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Leaf,
  Loader2,
  Moon,
  Settings2,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { PLATFORM_FEE } from '../utils/constants.js';
import { fetchCatalogueApi } from '../services/scheduleService.js';
import { requestAiRecommendationApi } from '../services/aiService.js';

const WEEKDAY_CHIPS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

export default function MealRoutineBuilder({ preselectedWeekday = null }) {
  const {
    aiPreferences,
    updateAiPreferences,
    createSchedule,
    selectedFixedFoodId,
  } = useMealPlanner();

  const [title, setTitle] = useState('');
  const [mealType, setMealType] = useState('lunch');
  const [preferredTime, setPreferredTime] = useState('13:00');
  const [weekdays, setWeekdays] = useState([2, 4]);
  const [selectionMode, setSelectionMode] = useState('ai');
  const [dailyBudget, setDailyBudget] = useState(aiPreferences.dailyBudget || 150);

  const [catalogueItems, setCatalogueItems] = useState([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');
  const [fixedFoodId, setFixedFoodId] = useState(selectedFixedFoodId || '');

  const [aiPreview, setAiPreview] = useState(null);
  const [aiPreviewLoading, setAiPreviewLoading] = useState(false);
  const [aiPreviewError, setAiPreviewError] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    setDailyBudget(aiPreferences.dailyBudget || 150);
  }, [aiPreferences.dailyBudget]);

  useEffect(() => {
    if (preselectedWeekday !== null && preselectedWeekday !== undefined) {
      setWeekdays((prev) =>
        prev.includes(preselectedWeekday)
          ? prev
          : [...prev, preselectedWeekday].sort((a, b) => a - b)
      );
    }
  }, [preselectedWeekday]);

  useEffect(() => {
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    fetchCatalogueApi()
      .then((res) => {
        if (!active) return;
        const items = res.food_items || [];
        setCatalogueItems(items);
        if (items.length > 0 && !fixedFoodId) {
          const availableFirst = items.find(
            (i) => i.availability_status && i.restaurant_available
          );
          setFixedFoodId((availableFirst || items[0]).id);
        }
      })
      .catch((err) => {
        if (active) setCatalogueError(err.message || 'Could not load food catalogue');
      })
      .finally(() => {
        if (active) setCatalogueLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedFixedItem = useMemo(() => {
    const item = catalogueItems.find((i) => i.id === fixedFoodId) || null;
    if (!item) return null;
    const deliveryFee = Number(item.delivery_fee ?? 15);
    const totalPayable = Number(item.price) + deliveryFee + PLATFORM_FEE;
    return {
      ...item,
      deliveryFee,
      platformFee: PLATFORM_FEE,
      totalPayable,
    };
  }, [catalogueItems, fixedFoodId]);

  function toggleWeekday(dayId) {
    setFormError('');
    setWeekdays((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [...prev, dayId].sort((a, b) => a - b)
    );
  }

  async function handlePreviewAiPick() {
    setAiPreviewLoading(true);
    setAiPreviewError('');
    try {
      const res = await requestAiRecommendationApi({
        daily_budget: Number(dailyBudget),
        dietary_type: aiPreferences.dietaryType,
        preferred_cuisines: aiPreferences.preferredCuisines,
        disliked_items: aiPreferences.dislikedItems,
        meal_type: mealType,
        variety_preference: aiPreferences.varietyPreference,
      });
      setAiPreview(res);
    } catch (err) {
      setAiPreviewError(err.message || 'Could not preview AI pick');
      setAiPreview(null);
    } finally {
      setAiPreviewLoading(false);
    }
  }

  async function handleSaveRoutine(e) {
    e.preventDefault();
    if (submittingRef.current) return;

    setFormError('');
    setSuccessMsg('');

    if (!/^\d{2}:\d{2}$/.test(preferredTime)) {
      setFormError('Please enter a valid delivery time (HH:MM).');
      return;
    }
    if (weekdays.length === 0) {
      setFormError('Select at least one weekday for your meal routine.');
      return;
    }
    const budgetNum = Number(dailyBudget);
    if (!Number.isFinite(budgetNum) || budgetNum < 50) {
      setFormError('Daily budget must be at least ₹50.');
      return;
    }
    if (selectionMode === 'fixed') {
      if (!selectedFixedItem) {
        setFormError('Please select a dish from the catalogue.');
        return;
      }
      if (!selectedFixedItem.availability_status || !selectedFixedItem.restaurant_available) {
        setFormError('Selected dish is currently unavailable. Please choose an available dish.');
        return;
      }
      if (selectedFixedItem.totalPayable > budgetNum) {
        setFormError(
          `${selectedFixedItem.name} total (₹${selectedFixedItem.totalPayable} incl. fees) exceeds your ₹${budgetNum} budget.`
        );
        return;
      }
    }

    submittingRef.current = true;
    setSaving(true);
    try {
      if (selectionMode === 'ai') {
        await updateAiPreferences({
          ...aiPreferences,
          dailyBudget: budgetNum,
          mealType,
        });
      }

      const routineTitle =
        title.trim() ||
        `${selectionMode === 'ai' ? 'AI' : 'Fixed'} ${
          mealType === 'lunch' ? 'Lunch' : 'Dinner'
        } Routine`;

      const created = await createSchedule({
        title: routineTitle,
        mealType,
        preferredTime,
        weekdays,
        selectionMode,
        fixedFoodId: selectionMode === 'fixed' ? fixedFoodId : null,
        timezone: 'Asia/Kolkata',
      });

      setTitle('');
      setSuccessMsg(`Saved "${created.title}" to your weekly schedule.`);
    } catch (err) {
      setFormError(err.message || 'Failed to save meal routine');
    } finally {
      setSaving(false);
      submittingRef.current = false;
    }
  }

  return (
    <section aria-label="Meal routine builder" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="savor-eyebrow">Routine Builder</div>
          <h2 className="mt-0.5 savor-section-title">Configure a Recurring Meal</h2>
        </div>

        <Link
          to="/ai-config"
          className="inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Preferences
        </Link>
      </div>

      <form
        onSubmit={handleSaveRoutine}
        className="overflow-hidden rounded-savor border border-savor-border bg-savor-surface shadow-savor-card"
      >
        {/* Builder Header */}
        <div className="flex items-center justify-between border-b border-savor-border bg-savor-subtle px-4 py-3.5 min-[761px]:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-savor-sm bg-savor-activeBg text-savor-primary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <strong className="block text-sm font-bold text-savor-fg">
                Meal Routine Builder
              </strong>
              <span className="text-xs text-savor-secondary">
                Default timezone: Asia/Kolkata (IST)
              </span>
            </div>
          </div>
        </div>

        {/* Builder Content */}
        <div className="space-y-5 p-4 min-[761px]:p-6">
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-3.5 py-2.5 text-xs font-medium text-savor-errorFg"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-savor-sm border border-savor-aiBorder bg-savor-aiBg px-3.5 py-2.5 text-xs font-semibold text-savor-aiFg"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Optional Routine Name */}
          <div>
            <label
              htmlFor="routine-title"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
            >
              Routine Name (Optional)
            </label>
            <input
              id="routine-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Hostel Tue/Thu Lunch"
              className="h-10 w-full rounded-savor-sm border border-savor-input bg-savor-surface px-3.5 text-sm text-savor-fg focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
            />
          </div>

          {/* Row 1: Meal Type & Delivery Time */}
          <div className="grid gap-4 min-[761px]:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Meal Type
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-savor-sm bg-savor-mutedBg p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMealType('lunch');
                    setPreferredTime('13:00');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-savor-sm py-2 text-xs font-semibold transition-colors ${
                    mealType === 'lunch'
                      ? 'bg-savor-surface text-savor-primary shadow-sm'
                      : 'text-savor-secondary hover:text-savor-fg'
                  }`}
                >
                  <Sun className="h-4 w-4" aria-hidden="true" />
                  Lunch
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMealType('dinner');
                    setPreferredTime('20:00');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-savor-sm py-2 text-xs font-semibold transition-colors ${
                    mealType === 'dinner'
                      ? 'bg-savor-surface text-savor-primary shadow-sm'
                      : 'text-savor-secondary hover:text-savor-fg'
                  }`}
                >
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  Dinner
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="routine-delivery-time"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
              >
                Preferred Delivery Time
              </label>
              <input
                id="routine-delivery-time"
                type="time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="h-10 w-full rounded-savor-sm border border-savor-input bg-savor-surface px-3.5 text-sm font-semibold tabular-nums text-savor-fg focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
              />
            </div>
          </div>

          {/* Row 2: Weekday Chips */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Select Weekdays
            </span>
            <div className="flex flex-wrap gap-1.5 min-[761px]:gap-2">
              {WEEKDAY_CHIPS.map((day) => {
                const selected = weekdays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleWeekday(day.id)}
                    className={`rounded-savor-sm px-3 py-2 text-xs font-semibold transition-colors min-[761px]:px-3.5 ${
                      selected
                        ? 'bg-savor-ink text-savor-inverse'
                        : 'border border-savor-border bg-savor-subtle text-savor-secondary hover:border-savor-borderStrong'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Food Selection Mode */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Food Selection Mode
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSelectionMode('ai')}
                className={`flex items-start gap-2.5 rounded-savor-sm border p-3.5 text-left transition-colors ${
                  selectionMode === 'ai'
                    ? 'border-savor-aiFg bg-savor-aiBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <Sparkles
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    selectionMode === 'ai' ? 'text-savor-aiFg' : 'text-savor-muted'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-xs font-semibold text-savor-fg">AI Pick</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">
                    Budget &amp; diet-aware pick
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectionMode('fixed')}
                className={`flex items-start gap-2.5 rounded-savor-sm border p-3.5 text-left transition-colors ${
                  selectionMode === 'fixed'
                    ? 'border-savor-primary bg-savor-activeBg'
                    : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                }`}
              >
                <UtensilsCrossed
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    selectionMode === 'fixed' ? 'text-savor-primary' : 'text-savor-muted'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <div className="text-xs font-semibold text-savor-fg">Fixed Meal</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">
                    Repeat your chosen dish
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Mode Specific Panel */}
          {selectionMode === 'ai' ? (
            <div className="space-y-3 rounded-savor-sm border border-savor-border bg-savor-subtle p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="font-semibold text-savor-fg">
                    Preferences: {aiPreferences.dietaryType.toUpperCase()}
                  </span>
                  <span className="ml-2 text-savor-secondary">
                    • {aiPreferences.preferredCuisines.join(', ') || 'All cuisines'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={aiPreviewLoading}
                  onClick={handlePreviewAiPick}
                  className="inline-flex items-center gap-1.5 rounded-savor-sm bg-savor-aiBg px-3 py-1.5 text-xs font-semibold text-savor-aiFg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {aiPreviewLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  Preview AI Pick
                </button>
              </div>

              {aiPreviewError && (
                <p className="text-xs font-medium text-savor-errorFg">{aiPreviewError}</p>
              )}

              {aiPreview && (
                <div className="rounded-savor-sm border border-savor-border bg-savor-surface p-3 text-xs tabular-nums">
                  {aiPreview.recommended && aiPreview.food_item ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-savor-fg">{aiPreview.food_item.name}</strong>
                        <strong className="text-savor-primary">
                          ₹{aiPreview.pricing.total_payable}
                        </strong>
                      </div>
                      <div className="text-xs text-savor-secondary">
                        {aiPreview.food_item.restaurant_name} • Item ₹
                        {aiPreview.pricing.item_price} + Delivery ₹
                        {aiPreview.pricing.delivery_fee} + Platform ₹
                        {aiPreview.pricing.platform_fee}
                      </div>
                      <p className="mt-1 text-xs text-savor-secondary">{aiPreview.explanation}</p>
                    </>
                  ) : (
                    <p className="text-xs text-savor-warningFg">{aiPreview.explanation}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-savor-sm border border-savor-border bg-savor-subtle p-4">
              <label
                htmlFor="routine-fixed-dish"
                className="block text-xs font-semibold uppercase tracking-wide text-savor-secondary"
              >
                Choose Dish from Catalogue
              </label>

              {catalogueLoading ? (
                <div className="text-xs text-savor-secondary">Loading catalogue...</div>
              ) : catalogueError ? (
                <div className="text-xs text-savor-errorFg">{catalogueError}</div>
              ) : (
                <>
                  <select
                    id="routine-fixed-dish"
                    value={fixedFoodId}
                    onChange={(e) => setFixedFoodId(e.target.value)}
                    className="h-10 w-full rounded-savor-sm border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
                  >
                    {catalogueItems.map((item) => {
                      const total =
                        Number(item.price) + Number(item.delivery_fee ?? 15) + PLATFORM_FEE;
                      const unavail = !item.availability_status || !item.restaurant_available;
                      return (
                        <option key={item.id} value={item.id}>
                          {item.name} — {item.restaurant_name} (₹{total} incl. fees)
                          {unavail ? ' [Unavailable]' : ''}
                        </option>
                      );
                    })}
                  </select>

                  {selectedFixedItem && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-savor-sm border border-savor-border bg-savor-surface px-3.5 py-2.5 text-xs tabular-nums">
                      <div>
                        <div className="font-semibold text-savor-fg">{selectedFixedItem.name}</div>
                        <div className="text-xs text-savor-secondary">
                          {selectedFixedItem.restaurant_name} • Item ₹{selectedFixedItem.price} +
                          Delivery ₹{selectedFixedItem.deliveryFee} + Platform ₹
                          {selectedFixedItem.platformFee}
                        </div>
                      </div>
                      <strong className="text-sm font-bold text-savor-primary">
                        ₹{selectedFixedItem.totalPayable}
                      </strong>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Row 4: Budget Panel */}
          <div className="rounded-savor-sm border border-savor-border bg-savor-subtle p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-savor-sm bg-savor-activeBg text-savor-primary">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <strong className="block text-xs font-bold text-savor-fg">
                    Daily Total Budget (incl. fees)
                  </strong>
                  <span className="text-xs text-savor-secondary tabular-nums">
                    Includes food, delivery, and ₹{PLATFORM_FEE} platform fee.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-savor-secondary">₹</span>
                <input
                  type="number"
                  min={50}
                  max={1000}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  aria-label="Daily total budget in rupees"
                  className="h-9 w-20 rounded-savor-sm border border-savor-input bg-savor-surface px-2.5 text-right text-sm font-bold tabular-nums text-savor-primary focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
                />
              </div>
            </div>

            <input
              type="range"
              min={60}
              max={300}
              step={5}
              value={Math.min(300, Math.max(60, Number(dailyBudget) || 150))}
              onChange={(e) => setDailyBudget(Number(e.target.value))}
              aria-label="Daily budget slider"
              className="mt-3 w-full accent-savor-primary"
            />
          </div>

          {/* Fallback Information */}
          <div className="flex items-start gap-2.5 rounded-savor-sm bg-savor-aiBg px-3.5 py-2.5 text-xs leading-relaxed text-savor-aiFg">
            <Leaf className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              If the selected meal becomes unavailable, you will be offered an alternative and
              must approve it before ordering.
            </span>
          </div>
        </div>

        {/* Builder Footer */}
        <div className="flex flex-col justify-between gap-3 border-t border-savor-border bg-savor-subtle px-4 py-3.5 min-[761px]:flex-row min-[761px]:items-center min-[761px]:px-6">
          <p className="text-xs leading-relaxed text-savor-secondary">
            Your meal is planned in advance. You&apos;ll receive a reminder 30 minutes before
            delivery. Nothing is ordered without your confirmation.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-savor-sm bg-savor-primary px-5 py-2.5 text-xs font-semibold text-savor-inverse transition-colors hover:bg-savor-primaryHover disabled:opacity-50 min-[761px]:w-auto"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {saving ? 'Saving...' : 'Save Routine'}
          </button>
        </div>
      </form>
    </section>
  );
}
