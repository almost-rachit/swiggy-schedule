import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Plus, Sparkles, Utensils, X } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import { CUISINE_OPTIONS } from '../utils/constants.js';
import { requestAiRecommendationApi } from '../services/aiService.js';
import { EmptyState, ErrorState, LoadingState } from '../components/StateFeedback.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { TextInput } from '../components/ui/Input.jsx';

export default function AiConfigPage() {
  const {
    aiPreferences,
    preferencesLoading,
    preferencesError,
    refreshPreferences,
    updateAiPreferences,
    showToast,
  } = useMealPlanner();

  const [dailyBudget, setDailyBudget] = useState(aiPreferences.dailyBudget);
  const [dietaryType, setDietaryType] = useState(aiPreferences.dietaryType);
  const [preferredCuisines, setPreferredCuisines] = useState(aiPreferences.preferredCuisines);
  const [dislikedItems, setDislikedItems] = useState(aiPreferences.dislikedItems);
  const [mealType, setMealType] = useState(aiPreferences.mealType);
  const [varietyPreference, setVarietyPreference] = useState(aiPreferences.varietyPreference);
  const [dislikeInput, setDislikeInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [recommendation, setRecommendation] = useState(null);

  useEffect(() => {
    setDailyBudget(aiPreferences.dailyBudget);
    setDietaryType(aiPreferences.dietaryType);
    setPreferredCuisines(aiPreferences.preferredCuisines);
    setDislikedItems(aiPreferences.dislikedItems);
    setMealType(aiPreferences.mealType);
    setVarietyPreference(aiPreferences.varietyPreference);
  }, [aiPreferences]);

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
        preferredCuisines,
        dislikedItems,
        mealType,
        varietyPreference,
      });
    } catch (err) {
      const msg = err.message || 'Failed to save AI preferences';
      setSaveError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleFetchRecommendation() {
    if (recLoading) return;
    setRecError('');
    const parsedBudget = Number(dailyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 50) {
      setRecError('Daily total budget must be at least ₹50.');
      return;
    }
    setRecLoading(true);
    try {
      const res = await requestAiRecommendationApi({
        daily_budget: parsedBudget,
        dietary_type: dietaryType,
        preferred_cuisines: preferredCuisines,
        disliked_items: dislikedItems,
        meal_type: mealType,
        variety_preference: varietyPreference,
      });
      setRecommendation(res);
    } catch (err) {
      const msg = err.message || 'Could not fetch AI recommendation';
      setRecError(msg);
      setRecommendation(null);
      showToast(msg, 'error');
    } finally {
      setRecLoading(false);
    }
  }

  if (preferencesLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
        <LoadingState message="Loading your AI food preferences..." />
      </main>
    );
  }

  if (preferencesError) {
    return (
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
        <ErrorState
          title="Could not load AI preferences"
          description={preferencesError}
          onRetry={refreshPreferences}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 lg:px-8 lg:pb-12">
      <div className="mb-6">
        <div className="savor-eyebrow">Smart Meal Preferences</div>
        <h1 className="mt-1 savor-page-title">AI Food Configuration</h1>
        <p className="mt-1 text-xs text-savor-secondary sm:text-sm">
          Configure your daily budget (including delivery &amp; platform fees), dietary rules,
          cuisines, and variety preferences. Gemini recommends only verified catalogue meals.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Preferences Form */}
        <Card
          as="form"
          onSubmit={handleSave}
          className="space-y-6 p-6 lg:col-span-2"
        >
          {saveError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-savor-sm border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          )}

          {/* Daily Budget */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="budget-slider"
                className="text-xs font-semibold uppercase tracking-wide text-savor-secondary"
              >
                Daily Total Budget (incl. fees)
              </label>
              <span className="text-lg font-bold tabular-nums text-savor-primary">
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
                max={Math.max(10000, Number(dailyBudget) || 10000)}
                step={10}
                value={Math.max(50, Number(dailyBudget) || 50)}
                onChange={(e) => setDailyBudget(Number(e.target.value))}
                className="w-full flex-1 accent-savor-primary"
              />
              <div className="flex h-10 items-center rounded-savor-sm border border-savor-input bg-savor-surface px-3 focus-within:border-savor-primary focus-within:ring-2 focus-within:ring-savor-primary/20 sm:w-36">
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

            {(!Number.isFinite(Number(dailyBudget)) || Number(dailyBudget) < 50) && (
              <p className="mt-1.5 text-xs font-medium text-savor-errorFg">
                Enter a valid budget of at least ₹50.
              </p>
            )}

            <div className="mt-2.5 flex flex-wrap gap-2">
              {[100, 150, 200, 300, 500, 1000, 2000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDailyBudget(preset)}
                  className={`rounded-savor-sm px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    Number(dailyBudget) === preset
                      ? 'bg-savor-primary text-savor-inverse'
                      : 'bg-savor-mutedBg text-savor-secondary hover:bg-savor-hover hover:text-savor-fg'
                  }`}
                >
                  ₹{preset.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          {/* Dietary & Meal Type */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Dietary Preference
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'veg', label: 'Veg' },
                  { id: 'non_veg', label: 'Non-Veg' },
                  { id: 'any', label: 'Any' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDietaryType(opt.id)}
                    className={`h-10 rounded-savor-sm border text-xs font-semibold transition-colors ${
                      dietaryType === opt.id
                        ? 'border-savor-primary bg-savor-activeBg text-savor-activeFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
                Default Meal Type
              </span>
              <div className="grid grid-cols-2 gap-2">
                {['lunch', 'dinner'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMealType(m)}
                    className={`h-10 rounded-savor-sm border text-xs font-semibold capitalize transition-colors ${
                      mealType === m
                        ? 'border-savor-primary bg-savor-activeBg text-savor-activeFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Preferred Cuisines */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Preferred Cuisines
            </span>
            <div className="flex flex-wrap gap-2">
              {CUISINE_OPTIONS.map((cuisine) => {
                const active = preferredCuisines.includes(cuisine);
                return (
                  <button
                    key={cuisine}
                    type="button"
                    onClick={() => toggleCuisine(cuisine)}
                    className={`rounded-savor-sm border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-savor-primary bg-savor-activeBg text-savor-activeFg'
                        : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                    }`}
                  >
                    {cuisine}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Variety Preference */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Food Variety Preference
            </span>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { id: 'high_variety', label: 'High Variety', desc: 'Avoid recent repeats' },
                { id: 'balanced', label: 'Balanced', desc: 'Mix favorites & new' },
                { id: 'comfort_repeats', label: 'Comfort Repeats', desc: 'Stick to top picks' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVarietyPreference(v.id)}
                  className={`rounded-savor-sm border p-3 text-left transition-colors ${
                    varietyPreference === v.id
                      ? 'border-savor-primary bg-savor-activeBg'
                      : 'border-savor-border bg-savor-surface hover:bg-savor-subtle'
                  }`}
                >
                  <div className="text-xs font-semibold text-savor-fg">{v.label}</div>
                  <div className="mt-0.5 text-xs text-savor-secondary">{v.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Disliked Items */}
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-savor-secondary">
              Disliked Food Items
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
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-savor-border pt-4">
            <Link
              to="/create-schedule"
              className="text-xs font-semibold text-savor-primary hover:underline"
            >
              Use in Create Schedule →
            </Link>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                loading={recLoading}
                onClick={handleFetchRecommendation}
                className="border-savor-aiBorder bg-savor-aiBg text-savor-aiFg hover:bg-savor-aiBorder/40"
              >
                {!recLoading && <Sparkles className="h-4 w-4" aria-hidden="true" />}
                Get AI Recommendation
              </Button>
              <Button type="submit" loading={saving}>
                {!saving && <Check className="h-4 w-4" aria-hidden="true" />}
                {saving ? 'Saving...' : 'Save Preferences'}
              </Button>
            </div>
          </div>
        </Card>

        {/* Backend AI Recommendation Panel */}
        <Card as="aside" className="h-fit min-w-0 space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-savor-aiFg">
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>AI Meal Recommendation</span>
            </div>
            {recommendation?.source && (
              <Badge tone="neutral">
                {recommendation.source === 'gemini_api' ? 'Gemini AI' : 'Validated Engine'}
              </Badge>
            )}
          </div>

          {recLoading ? (
            <LoadingState message="Finding the best meal within your budget..." />
          ) : recError ? (
            <ErrorState
              title="Recommendation Failed"
              description={recError}
              onRetry={handleFetchRecommendation}
            />
          ) : !recommendation ? (
            <EmptyState
              title="Test your AI preferences"
              description="Click 'Get AI Recommendation' to see a validated meal pick with full price breakdown."
              actionLabel="Get AI Recommendation"
              onAction={handleFetchRecommendation}
            />
          ) : recommendation.fallback || !recommendation.recommended ? (
            <div className="rounded-savor-sm border border-savor-warningBorder bg-savor-warningBg p-4 text-xs text-savor-warningFg">
              <div className="font-bold">No Eligible Meal Found</div>
              <p className="mt-1 leading-relaxed">{recommendation.explanation}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-savor-sm border border-savor-aiBorder bg-savor-aiBg p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge
                      tone={recommendation.food_item.dietary_type === 'veg' ? 'ai' : 'error'}
                      className="bg-savor-surface uppercase"
                    >
                      {recommendation.food_item.dietary_type === 'veg' ? 'Veg' : 'Non-Veg'}
                    </Badge>
                    <h2 className="mt-2 text-base font-bold text-savor-fg">
                      {recommendation.food_item.name}
                    </h2>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
                      <Utensils className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                      {recommendation.food_item.restaurant_name}
                    </div>
                  </div>
                </div>

                {/* Price & Fee Breakdown */}
                <dl className="mt-4 space-y-1.5 border-t border-savor-aiBorder pt-3 text-xs tabular-nums">
                  <div className="flex justify-between">
                    <dt className="text-savor-secondary">Item Price</dt>
                    <dd className="font-semibold text-savor-fg">
                      ₹{recommendation.pricing.item_price}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-savor-secondary">Delivery Fee</dt>
                    <dd className="font-semibold text-savor-fg">
                      ₹{recommendation.pricing.delivery_fee}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-savor-secondary">Platform Fee</dt>
                    <dd className="font-semibold text-savor-fg">
                      ₹{recommendation.pricing.platform_fee}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-savor-aiBorder pt-1.5 text-sm font-bold">
                    <dt className="text-savor-fg">Total Payable</dt>
                    <dd className="text-savor-primary">₹{recommendation.pricing.total_payable}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-savor-sm border border-savor-border bg-savor-subtle p-3.5 text-xs">
                <div className="font-semibold text-savor-fg">Why this meal was selected</div>
                <p className="mt-1 leading-relaxed text-savor-secondary">
                  {recommendation.explanation}
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
