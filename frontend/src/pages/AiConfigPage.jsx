import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Brain,
  CalendarPlus,
  Check,
  Flame,
  Plus,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  X,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  CUISINE_OPTIONS,
  DIETARY_OPTIONS,
  NUTRITION_OPTIONS,
  SPICE_LEVEL_OPTIONS,
} from '../utils/constants.js';
import { fetchPersonalizedRecommendationsApi } from '../services/aiService.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { TextInput } from '../components/ui/Input.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import MacroChips from '../components/ui/MacroChips.jsx';
import SmoothArrow from '../components/ui/SmoothArrow.jsx';

function formatSpiceLabel(spice) {
  if (spice === 'mild') return 'Mild';
  if (spice === 'spicy') return 'Spicy';
  return 'Medium';
}

export default function AiConfigPage() {
  const navigate = useNavigate();
  const {
    aiPreferences,
    preferencesLoading,
    preferencesError,
    refreshPreferences,
    updateAiPreferences,
    submitMealFeedback,
    getCatalogueItemById,
    showToast,
  } = useMealPlanner();

  const [dailyBudget, setDailyBudget] = useState(aiPreferences.dailyBudget);
  const [dietaryType, setDietaryType] = useState(aiPreferences.dietaryType);
  const [spiceLevel, setSpiceLevel] = useState(aiPreferences.spiceLevel || 'medium');
  const [nutritionFocus, setNutritionFocus] = useState(
    aiPreferences.nutritionFocus || 'balanced'
  );
  const [preferredCuisines, setPreferredCuisines] = useState(aiPreferences.preferredCuisines);
  const [dislikedItems, setDislikedItems] = useState(aiPreferences.dislikedItems);
  const [mealType, setMealType] = useState(aiPreferences.mealType);
  const [varietyPreference, setVarietyPreference] = useState(aiPreferences.varietyPreference);
  const [dislikeInput, setDislikeInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [picksLoading, setPicksLoading] = useState(false);
  const [picksError, setPicksError] = useState('');
  const [picks, setPicks] = useState([]);
  const [learnedProfile, setLearnedProfile] = useState(null);
  const [learningEnabled, setLearningEnabled] = useState(() => {
    try {
      return window.localStorage.getItem('swiggy_learning_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [feedbackBusyId, setFeedbackBusyId] = useState(null);

  const hasTemporaryChanges =
    Number(dailyBudget) !== Number(aiPreferences.dailyBudget) ||
    dietaryType !== aiPreferences.dietaryType ||
    spiceLevel !== (aiPreferences.spiceLevel || 'medium') ||
    nutritionFocus !== (aiPreferences.nutritionFocus || 'balanced') ||
    mealType !== aiPreferences.mealType ||
    [...(preferredCuisines || [])].sort().join(',') !==
      [...(aiPreferences.preferredCuisines || [])].sort().join(',');

  function resetToSaved() {
    setDailyBudget(aiPreferences.dailyBudget);
    setDietaryType(aiPreferences.dietaryType);
    setSpiceLevel(aiPreferences.spiceLevel || 'medium');
    setNutritionFocus(aiPreferences.nutritionFocus || 'balanced');
    setPreferredCuisines(aiPreferences.preferredCuisines);
    setDislikedItems(aiPreferences.dislikedItems);
    setMealType(aiPreferences.mealType);
    setVarietyPreference(aiPreferences.varietyPreference);
  }

  function toggleLearning() {
    setLearningEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('swiggy_learning_enabled', String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }

  useEffect(() => {
    setDailyBudget(aiPreferences.dailyBudget);
    setDietaryType(aiPreferences.dietaryType);
    setSpiceLevel(aiPreferences.spiceLevel || 'medium');
    setNutritionFocus(aiPreferences.nutritionFocus || 'balanced');
    setPreferredCuisines(aiPreferences.preferredCuisines);
    setDislikedItems(aiPreferences.dislikedItems);
    setMealType(aiPreferences.mealType);
    setVarietyPreference(aiPreferences.varietyPreference);
  }, [aiPreferences]);

  const loadPersonalizedPicks = useCallback(async () => {
    const parsedBudget = Number(dailyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 50) return;

    setPicksLoading(true);
    setPicksError('');
    try {
      const res = await fetchPersonalizedRecommendationsApi({
        mealType,
        limit: 6,
        dietaryType,
        spiceLevel,
        nutritionFocus,
        maxBudget: parsedBudget,
        preferredCuisines,
        useLearning: learningEnabled,
      });
      setPicks(Array.isArray(res.recommendations) ? res.recommendations : []);
      setLearnedProfile(res.learned_profile || null);
    } catch (err) {
      setPicksError(err.message || 'Could not refresh meal picks');
    } finally {
      setPicksLoading(false);
    }
  }, [
    dailyBudget,
    dietaryType,
    learningEnabled,
    mealType,
    nutritionFocus,
    preferredCuisines,
    spiceLevel,
  ]);

  // Live refresh whenever taste controls change (short debounce for budget typing)
  useEffect(() => {
    if (preferencesLoading) return;
    const timer = window.setTimeout(() => {
      loadPersonalizedPicks();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadPersonalizedPicks, preferencesLoading]);

  function toggleCuisine(cuisine) {
    setPreferredCuisines((prev) =>
      prev.includes(cuisine) ? prev.filter((c) => c !== cuisine) : [...prev, cuisine]
    );
  }

  function addDislikedItem(e) {
    e.preventDefault();
    const trimmed = dislikeInput.trim();
    if (!trimmed) return;
    if (!dislikedItems.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      setDislikedItems((prev) => [...prev, trimmed]);
    }
    setDislikeInput('');
  }

  function removeDislikedItem(item) {
    setDislikedItems((prev) => prev.filter((d) => d !== item));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    setSaveError('');
    const parsedBudget = Number(dailyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 50) {
      setSaveError('Daily total budget must be at least ₹50.');
      return;
    }
    setSaving(true);
    try {
      await updateAiPreferences({
        dailyBudget: parsedBudget,
        dietaryType,
        spiceLevel,
        nutritionFocus,
        preferredCuisines,
        dislikedItems,
        mealType,
        varietyPreference,
      });
      await loadPersonalizedPicks();
    } catch (err) {
      const msg = err.message || 'Failed to save preferences';
      setSaveError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleNotForMe(dish) {
    if (!dish?.id || feedbackBusyId) return;
    setFeedbackBusyId(dish.id);
    try {
      await submitMealFeedback({ foodItemId: dish.id, action: 'dislike' });
      setPicks((prev) => prev.filter((p) => p.id !== dish.id));
      await loadPersonalizedPicks();
    } finally {
      setFeedbackBusyId(null);
    }
  }

  if (preferencesLoading) {
    return (
      <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <LoadingState message="Loading your taste profile..." />
      </main>
    );
  }

  if (preferencesError) {
    return (
      <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
        <ErrorState
          title="Could not load preferences"
          description={preferencesError}
          onRetry={refreshPreferences}
        />
      </main>
    );
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Food Preferences</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Tap your taste profile and watch your picks update live.
          </p>
        </div>
        <Link
          to="/fixed-food?filter=picked"
          className="group inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
        >
          <span>Browse full menu</span>
          <SmoothArrow size="xs" />
        </Link>
      </div>

      {/* Preferences Form */}
      <Card as="form" onSubmit={handleSave} className="space-y-6 p-6">
        {saveError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{saveError}</span>
          </div>
        )}

        {/* Row 1: Diet + Meal Type */}
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Diet
            </span>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={dietaryType === opt.id}
                  onClick={() => setDietaryType(opt.id)}
                  className={`h-9 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    dietaryType === opt.id
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Default Meal
            </span>
            <div className="grid grid-cols-2 gap-2">
              {['lunch', 'dinner'].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mealType === m}
                  onClick={() => setMealType(m)}
                  className={`h-9 rounded-full border text-xs font-semibold capitalize transition-colors ${
                    mealType === m
                      ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                      : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle hover:text-savor-fg'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Spice Level */}
        <div>
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Spice level
          </span>
          <div className="grid gap-2 sm:grid-cols-3">
            {SPICE_LEVEL_OPTIONS.map((sp, idx) => {
              const active = spiceLevel === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSpiceLevel(sp.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <div>
                    <div
                      className={`text-xs font-bold ${
                        active ? 'text-savor-softFg' : 'text-savor-fg'
                      }`}
                    >
                      {sp.label}
                    </div>
                    <div className="mt-0.5 text-xs text-savor-secondary">{sp.desc}</div>
                  </div>
                  <span className="flex shrink-0 items-center" aria-hidden="true">
                    {Array.from({ length: idx + 1 }).map((_, i) => (
                      <Flame
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          active ? 'text-savor-primary' : 'text-savor-muted'
                        }`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Nutrition Goal */}
        <div>
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
            Nutrition focus
          </span>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {NUTRITION_OPTIONS.map((opt) => {
              const active = nutritionFocus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setNutritionFocus(opt.id)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-savor-softBorder bg-savor-softBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <div
                    className={`text-xs font-bold ${
                      active ? 'text-savor-softFg' : 'text-savor-fg'
                    }`}
                  >
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-xs text-savor-secondary">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 4: Budget */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="budget-slider"
              className="text-xs font-semibold uppercase tracking-wide text-savor-secondary"
            >
              Per-meal budget (incl. delivery)
            </label>
            <span className="text-base font-bold tabular-nums text-savor-primary">
              ₹
              {Number.isFinite(Number(dailyBudget)) && Number(dailyBudget) > 0
                ? Number(dailyBudget).toLocaleString('en-IN')
                : 0}
            </span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              id="budget-slider"
              type="range"
              min={50}
              max={Math.max(500, Number(dailyBudget) || 500)}
              step={10}
              value={Math.max(50, Number(dailyBudget) || 50)}
              onChange={(e) => setDailyBudget(Number(e.target.value))}
              className="w-full flex-1 accent-savor-primary"
            />
            <div className="flex h-10 items-center rounded-savor-sm border border-savor-input bg-savor-surface px-3 focus-within:border-savor-primary focus-within:ring-2 focus-within:ring-savor-primary/20 sm:w-32">
              <span className="mr-1 text-sm font-semibold text-savor-secondary">₹</span>
              <input
                id="budget-input"
                aria-label="Custom daily budget in INR"
                type="number"
                min={50}
                step={1}
                value={dailyBudget}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDailyBudget(raw === '' ? '' : Number(raw));
                }}
                className="w-full bg-transparent text-sm font-bold tabular-nums text-savor-fg outline-none"
              />
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            {[115, 135, 150, 180, 220, 300].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDailyBudget(preset)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  Number(dailyBudget) === preset
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-transparent bg-savor-mutedBg text-savor-secondary hover:bg-savor-hover hover:text-savor-fg'
                }`}
              >
                ₹{preset}
              </button>
            ))}
          </div>
        </div>

        {/* Row 5: Favorite Cuisines + Skips */}
        <div className="grid gap-5 border-t border-savor-border pt-5 md:grid-cols-2">
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Favorite cuisines
            </span>
            <div className="flex flex-wrap gap-2">
              {CUISINE_OPTIONS.map((cuisine) => {
                const active = preferredCuisines.includes(cuisine);
                return (
                  <button
                    key={cuisine}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleCuisine(cuisine)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {cuisine}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Ingredients to skip
            </span>
            <div className="flex gap-2">
              <TextInput
                type="text"
                value={dislikeInput}
                onChange={(e) => setDislikeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addDislikedItem(e);
                }}
                placeholder="e.g., Mushroom, Brinjal..."
                aria-label="Add disliked food item"
                className="flex-1"
              />
              <Button variant="secondary" size="md" onClick={addDislikedItem} className="h-10">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </Button>
            </div>
            {(dislikedItems.length > 0 || (aiPreferences.dislikedFoodIds || []).length > 0) && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {dislikedItems.map((item) => (
                  <Badge key={item} tone="error" className="gap-1.5 pr-1.5">
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => removeDislikedItem(item)}
                      aria-label={`Remove ${item}`}
                      className="rounded-full p-0.5 hover:bg-savor-errorBorder/40"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </Badge>
                ))}
                {(aiPreferences.dislikedFoodIds || []).map((foodId) => {
                  const food = getCatalogueItemById(foodId);
                  return (
                    <Badge key={foodId} tone="warning" className="gap-1.5 pr-1.5">
                      <span>{food?.name || 'Avoided dish'}</span>
                      <button
                        type="button"
                        disabled={Boolean(feedbackBusyId)}
                        onClick={async () => {
                          setFeedbackBusyId(foodId);
                          try {
                            await submitMealFeedback({ foodItemId: foodId, action: 'clear' });
                            await loadPersonalizedPicks();
                          } finally {
                            setFeedbackBusyId(null);
                          }
                        }}
                        aria-label={`Un-avoid ${food?.name || foodId}`}
                        className="rounded-full p-0.5 hover:bg-savor-warningBorder/40"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {hasTemporaryChanges && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-savor-sm border border-savor-primary/30 bg-savor-primaryTint px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-savor-fg">
              Temporary preview active. Your saved defaults are unchanged until you save.
            </span>
            <button
              type="button"
              onClick={resetToSaved}
              className="inline-flex items-center gap-1 font-semibold text-savor-primary hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to saved
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-savor-border pt-4">
          <Link
            to="/create-schedule"
            className="group inline-flex items-center gap-1 text-xs font-semibold text-savor-primary hover:underline"
          >
            <span>Use in Create Schedule</span>
            <SmoothArrow size="xs" />
          </Link>
          <Button type="submit" loading={saving}>
            {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving...' : 'Save Preferences'}
          </Button>
        </div>
      </Card>

      {/* Preference Learning Control Card */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-savor-primaryTint text-savor-primary">
              <Brain className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-savor-fg">What Autopilot learns</h2>
              <p className="text-xs text-savor-secondary">
                {learningEnabled
                  ? 'Uses your repeated orders and skips to rank future suggestions.'
                  : 'Learning paused. Showing picks using only your saved preferences.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={learningEnabled}
            onClick={toggleLearning}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
              learningEnabled
                ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
            }`}
          >
            {learningEnabled ? 'Learning On' : 'Learning Paused'}
          </button>
        </div>

        {learningEnabled && learnedProfile && (
          <div className="grid gap-3 border-t border-savor-border pt-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl bg-savor-subtle p-3">
              <p className="font-semibold text-savor-fg">Top cuisines</p>
              {learnedProfile.top_cuisines?.length > 0 ? (
                <p className="mt-1 text-savor-secondary">
                  {learnedProfile.top_cuisines.map((c) => `${c.cuisine} (${c.count})`).join(', ')}
                </p>
              ) : (
                <p className="mt-1 text-savor-muted">Builds as you confirm meals</p>
              )}
            </div>

            <div className="rounded-xl bg-savor-subtle p-3">
              <p className="font-semibold text-savor-fg">Inferred spice</p>
              <p className="mt-1 text-savor-secondary">
                {learnedProfile.inferred_spice_level
                  ? formatSpiceLabel(learnedProfile.inferred_spice_level)
                  : formatSpiceLabel(spiceLevel)}
              </p>
            </div>

            <div className="rounded-xl bg-savor-subtle p-3">
              <p className="font-semibold text-savor-fg">Skipped often</p>
              {learnedProfile.frequently_skipped?.length > 0 ? (
                <p className="mt-1 text-savor-secondary">
                  {learnedProfile.frequently_skipped
                    .map((d) => `${d.name} (${d.count}x)`)
                    .join(', ')}
                </p>
              ) : (
                <p className="mt-1 text-savor-muted">None flagged yet</p>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Live "Picked for You" Visual Discovery Section */}
      <section aria-label="Picked for you" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-lg font-bold text-savor-fg">Picked for You</h2>
          </div>
          <span className="text-xs font-medium text-savor-secondary tabular-nums">
            {picks.length} {picks.length === 1 ? 'match' : 'matches'} · updates live
          </span>
        </div>

        {picksLoading && picks.length === 0 ? (
          <LoadingState message="Picking dishes for your taste..." />
        ) : picksError ? (
          <ErrorState
            title="Could not load picks"
            description={picksError}
            onRetry={loadPersonalizedPicks}
          />
        ) : picks.length === 0 ? (
          <EmptyState
            title="No exact matches yet"
            description="Try raising your budget or loosening a diet or dislike filter."
            actionLabel="Refresh picks"
            onAction={loadPersonalizedPicks}
          />
        ) : (
          <div
            className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 transition-opacity ${
              picksLoading ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {picks.map((dish) => {
              const reason = Array.isArray(dish.reason_tags) ? dish.reason_tags[0] : null;
              const isBusy = feedbackBusyId === dish.id;
              return (
                <Card
                  key={dish.id}
                  as="article"
                  interactive
                  className="group flex flex-col overflow-hidden"
                >
                  <DishPhoto dish={dish} className="aspect-[16/10] w-full rounded-none">
                    {reason && (
                      <div className="absolute left-3 top-3">
                        <span className="inline-flex items-center rounded-full border border-savor-border bg-savor-surface px-2.5 py-1 text-xs font-bold text-savor-primary shadow-sm">
                          {reason}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleNotForMe(dish)}
                      aria-label={`Not for me: ${dish.name}`}
                      title="Not for me"
                      className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-savor-border bg-savor-surface text-savor-secondary shadow-sm transition-colors hover:border-savor-errorBorder hover:bg-savor-errorBg hover:text-savor-errorFg focus:outline-none focus-visible:ring-2 focus-visible:ring-savor-primary"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </DishPhoto>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start gap-1.5">
                        <div className="mt-1 shrink-0">
                          <FoodTypeBadge dish={dish} />
                        </div>
                        <h3 className="line-clamp-1 text-sm font-bold text-savor-fg">
                          {dish.name}
                        </h3>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-savor-secondary">
                        {dish.restaurant_name}
                      </p>
                      <div className="mt-2 inline-flex items-center rounded-full bg-savor-subtle px-2.5 py-0.5 text-xs font-medium text-savor-secondary tabular-nums">
                        {dish.approx_protein_grams}g protein · {formatSpiceLabel(dish.spice_level)}
                      </div>
                      <MacroChips dish={dish} className="mt-1.5" />
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-savor-border pt-3">
                      <span className="text-base font-bold tabular-nums text-savor-fg">
                        ₹{dish.total_payable}
                      </span>
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate(`/create-schedule?dish=${encodeURIComponent(dish.id)}`)
                        }
                      >
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        Schedule
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
