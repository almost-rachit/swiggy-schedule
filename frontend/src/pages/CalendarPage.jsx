import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarOff, Plus } from 'lucide-react';
import MealCalendar from '../components/MealCalendar.jsx';
import AvailabilityModal from '../components/AvailabilityModal.jsx';
import AutoSkipSuggestionBar from '../components/AutoSkipSuggestionBar.jsx';
import Button, { buttonClasses } from '../components/ui/Button.jsx';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  applySkipSuggestionApi,
  createAvailabilityApi,
  deleteAvailabilityApi,
  dismissSkipSuggestionApi,
  fetchAvailabilityApi,
} from '../services/availabilityService.js';

export default function CalendarPage() {
  const {
    schedules,
    refreshConfirmations,
    refreshBudget,
    showToast,
  } = useMealPlanner();

  const [availability, setAvailability] = useState({
    periods: [],
    suggestions: [],
    wasteStats: { mealsSkippedEarly: 0, moneySaved: 0, estimatedFoodSavedGrams: 0 },
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [busySuggestion, setBusySuggestion] = useState(false);

  const loadAvailability = useCallback(async () => {
    try {
      const data = await fetchAvailabilityApi();
      setAvailability(data);
    } catch {
      // Non-fatal background load
    }
  }, []);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  async function handleSavePeriod(payload) {
    const res = await createAvailabilityApi(payload);
    setAvailability(res.overview);
    await Promise.all([refreshConfirmations(), refreshBudget()]);
    showToast(
      res.skippedCount > 0
        ? `Paused dates · Skipped ${res.skippedCount} meal${res.skippedCount === 1 ? '' : 's'} (~${res.estimatedFoodSavedGrams}g saved)`
        : 'Away window saved.',
      'success'
    );
  }

  async function handleDeletePeriod(periodId) {
    const res = await deleteAvailabilityApi(periodId);
    setAvailability(res.overview);
    await Promise.all([refreshConfirmations(), refreshBudget()]);
    showToast(
      res.restoredCount > 0
        ? `Resumed early · Restored ${res.restoredCount} meal${res.restoredCount === 1 ? '' : 's'}`
        : 'Away window removed.',
      'info'
    );
  }

  async function handleApplySuggestion(suggestion) {
    setBusySuggestion(true);
    try {
      const res = await applySkipSuggestionApi(suggestion);
      setAvailability(res.overview);
      await Promise.all([refreshConfirmations(), refreshBudget()]);
      showToast(
        `Skipped ${res.skippedCount} meal${res.skippedCount === 1 ? '' : 's'} · ₹${res.estimatedSavings} & ~${res.estimatedFoodSavedGrams}g food saved`,
        'success'
      );
    } finally {
      setBusySuggestion(false);
    }
  }

  async function handleDismissSuggestion(suggestionId) {
    const res = await dismissSkipSuggestionApi(suggestionId);
    setAvailability(res.overview);
  }

  const topSuggestion = availability.suggestions?.[0] || null;

  return (
    <main className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Calendar</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            See every scheduled meal, confirmed order, and holiday at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setModalOpen(true)}
            className="min-h-[40px]"
          >
            <CalendarOff className="h-4 w-4" aria-hidden="true" />
            <span>Mark away</span>
          </Button>
          <Link
            to="/create-schedule"
            className={buttonClasses({ className: 'min-h-[40px] shrink-0 px-4' })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Schedule</span>
          </Link>
        </div>
      </div>

      {topSuggestion && (
        <AutoSkipSuggestionBar
          suggestion={topSuggestion}
          busy={busySuggestion}
          onSkip={handleApplySuggestion}
          onDismiss={handleDismissSuggestion}
        />
      )}

      {availability.periods?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {availability.periods.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-savor-softBorder bg-savor-softBg px-3 py-1 text-xs font-semibold text-savor-softFg tabular-nums"
            >
              <CalendarOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {p.label} · {p.start_date === p.end_date ? p.start_date : `${p.start_date} to ${p.end_date}`}
              </span>
            </span>
          ))}
        </div>
      )}

      <MealCalendar />

      <AvailabilityModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        mode="away"
        periods={availability.periods || []}
        schedules={schedules}
        onSavePeriod={handleSavePeriod}
        onDeletePeriod={handleDeletePeriod}
      />
    </main>
  );
}
