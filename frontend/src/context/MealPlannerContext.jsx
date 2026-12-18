import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_AI_PREFERENCES, PLATFORM_FEE } from '../utils/constants.js';
import { useAuth } from './AuthContext.jsx';
import {
  createScheduleApi,
  deleteScheduleApi,
  fetchCatalogueApi,
  fetchSchedulesApi,
  skipScheduleDateApi,
  toggleScheduleApi,
  unskipScheduleDateApi,
  updateScheduleApi,
} from '../services/scheduleService.js';
import { fetchPreferencesApi, savePreferencesApi } from '../services/aiService.js';
import {
  approveAlternativeApi,
  confirmOccurrenceApi,
  fetchConfirmationsApi,
  fetchOrderHistoryApi,
  skipOccurrenceApi,
  unskipOccurrenceApi,
} from '../services/confirmationService.js';

const MealPlannerContext = createContext(null);

function mapBackendSchedule(s) {
  return {
    id: s.id,
    title: s.title || `${s.meal_type === 'lunch' ? 'Lunch' : 'Dinner'} Schedule`,
    mealType: s.meal_type,
    preferredTime: s.preferred_time,
    weekdays: s.weekdays || [],
    selectionMode: s.selection_mode,
    fixedFoodId: s.fixed_food_item_id || null,
    fixedFoodItem: s.fixed_food_item || null,
    paymentMethod: s.payment_method || 'upi',
    active: Boolean(s.active),
    timezone: s.timezone || 'Asia/Kolkata',
    startDate: s.start_date || null,
    endDate: s.end_date || null,
    aiBudget:
      s.ai_budget !== null && s.ai_budget !== undefined ? Number(s.ai_budget) : null,
    savedDishPrice:
      s.saved_dish_price !== null && s.saved_dish_price !== undefined
        ? Number(s.saved_dish_price)
        : null,
    currentDishPrice:
      s.current_dish_price !== null && s.current_dish_price !== undefined
        ? Number(s.current_dish_price)
        : null,
    priceChanged: Boolean(s.price_changed),
    dishUnavailable: Boolean(s.dish_unavailable),
    skippedDates: Array.isArray(s.skipped_dates) ? s.skipped_dates : [],
    holidayWarnings: Array.isArray(s.holiday_warnings) ? s.holiday_warnings : [],
    upcomingOccurrences: Array.isArray(s.upcoming_occurrences)
      ? s.upcoming_occurrences
      : [],
    upcomingOccurrencesCount: s.upcoming_occurrences_count ?? 0,
    createdAt: s.created_at,
  };
}

function enrichCatalogueItem(item) {
  const deliveryFee = Number(item.delivery_fee ?? 15);
  const price = Number(item.price || 0);
  const totalPayable = price + deliveryFee + PLATFORM_FEE;
  const available = Boolean(item.availability_status) && Boolean(item.restaurant_available);
  return {
    ...item,
    price,
    deliveryFee,
    platformFee: PLATFORM_FEE,
    totalPayable,
    available,
    dietaryType: item.dietary_type,
    restaurantName: item.restaurant_name || 'Partner Restaurant',
    restaurantRating: Number(item.restaurant_rating ?? 4.2),
    etaMinutes: Number(item.eta_minutes ?? 25),
    cuisine: item.cuisine || 'Indian',
  };
}

