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
  toggleAllSchedulesApi,
  toggleScheduleApi,
  unskipScheduleDateApi,
  updateScheduleApi,
} from '../services/scheduleService.js';
import {
  fetchPreferencesApi,
  savePreferencesApi,
  submitAiFeedbackApi,
} from '../services/aiService.js';
import {
  approveAlternativeApi,
  confirmOccurrenceApi,
  fetchConfirmationsApi,
  fetchOrderHistoryApi,
  regenerateOccurrenceApi,
  skipOccurrenceApi,
  unskipOccurrenceApi,
} from '../services/confirmationService.js';
import {
  dismissNotificationApi,
  fetchNotifications,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../services/automationService.js';

function mapPreferencesFromBackend(p = {}) {
  return {
    dailyBudget: Number(p.daily_budget ?? 150),
    dietaryType: p.dietary_type || 'veg',
    spiceLevel: p.spice_level || 'medium',
    preferredCuisines: Array.isArray(p.preferred_cuisines) ? p.preferred_cuisines : [],
    dislikedItems: Array.isArray(p.disliked_items) ? p.disliked_items : [],
    likedFoodIds: Array.isArray(p.liked_food_ids) ? p.liked_food_ids : [],
    dislikedFoodIds: Array.isArray(p.disliked_food_ids) ? p.disliked_food_ids : [],
    mealType: p.meal_type || 'lunch',
    varietyPreference: p.variety_preference || 'balanced',
  };
}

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

  const [notifications, setNotifications] = useState([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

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

  const showToast = useCallback((message, type = 'success', action = null) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    const durationMs = action
      ? 6500
      : type === 'error' || type === 'warning'
      ? 6000
      : 3500;
    setToast({ message, type, id, action, durationMs });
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

  const refreshNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const data = await fetchNotifications();
      const rows = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(rows);
      setUnreadNotificationsCount(
        typeof data?.unread_count === 'number'
          ? data.unread_count
          : rows.filter((n) => !n.is_read).length
      );
    } catch {
      // Keep UI quiet on transient background notification sync
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const markNotificationRead = useCallback(async (notificationId) => {
    const res = await markNotificationReadApi(notificationId);
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId
          ? { ...n, is_read: true, read_at: res?.notification?.read_at || new Date().toISOString() }
          : n
      )
    );
    if (typeof res?.unread_count === 'number') {
      setUnreadNotificationsCount(res.unread_count);
    } else {
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await markAllNotificationsReadApi();
    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at || nowIso })));
    setUnreadNotificationsCount(0);
    showToast('All notifications marked as read.', 'info');
  }, [showToast]);

  const dismissNotification = useCallback(async (notificationId) => {
    const res = await dismissNotificationApi(notificationId);
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    if (typeof res?.unread_count === 'number') {
      setUnreadNotificationsCount(res.unread_count);
    }
  }, []);

  const refreshPreferences = useCallback(async () => {
    setPreferencesLoading(true);
    setPreferencesError('');
    try {
      const res = await fetchPreferencesApi();
      if (res?.preferences) {
        setAiPreferences(mapPreferencesFromBackend(res.preferences));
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
      setNotifications([]);
      setUnreadNotificationsCount(0);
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
    refreshNotifications();
  }, [
    user,
    refreshSchedules,
    refreshConfirmations,
    refreshOrderHistory,
    refreshPreferences,
    refreshNotifications,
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
      `Saved "${res.schedule.title}" (${count} upcoming meal${
        count === 1 ? '' : 's'
      } lined up).`,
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
      showToast(res.message || 'Meal added back to your lineup.', 'success');
      return res;
    } catch (err) {
      showToast(err.message || 'Could not add meal back', 'error');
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
      spice_level: nextPrefs.spiceLevel || 'medium',
      preferred_cuisines: nextPrefs.preferredCuisines,
      disliked_items: nextPrefs.dislikedItems,
      liked_food_ids: nextPrefs.likedFoodIds ?? aiPreferences.likedFoodIds,
      disliked_food_ids: nextPrefs.dislikedFoodIds ?? aiPreferences.dislikedFoodIds,
      meal_type: nextPrefs.mealType,
      variety_preference: nextPrefs.varietyPreference,
    });
    const saved = res.preferences;
    setAiPreferences(mapPreferencesFromBackend(saved));
    await Promise.all([refreshSchedules(), refreshConfirmations()]);
    const refreshedCount = Number(res.refreshed_occurrences_count || 0);
    showToast(
      refreshedCount > 0
        ? `Preferences saved & ${refreshedCount} upcoming AI meal${
            refreshedCount === 1 ? '' : 's'
          } refreshed!`
        : 'AI food preferences & budget saved!',
      'success'
    );
    return saved;
  }

  async function pauseAllSchedules() {
    if (!schedules.some((s) => s.active)) return;
    try {
      await toggleAllSchedulesApi(false);
      await Promise.all([refreshSchedules(), refreshConfirmations()]);
      showToast('Meals paused — enjoying a break!', 'info');
    } catch (err) {
      showToast(err.message || 'Could not pause all schedules', 'error');
      throw err;
    }
  }

  async function resumeAllSchedules() {
    if (!schedules.some((s) => !s.active)) return;
    try {
      await toggleAllSchedulesApi(true);
      await Promise.all([refreshSchedules(), refreshConfirmations()]);
      showToast('Welcome back — your meal plans are active again!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not resume all schedules', 'error');
      throw err;
    }
  }

  async function regenerateOccurrence(occurrenceId, preferredFoodItemId = null) {
    try {
      const res = await regenerateOccurrenceApi(occurrenceId, preferredFoodItemId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      const dishName = res?.recommendation?.food_item?.name;
      showToast(
        dishName
          ? `Swapped to ${dishName}!`
          : res.message || 'Swapped to a fresh meal pick!',
        'success'
      );
      return res;
    } catch (err) {
      showToast(err.message || 'Could not swap dish', 'error');
      throw err;
    }
  }

  async function submitMealFeedback({ foodItemId, action, occurrenceId = null }) {
    try {
      const res = await submitAiFeedbackApi({
        food_item_id: foodItemId,
        action,
        occurrence_id: occurrenceId,
      });
      if (res?.preferences) {
        setAiPreferences(mapPreferencesFromBackend(res.preferences));
      }
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      showToast(
        res.message || 'Meal feedback saved.',
        res.swap_warning ? 'warning' : action === 'like' ? 'success' : 'info'
      );
      return res;
    } catch (err) {
      showToast(err.message || 'Could not save meal feedback', 'error');
      throw err;
    }
  }

  async function confirmOrder(occurrenceId) {
    try {
      const res = await confirmOccurrenceApi(occurrenceId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      if (res.status === 'unavailable') {
        showToast(
          res.message || 'That dish sold out — check our quick swap suggestion.',
          'warning'
        );
      } else {
        const dishName = res.history?.food_name_snapshot;
        showToast(
          dishName
            ? `Confirmed! ${dishName} is locked in.`
            : 'Confirmed! Your meal is locked in.',
          'success'
        );
      }
      return res;
    } catch (err) {
      showToast(err.message || 'Could not confirm this meal', 'error');
      throw err;
    }
  }

  async function skipOrder(occurrenceId) {
    try {
      const res = await skipOccurrenceApi(occurrenceId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      showToast("Skipped for today — we won't order this one.", 'info', {
        label: 'Undo',
        onClick: () => unskipOrder(occurrenceId),
      });
      return res;
    } catch (err) {
      showToast(err.message || 'Could not skip this meal', 'error');
      throw err;
    }
  }

  async function approveAlternative(occurrenceId) {
    try {
      const res = await approveAlternativeApi(occurrenceId);
      await Promise.all([
        refreshSchedules(),
        refreshConfirmations(),
        refreshOrderHistory(),
      ]);
      const dishName = res.history?.food_name_snapshot;
      showToast(
        dishName
          ? `Confirmed! ${dishName} is locked in.`
          : 'Swap approved! Your meal is locked in.',
        'success'
      );
      return res;
    } catch (err) {
      showToast(err.message || 'Could not approve this swap', 'error');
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
        pauseAllSchedules,
        resumeAllSchedules,
        deleteSchedule,
        skipDateForSchedule,
        unskipDateForSchedule,
        updateAiPreferences,
        confirmOrder,
        skipOrder,
        unskipOrder,
        approveAlternative,
        regenerateOccurrence,
        submitMealFeedback,
        notifications,
        unreadNotificationsCount,
        notificationsLoading,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        dismissNotification,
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