export function MealPlannerProvider({ children }) {
  const { user } = useAuth();

  const [catalogueItems, setCatalogueItems] = useState([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');

  const [schedules, setSchedules] = useState([]);
  const [schedulesLoading, setSchedulesLoading] = useState(true);
  const [schedulesError, setSchedulesError] = useState('');

  const [aiPreferences, setAiPreferences] = useState(DEFAULT_AI_PREFERENCES);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [preferencesError, setPreferencesError] = useState('');

  const [confirmations, setConfirmations] = useState([]);
  const [confirmationsLoading, setConfirmationsLoading] = useState(true);
  const [confirmationsError, setConfirmationsError] = useState('');

  const [orderHistory, setOrderHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');

  const [selectedFixedFoodId, setSelectedFixedFoodId] = useState('');
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    const durationMs = type === 'error' || type === 'warning' ? 6000 : 3500;
    setToast({ message, type, id });
    toastTimerRef.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refreshCatalogue = useCallback(async () => {
    setCatalogueLoading(true);
    setCatalogueError('');
    try {
      const res = await fetchCatalogueApi();
      const enriched = (res.food_items || []).map(enrichCatalogueItem);
      setCatalogueItems(enriched);
      setSelectedFixedFoodId((prev) => {
        if (prev && enriched.some((item) => item.id === prev)) return prev;
        const firstAvailable = enriched.find((item) => item.available) || enriched[0];
        return firstAvailable ? firstAvailable.id : '';
      });
    } catch (err) {
      setCatalogueError(err.message || 'Could not load food catalogue from backend');
    } finally {
      setCatalogueLoading(false);
    }
  }, []);

  const refreshSchedules = useCallback(async () => {
    setSchedulesLoading(true);
    setSchedulesError('');
    try {
      const data = await fetchSchedulesApi();
      setSchedules((data.schedules || []).map(mapBackendSchedule));
    } catch (err) {
      setSchedulesError(err.message || 'Could not load schedules from backend');
    } finally {
      setSchedulesLoading(false);
    }
  }, []);

  const refreshConfirmations = useCallback(async () => {
    setConfirmationsLoading(true);
    setConfirmationsError('');
    try {
      const data = await fetchConfirmationsApi();
      setConfirmations(data.confirmations || []);
    } catch (err) {
      setConfirmationsError(err.message || 'Could not load confirmations');
    } finally {
      setConfirmationsLoading(false);
    }
  }, []);

  const refreshOrderHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const data = await fetchOrderHistoryApi();
      setOrderHistory(data.order_history || []);
    } catch (err) {
      setHistoryError(err.message || 'Could not load order history from backend');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const refreshPreferences = useCallback(async () => {
    setPreferencesLoading(true);
    setPreferencesError('');
    try {
      const res = await fetchPreferencesApi();
      if (res?.preferences) {
        const p = res.preferences;
        setAiPreferences({
          dailyBudget: Number(p.daily_budget ?? 150),
          dietaryType: p.dietary_type || 'veg',
          preferredCuisines: p.preferred_cuisines || [],
          dislikedItems: p.disliked_items || [],
          mealType: p.meal_type || 'lunch',
          varietyPreference: p.variety_preference || 'balanced',
        });
      }
    } catch (err) {
      setPreferencesError(err.message || 'Could not load AI food preferences');
    } finally {
      setPreferencesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCatalogue();
  }, [refreshCatalogue]);

  useEffect(() => {
    if (!user) {
      setSchedules([]);
      setConfirmations([]);
      setOrderHistory([]);
      setAiPreferences(DEFAULT_AI_PREFERENCES);
      setSchedulesLoading(false);
      setConfirmationsLoading(false);
      setHistoryLoading(false);
      setPreferencesLoading(false);
      setSchedulesError('');
      setConfirmationsError('');
      setHistoryError('');
      setPreferencesError('');
      return;
    }

    refreshSchedules();
    refreshConfirmations();
    refreshOrderHistory();
    refreshPreferences();
  }, [
    user,
    refreshSchedules,
    refreshConfirmations,
    refreshOrderHistory,
    refreshPreferences,
  ]);

  const catalogueMap = useMemo(() => {
    const map = new Map();
    for (const item of catalogueItems) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogueItems]);

  const getCatalogueItemById = useCallback(
    (foodId) => {
      if (!foodId) return null;
      return catalogueMap.get(foodId) || null;
    },
    [catalogueMap]
  );

  async function createSchedule(newSchedule) {
    const res = await createScheduleApi({
      title: newSchedule.title,
      meal_type: newSchedule.mealType,
      preferred_time: newSchedule.preferredTime,
      weekdays: newSchedule.weekdays,
      selection_mode: newSchedule.selectionMode,
      fixed_food_item_id:
        newSchedule.selectionMode === 'fixed' ? newSchedule.fixedFoodId : null,
      payment_method: newSchedule.paymentMethod || 'upi',
      timezone: newSchedule.timezone || 'Asia/Kolkata',
      start_date: newSchedule.startDate || null,
      end_date: newSchedule.noEndDate ? null : newSchedule.endDate || null,
      ai_budget:
        newSchedule.selectionMode === 'ai' && newSchedule.aiBudget
          ? Number(newSchedule.aiBudget)
          : null,
      skipped_dates: Array.isArray(newSchedule.skippedDates)
        ? newSchedule.skippedDates
        : [],
    });

    await Promise.all([refreshSchedules(), refreshConfirmations()]);
    const count = res.generated_occurrences?.length || 0;
    showToast(
      `Schedule "${res.schedule.title}" saved (${count} upcoming occurrence${
        count === 1 ? '' : 's'
      } generated).`,
      'success'
    );
    return res.schedule;
  }

  async function updateSchedule(scheduleId, updates) {
    const res = await updateScheduleApi(scheduleId, {
      title: updates.title,
      meal_type: updates.mealType,
      preferred_time: updates.preferredTime,
      weekdays: updates.weekdays,
      selection_mode: updates.selectionMode,
      fixed_food_item_id:
        updates.selectionMode === 'fixed' ? updates.fixedFoodId : null,
      payment_method: updates.paymentMethod || 'upi',
      timezone: updates.timezone || 'Asia/Kolkata',
      start_date: updates.startDate || null,
      end_date: updates.noEndDate ? null : updates.endDate || null,
      ai_budget:
        updates.selectionMode === 'ai' && updates.aiBudget
          ? Number(updates.aiBudget)
          : null,
      skipped_dates: Array.isArray(updates.skippedDates)
        ? updates.skippedDates
        : undefined,
    });

    await Promise.all([refreshSchedules(), refreshConfirmations()]);
    showToast(`Updated "${res.schedule.title}".`, 'success');
    return res.schedule;
  }

  async function skipDateForSchedule(scheduleId, dateStr) {
    try {
      const res = await skipScheduleDateApi(scheduleId, dateStr);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      showToast(res.message || `Skipped ${dateStr}.`, 'info');
      return res;
    } catch (err) {
      showToast(err.message || `Could not skip ${dateStr}`, 'error');
      throw err;
    }
  }

  async function unskipDateForSchedule(scheduleId, dateStr) {
    try {
      const res = await unskipScheduleDateApi(scheduleId, dateStr);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      showToast(res.message || `Restored ${dateStr}.`, 'success');
      return res;
    } catch (err) {
      showToast(err.message || `Could not restore ${dateStr}`, 'error');
      throw err;
    }
  }

  async function unskipOrder(occurrenceId) {
    try {
      const res = await unskipOccurrenceApi(occurrenceId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      showToast(res.message || 'Occurrence restored to upcoming confirmations.', 'success');
      return res;
    } catch (err) {
      showToast(err.message || 'Could not unskip occurrence', 'error');
      throw err;
    }
  }

  async function toggleScheduleActive(scheduleId) {
    try {
      const res = await toggleScheduleApi(scheduleId);
      await Promise.all([refreshSchedules(), refreshConfirmations()]);
      showToast(
        res.schedule.active
          ? `Resumed "${res.schedule.title}"`
          : `Paused "${res.schedule.title}"`,
        'info'
      );
      return res;
    } catch (err) {
      showToast(err.message || 'Failed to update schedule status', 'error');
      throw err;
    }
  }

  async function deleteSchedule(scheduleId) {
    const target = schedules.find((s) => s.id === scheduleId);
    try {
      await deleteScheduleApi(scheduleId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      if (target) {
        showToast(
          `Deleted "${target.title}". Confirmed and past orders were preserved.`,
          'info'
        );
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete schedule', 'error');
      throw err;
    }
  }

  async function updateAiPreferences(nextPrefs) {
    const res = await savePreferencesApi({
      daily_budget: Number(nextPrefs.dailyBudget),
      dietary_type: nextPrefs.dietaryType,
      preferred_cuisines: nextPrefs.preferredCuisines,
      disliked_items: nextPrefs.dislikedItems,
      meal_type: nextPrefs.mealType,
      variety_preference: nextPrefs.varietyPreference,
    });
    const saved = res.preferences;
    setAiPreferences({
      dailyBudget: Number(saved.daily_budget),
      dietaryType: saved.dietary_type,
      preferredCuisines: saved.preferred_cuisines || [],
      dislikedItems: saved.disliked_items || [],
      mealType: saved.meal_type || nextPrefs.mealType,
      varietyPreference: saved.variety_preference || nextPrefs.varietyPreference,
    });
    showToast('AI food preferences & budget saved!', 'success');
    return saved;
  }

  async function confirmOrder(occurrenceId) {
    try {
      const res = await confirmOccurrenceApi(occurrenceId);
      await Promise.all([refreshConfirmations(), refreshOrderHistory()]);
      if (res.status === 'unavailable') {
        showToast(
          res.message || 'Dish became unavailable. Please review the suggested alternative.',
          'warning'
        );
      } else {
        showToast(res.message || 'Simulated order confirmed!', 'success');
      }
      return res;
    } catch (err) {
      showToast(err.message || 'Failed to confirm order', 'error');
      throw err;
    }
  }

  async function skipOrder(occurrenceId) {
    try {
      const res = await skipOccurrenceApi(occurrenceId);
      await Promise.all([refreshConfirmations(), refreshOrderHistory()]);
      showToast(res.message || 'Occurrence skipped.', 'info');
      return res;
    } catch (err) {
      showToast(err.message || 'Failed to skip occurrence', 'error');
      throw err;
    }
  }

  async function approveAlternative(occurrenceId) {
    try {
      const res = await approveAlternativeApi(occurrenceId);
      await Promise.all([refreshConfirmations(), refreshOrderHistory()]);
      showToast(
        res.message || 'Alternative approved and simulated order placed!',
        'success'
      );
      return res;
    } catch (err) {
      showToast(err.message || 'Failed to approve alternative', 'error');
      throw err;
    }
  }

  return (
    <MealPlannerContext.Provider
      value={{
        catalogueItems,
        catalogueLoading,
        catalogueError,
        refreshCatalogue,
        getCatalogueItemById,
        schedules,
        schedulesLoading,
        schedulesError,
        refreshSchedules,
        aiPreferences,
        preferencesLoading,
        preferencesError,
        refreshPreferences,
        confirmations,
        confirmationsLoading,
        confirmationsError,
        refreshConfirmations,
        orderHistory,
        historyLoading,
        historyError,
        refreshOrderHistory,
        selectedFixedFoodId,
        setSelectedFixedFoodId,
        createSchedule,
        updateSchedule,
        toggleScheduleActive,
        deleteSchedule,
        skipDateForSchedule,
        unskipDateForSchedule,
        updateAiPreferences,
        confirmOrder,
        skipOrder,
        unskipOrder,
        approveAlternative,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </MealPlannerContext.Provider>
  );
}

export function useMealPlanner() {
  const ctx = useContext(MealPlannerContext);
  if (!ctx) {
    throw new Error('useMealPlanner must be used within MealPlannerProvider');
  }
  return ctx;
}
