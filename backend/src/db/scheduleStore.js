import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../config/supabase.js';
import {
  createInitialDemoState,
  DEMO_USER_ID,
  hashPassword,
  verifyPasswordHash,
} from './demoSeed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DEMO_DB_PATH = path.resolve(__dirname, '../../data/demo-db.json');

let demoDbPath = DEFAULT_DEMO_DB_PATH;
let demoState = null;

function ensureDemoState() {
  if (demoState) return demoState;
  try {
    if (fs.existsSync(demoDbPath)) {
      const raw = fs.readFileSync(demoDbPath, 'utf-8');
      demoState = JSON.parse(raw);
      return demoState;
    }
  } catch (err) {
    console.warn('Reinitializing demo-db.json:', err.message);
  }
  demoState = createInitialDemoState();
  persistDemoState();
  return demoState;
}

function persistDemoState() {
  if (!demoState) return;
  const dir = path.dirname(demoDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(demoDbPath, JSON.stringify(demoState, null, 2), 'utf-8');
}

export function setDemoDbPath(customPath) {
  demoDbPath = customPath || DEFAULT_DEMO_DB_PATH;
  demoState = null;
}

export function resetDemoState(emptySchedules = false) {
  demoState = createInitialDemoState();
  if (emptySchedules) {
    demoState.schedules = [];
    demoState.schedule_days = [];
    demoState.scheduled_orders = [];
  }
  persistDemoState();
  return demoState;
}

function normalizeTimeOutput(timeVal) {
  if (!timeVal) return '13:00';
  return String(timeVal).slice(0, 5);
}

/**
 * Resolves the active user UUID for Supabase mode (until Phase 4+ Auth is added).
 */
export async function resolveUserId(requestedUserId) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return requestedUserId || DEMO_USER_ID;
  }

  if (requestedUserId) {
    const { data } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', requestedUserId)
      .maybeSingle();
    if (data?.id) return data.id;
  }

  const { data: existingProfiles } = await supabase
    .from('profiles')
    .select('id')
    .limit(1);
  if (existingProfiles?.length) {
    return existingProfiles[0].id;
  }

  // Create a default demo profile in Supabase auth.users + profiles if empty
  const demoEmail = 'demo@swiggy-scheduled.local';
  const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
    email: demoEmail,
    password: 'DemoUser123!',
    email_confirm: true,
    user_metadata: { name: 'Demo Student' },
  });
  if (authErr && !authErr.message?.toLowerCase().includes('already')) {
    throw new Error(`Unable to initialize Supabase demo profile: ${authErr.message}`);
  }

  let userId = authData?.user?.id;
  if (!userId) {
    const { data: listData } = await supabase.auth.admin.listUsers();
    userId = listData?.users?.find((u) => u.email === demoEmail)?.id;
  }
  if (!userId) {
    throw new Error('Unable to resolve Supabase user ID');
  }

  await supabase.from('profiles').upsert({
    id: userId,
    name: 'Demo Student',
    email: demoEmail,
  });

  return userId;
}

export const scheduleStore = {
  isSupabaseActive() {
    return Boolean(getSupabaseClient());
  },

  async getProfileById(userId) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.profiles) || state.profiles.length === 0) {
        const seeded = createInitialDemoState().profiles;
        state.profiles = seeded;
        persistDemoState();
      }
      return state.profiles.find((p) => p.id === userId) || null;
    }
    const { data } = await supabase
      .from('profiles')
      .select('id, name, email, created_at')
      .eq('id', userId)
      .maybeSingle();
    return data || null;
  },

  async getProfileByEmail(email) {
    const state = ensureDemoState();
    if (!Array.isArray(state.profiles)) return null;
    return (
      state.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase()) || null
    );
  },

  async createDemoProfile({ name, email, password }) {
    const state = ensureDemoState();
    if (!Array.isArray(state.profiles)) state.profiles = [];
    const profile = {
      id: crypto.randomUUID(),
      name,
      email: email.toLowerCase(),
      password_hash: hashPassword(password),
      created_at: new Date().toISOString(),
    };
    state.profiles.push(profile);
    persistDemoState();
    return profile;
  },

  async verifyDemoCredentials(email, password) {
    const profile = await this.getProfileByEmail(email);
    if (!profile) return null;
    if (!verifyPasswordHash(password, profile.password_hash)) return null;
    return profile;
  },

  async listCatalogue() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return {
        restaurants: state.restaurants,
        food_items: state.food_items.map((item) => {
          const rest = state.restaurants.find((r) => r.id === item.restaurant_id);
          return {
            ...item,
            price: Number(item.price),
            restaurant_name: rest?.name || 'Unknown Restaurant',
            restaurant_rating: Number(rest?.rating ?? 4.2),
            delivery_fee: Number(rest?.delivery_fee ?? 15),
            eta_minutes: Number(rest?.eta_minutes ?? 25),
            restaurant_available: Boolean(rest?.availability_status ?? true),
          };
        }),
      };
    }

    const [{ data: restaurants, error: rErr }, { data: items, error: fErr }] = await Promise.all([
      supabase.from('restaurants').select('*').order('name'),
      supabase.from('food_items').select('*, restaurants(*)').order('name'),
    ]);
    if (rErr) throw new Error(rErr.message);
    if (fErr) throw new Error(fErr.message);

    return {
      restaurants: restaurants || [],
      food_items: (items || []).map((item) => ({
        id: item.id,
        restaurant_id: item.restaurant_id,
        name: item.name,
        description: item.description,
        price: Number(item.price),
        dietary_type: item.dietary_type,
        availability_status: item.availability_status,
        restaurant_name: item.restaurants?.name || 'Unknown Restaurant',
        restaurant_rating: Number(item.restaurants?.rating ?? 4.2),
        delivery_fee: 15,
        eta_minutes: 25,
        restaurant_available: Boolean(item.restaurants?.availability_status ?? true),
      })),
    };
  },

  async getFoodItemById(foodItemId) {
    const { food_items } = await this.listCatalogue();
    return food_items.find((f) => f.id === foodItemId) || null;
  },

  async listSchedules(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return state.schedules
        .filter((s) => s.user_id === userId)
        .map((s) => {
          const weekdays = state.schedule_days
            .filter((d) => d.schedule_id === s.id)
            .map((d) => d.weekday)
            .sort((a, b) => a - b);
          return {
            ...s,
            payment_method: s.payment_method || 'upi',
            preferred_time: normalizeTimeOutput(s.preferred_time),
            start_date: s.start_date || null,
            end_date: s.end_date || null,
            ai_budget:
              s.ai_budget !== null && s.ai_budget !== undefined ? Number(s.ai_budget) : null,
            saved_dish_price:
              s.saved_dish_price !== null && s.saved_dish_price !== undefined
                ? Number(s.saved_dish_price)
                : null,
            skipped_dates: Array.isArray(s.skipped_dates) ? s.skipped_dates : [],
            weekdays,
          };
        });
    }

    const { data, error } = await supabase
      .from('schedules')
      .select('*, schedule_days(weekday)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    return (data || []).map((s) => ({
      id: s.id,
      user_id: s.user_id,
      title: s.title || `${s.meal_type === 'lunch' ? 'Lunch' : 'Dinner'} Schedule`,
      meal_type: s.meal_type,
      preferred_time: normalizeTimeOutput(s.preferred_time),
      selection_mode: s.selection_mode,
      fixed_food_item_id: s.fixed_food_item_id,
      payment_method: s.payment_method || 'upi',
      active: s.active,
      timezone: s.timezone,
      start_date: s.start_date || null,
      end_date: s.end_date || null,
      ai_budget:
        s.ai_budget !== null && s.ai_budget !== undefined ? Number(s.ai_budget) : null,
      saved_dish_price:
        s.saved_dish_price !== null && s.saved_dish_price !== undefined
          ? Number(s.saved_dish_price)
          : null,
      skipped_dates: Array.isArray(s.skipped_dates) ? s.skipped_dates : [],
      created_at: s.created_at,
      weekdays: (s.schedule_days || []).map((d) => d.weekday).sort((a, b) => a - b),
    }));
  },

  async getScheduleById(scheduleId, userId, { dbClient } = {}) {
    const all = await this.listSchedules(userId, { dbClient });
    return all.find((s) => s.id === scheduleId) || null;
  },

  async createSchedule(userId, payload, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const weekdays = [...new Set(payload.weekdays.map(Number))].sort((a, b) => a - b);
    const id = crypto.randomUUID();
    const record = {
      id,
      user_id: userId,
      title: payload.title,
      meal_type: payload.meal_type,
      preferred_time: `${payload.preferred_time}:00`,
      selection_mode: payload.selection_mode,
      fixed_food_item_id:
        payload.selection_mode === 'fixed' ? payload.fixed_food_item_id : null,
      payment_method: payload.payment_method || 'upi',
      active: payload.active !== undefined ? Boolean(payload.active) : true,
      timezone: payload.timezone || 'Asia/Kolkata',
      start_date: payload.start_date || null,
      end_date: payload.end_date || null,
      ai_budget:
        payload.ai_budget !== null && payload.ai_budget !== undefined
          ? Number(payload.ai_budget)
          : null,
      saved_dish_price:
        payload.saved_dish_price !== null && payload.saved_dish_price !== undefined
          ? Number(payload.saved_dish_price)
          : null,
      skipped_dates: Array.isArray(payload.skipped_dates) ? payload.skipped_dates : [],
      created_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      state.schedules.unshift(record);
      for (const wd of weekdays) {
        state.schedule_days.push({
          id: crypto.randomUUID(),
          schedule_id: id,
          weekday: wd,
        });
      }
      persistDemoState();
      return {
        ...record,
        preferred_time: normalizeTimeOutput(record.preferred_time),
        weekdays,
      };
    }

    let { data, error } = await supabase
      .from('schedules')
      .insert(record)
      .select()
      .single();
    if (error && error.message?.includes('column')) {
      const {
        start_date: _sd,
        end_date: _ed,
        ai_budget: _ab,
        saved_dish_price: _sp,
        skipped_dates: _sk,
        ...coreRecord
      } = record;
      const retry = await supabase
        .from('schedules')
        .insert(coreRecord)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }
    if (error) throw new Error(error.message);

    const dayRows = weekdays.map((wd) => ({ schedule_id: id, weekday: wd }));
    const { error: daysErr } = await supabase.from('schedule_days').insert(dayRows);
    if (daysErr) throw new Error(daysErr.message);

    return {
      ...data,
      preferred_time: normalizeTimeOutput(data.preferred_time),
      weekdays,
    };
  },

  async updateSchedule(scheduleId, userId, updates, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const weekdays = Array.isArray(updates.weekdays)
      ? [...new Set(updates.weekdays.map(Number))].sort((a, b) => a - b)
      : null;

    if (!supabase) {
      const state = ensureDemoState();
      const idx = state.schedules.findIndex(
        (s) => s.id === scheduleId && s.user_id === userId
      );
      if (idx < 0) return null;
      const existing = state.schedules[idx];
      const nextMode = updates.selection_mode ?? existing.selection_mode;
      const next = {
        ...existing,
        title: updates.title ?? existing.title,
        meal_type: updates.meal_type ?? existing.meal_type,
        preferred_time: updates.preferred_time
          ? `${updates.preferred_time}:00`
          : existing.preferred_time,
        selection_mode: nextMode,
        fixed_food_item_id:
          nextMode === 'fixed'
            ? updates.fixed_food_item_id ?? existing.fixed_food_item_id
            : null,
        payment_method: updates.payment_method ?? existing.payment_method ?? 'upi',
        active: updates.active !== undefined ? Boolean(updates.active) : existing.active,
        timezone: updates.timezone ?? existing.timezone,
        start_date:
          updates.start_date !== undefined ? updates.start_date : existing.start_date ?? null,
        end_date:
          updates.end_date !== undefined ? updates.end_date : existing.end_date ?? null,
        ai_budget:
          updates.ai_budget !== undefined
            ? updates.ai_budget === null
              ? null
              : Number(updates.ai_budget)
            : existing.ai_budget ?? null,
        saved_dish_price:
          nextMode === 'ai'
            ? null
            : updates.saved_dish_price !== undefined
            ? updates.saved_dish_price === null
              ? null
              : Number(updates.saved_dish_price)
            : existing.saved_dish_price ?? null,
        skipped_dates: Array.isArray(updates.skipped_dates)
          ? updates.skipped_dates
          : existing.skipped_dates ?? [],
      };
      state.schedules[idx] = next;

      if (weekdays) {
        state.schedule_days = state.schedule_days.filter(
          (d) => d.schedule_id !== scheduleId
        );
        for (const wd of weekdays) {
          state.schedule_days.push({
            id: crypto.randomUUID(),
            schedule_id: scheduleId,
            weekday: wd,
          });
        }
      }
      persistDemoState();
      return this.getScheduleById(scheduleId, userId);
    }

    const patch = {};
    if (updates.title !== undefined) patch.title = updates.title;
    if (updates.meal_type !== undefined) patch.meal_type = updates.meal_type;
    if (updates.preferred_time !== undefined) {
      patch.preferred_time = `${updates.preferred_time}:00`;
    }
    if (updates.selection_mode !== undefined) patch.selection_mode = updates.selection_mode;
    if (updates.fixed_food_item_id !== undefined || updates.selection_mode === 'ai') {
      patch.fixed_food_item_id =
        (updates.selection_mode ?? 'fixed') === 'ai' ? null : updates.fixed_food_item_id;
    }
    if (updates.active !== undefined) patch.active = Boolean(updates.active);
    if (updates.timezone !== undefined) patch.timezone = updates.timezone;
    if (updates.payment_method !== undefined) patch.payment_method = updates.payment_method;
    if (updates.start_date !== undefined) patch.start_date = updates.start_date;
    if (updates.end_date !== undefined) patch.end_date = updates.end_date;
    if (updates.ai_budget !== undefined) patch.ai_budget = updates.ai_budget;
    if (updates.saved_dish_price !== undefined) {
      patch.saved_dish_price = updates.saved_dish_price;
    }
    if (updates.skipped_dates !== undefined) patch.skipped_dates = updates.skipped_dates;

    let { error } = await supabase
      .from('schedules')
      .update(patch)
      .eq('id', scheduleId)
      .eq('user_id', userId);
    if (error && error.message?.includes('column')) {
      const {
        start_date: _sd,
        end_date: _ed,
        ai_budget: _ab,
        saved_dish_price: _sp,
        skipped_dates: _sk,
        ...corePatch
      } = patch;
      const retry = await supabase
        .from('schedules')
        .update(corePatch)
        .eq('id', scheduleId)
        .eq('user_id', userId);
      error = retry.error;
    }
    if (error) throw new Error(error.message);

    if (weekdays) {
      await supabase.from('schedule_days').delete().eq('schedule_id', scheduleId);
      if (weekdays.length > 0) {
        const dayRows = weekdays.map((wd) => ({ schedule_id: scheduleId, weekday: wd }));
        const { error: daysErr } = await supabase.from('schedule_days').insert(dayRows);
        if (daysErr) throw new Error(daysErr.message);
      }
    }

    return this.getScheduleById(scheduleId, userId);
  },

  async deleteUnconfirmedOccurrencesForSchedule(scheduleId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const unconfirmedStatuses = ['pending_confirmation', 'unavailable'];
    if (!supabase) {
      const state = ensureDemoState();
      const removedIds = new Set(
        state.scheduled_orders
          .filter((o) => o.schedule_id === scheduleId && unconfirmedStatuses.includes(o.status))
          .map((o) => o.id)
      );
      if (removedIds.size === 0) return 0;
      state.scheduled_orders = state.scheduled_orders.filter((o) => !removedIds.has(o.id));
      if (Array.isArray(state.notifications)) {
        state.notifications = state.notifications.filter(
          (n) => !removedIds.has(n.scheduled_order_id)
        );
      }
      persistDemoState();
      return removedIds.size;
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .delete()
      .eq('schedule_id', scheduleId)
      .in('status', unconfirmedStatuses)
      .select('id');
    if (error) throw new Error(error.message);
    return (data || []).length;
  },

  async deleteSchedule(scheduleId, userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const target = state.schedules.find(
        (s) => s.id === scheduleId && s.user_id === userId
      );
      if (!target) return false;

      state.schedules = state.schedules.filter(
        (s) => !(s.id === scheduleId && s.user_id === userId)
      );
      state.schedule_days = state.schedule_days.filter(
        (d) => d.schedule_id !== scheduleId
      );

      const unconfirmedStatuses = new Set(['pending_confirmation', 'unavailable']);
      const removedOccurrenceIds = new Set();
      state.scheduled_orders = state.scheduled_orders.reduce((acc, occ) => {
        if (occ.schedule_id !== scheduleId) {
          acc.push(occ);
          return acc;
        }
        if (unconfirmedStatuses.has(occ.status)) {
          removedOccurrenceIds.add(occ.id);
          return acc;
        }
        // Preserve confirmed, skipped, and expired occurrences with detached snapshot metadata
        acc.push({
          ...occ,
          user_id: occ.user_id || target.user_id,
          schedule_id: null,
          schedule_title_snapshot: occ.schedule_title_snapshot || target.title,
          meal_type_snapshot: occ.meal_type_snapshot || target.meal_type,
          preferred_time_snapshot:
            occ.preferred_time_snapshot || normalizeTimeOutput(target.preferred_time),
          timezone_snapshot: occ.timezone_snapshot || target.timezone || 'Asia/Kolkata',
        });
        return acc;
      }, []);

      if (removedOccurrenceIds.size > 0 && Array.isArray(state.notifications)) {
        state.notifications = state.notifications.filter(
          (n) => !removedOccurrenceIds.has(n.scheduled_order_id)
        );
      }

      persistDemoState();
      return true;
    }

    const existing = await this.getScheduleById(scheduleId, userId, { dbClient });
    if (!existing) return false;

    // 1. Delete only unconfirmed occurrences for this schedule
    await this.deleteUnconfirmedOccurrencesForSchedule(scheduleId, { dbClient });

    // 2. Detach remaining preserved (confirmed/skipped/expired) occurrences so cascade never drops them
    const { error: detachErr } = await supabase
      .from('scheduled_orders')
      .update({
        user_id: existing.user_id,
        schedule_id: null,
        schedule_title_snapshot: existing.title,
        meal_type_snapshot: existing.meal_type,
        preferred_time_snapshot: normalizeTimeOutput(existing.preferred_time),
        timezone_snapshot: existing.timezone || 'Asia/Kolkata',
      })
      .eq('schedule_id', scheduleId);
    if (detachErr && !detachErr.message?.includes('column')) {
      throw new Error(detachErr.message);
    }

    const { data, error } = await supabase
      .from('schedules')
      .delete()
      .eq('id', scheduleId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    return (data || []).length > 0;
  },

  async listScheduledOrdersForSchedule(scheduleId) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return state.scheduled_orders
        .filter((o) => o.schedule_id === scheduleId)
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .select('*')
      .eq('schedule_id', scheduleId)
      .order('scheduled_date', { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async findOccurrence(scheduleId, scheduledDate) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return (
        state.scheduled_orders.find(
          (o) => o.schedule_id === scheduleId && o.scheduled_date === scheduledDate
        ) || null
      );
    }

    const { data } = await supabase
      .from('scheduled_orders')
      .select('*')
      .eq('schedule_id', scheduleId)
      .eq('scheduled_date', scheduledDate)
      .maybeSingle();
    return data || null;
  },

  async createOccurrenceIdempotent(payload) {
    const existing = await this.findOccurrence(payload.schedule_id, payload.scheduled_date);
    if (existing) {
      return { created: false, occurrence: existing };
    }

    const supabase = getSupabaseClient();
    const record = {
      id: crypto.randomUUID(),
      user_id: payload.user_id ?? null,
      schedule_id: payload.schedule_id,
      schedule_title_snapshot: payload.schedule_title_snapshot ?? null,
      meal_type_snapshot: payload.meal_type_snapshot ?? null,
      preferred_time_snapshot: payload.preferred_time_snapshot ?? null,
      timezone_snapshot: payload.timezone_snapshot ?? null,
      scheduled_date: payload.scheduled_date,
      food_item_id: payload.food_item_id ?? null,
      status: 'pending_confirmation', // Generated occurrence is NOT a confirmed order
      confirmation_deadline: payload.confirmation_deadline,
      preferred_delivery_at: payload.preferred_delivery_at ?? null,
      order_processing_at: payload.order_processing_at ?? null,
      alternative_food_item_id: null,
      confirmed_at: null,
      execution_error: null,
      payment_method: payload.payment_method || 'upi',
      is_simulated: true,
      total_amount: Number(payload.total_amount || 0),
      ai_explanation: payload.ai_explanation ?? null,
      lifecycle_stage: payload.lifecycle_stage || 'OCCURRENCE_GENERATED',
      prepare_at: payload.prepare_at ?? null,
      cart_snapshot: payload.cart_snapshot ?? null,
      execution_attempts: Number(payload.execution_attempts || 0),
      last_attempt_at: payload.last_attempt_at ?? null,
      created_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      // Synchronous re-check prevents race conditions under concurrent Promise.all calls
      const concurrentDupe = state.scheduled_orders.find(
        (o) =>
          o.schedule_id === payload.schedule_id &&
          o.scheduled_date === payload.scheduled_date
      );
      if (concurrentDupe) {
        return { created: false, occurrence: concurrentDupe };
      }
      state.scheduled_orders.push(record);
      persistDemoState();
      return { created: true, occurrence: record };
    }

    let { data, error } = await supabase
      .from('scheduled_orders')
      .insert(record)
      .select()
      .single();

    if (error && error.message?.includes('column')) {
      const {
        user_id: _u,
        schedule_title_snapshot: _st,
        meal_type_snapshot: _mt,
        preferred_time_snapshot: _pt,
        timezone_snapshot: _tz,
        ...coreRecord
      } = record;
      const retry = await supabase
        .from('scheduled_orders')
        .insert(coreRecord)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        const dupe = await this.findOccurrence(payload.schedule_id, payload.scheduled_date);
        return { created: false, occurrence: dupe };
      }
      throw new Error(error.message);
    }

    return { created: true, occurrence: data };
  },

  async getFoodPreferences(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const defaultPrefs = {
      user_id: userId,
      dietary_type: 'veg',
      preferred_cuisines: ['North Indian', 'South Indian'],
      disliked_items: [],
      daily_budget: 150,
      meal_type: 'lunch',
      variety_preference: 'balanced',
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.food_preferences)) {
        state.food_preferences = [];
      }
      let pref = state.food_preferences.find((p) => p.user_id === userId);
      if (!pref) {
        pref = { id: crypto.randomUUID(), ...defaultPrefs, updated_at: new Date().toISOString() };
        state.food_preferences.push(pref);
        persistDemoState();
      }
      return { ...pref, daily_budget: Number(pref.daily_budget) };
    }

    const { data, error } = await supabase
      .from('food_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return defaultPrefs;
    return {
      ...data,
      daily_budget: Number(data.daily_budget),
      meal_type: data.meal_type || 'lunch',
      variety_preference: data.variety_preference || 'balanced',
    };
  },

  async upsertFoodPreferences(userId, updates, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const payload = {
      user_id: userId,
      dietary_type: updates.dietary_type,
      preferred_cuisines: Array.isArray(updates.preferred_cuisines)
        ? updates.preferred_cuisines
        : [],
      disliked_items: Array.isArray(updates.disliked_items)
        ? updates.disliked_items
        : [],
      daily_budget: Number(updates.daily_budget),
      meal_type: updates.meal_type || 'lunch',
      variety_preference: updates.variety_preference || 'balanced',
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.food_preferences)) {
        state.food_preferences = [];
      }
      const idx = state.food_preferences.findIndex((p) => p.user_id === userId);
      if (idx >= 0) {
        state.food_preferences[idx] = { ...state.food_preferences[idx], ...payload };
        persistDemoState();
        return state.food_preferences[idx];
      }
      const created = { id: crypto.randomUUID(), ...payload };
      state.food_preferences.push(created);
      persistDemoState();
      return created;
    }

    const { data, error } = await supabase
      .from('food_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single();

    if (error && error.message?.includes('column')) {
      // Fallback if migration 003 columns are not yet applied remotely
      const { meal_type: _m, variety_preference: _v, ...corePayload } = payload;
      const { data: coreData, error: coreErr } = await supabase
        .from('food_preferences')
        .upsert(corePayload, { onConflict: 'user_id' })
        .select()
        .single();
      if (coreErr) throw new Error(coreErr.message);
      return {
        ...coreData,
        daily_budget: Number(coreData.daily_budget),
        meal_type: payload.meal_type,
        variety_preference: payload.variety_preference,
      };
    }

    if (error) throw new Error(error.message);
    return {
      ...data,
      daily_budget: Number(data.daily_budget),
      meal_type: data.meal_type || payload.meal_type,
      variety_preference: data.variety_preference || payload.variety_preference,
    };
  },

  async listRecentRecommendedFoodIds(userId, limit = 5) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const userScheduleIds = new Set(
        state.schedules.filter((s) => s.user_id === userId).map((s) => s.id)
      );
      return state.scheduled_orders
        .filter((o) => userScheduleIds.has(o.schedule_id) && o.food_item_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit)
        .map((o) => o.food_item_id);
    }

    const { data: schedules } = await supabase
      .from('schedules')
      .select('id')
      .eq('user_id', userId);
    const ids = (schedules || []).map((s) => s.id);
    if (ids.length === 0) return [];

    const { data: orders } = await supabase
      .from('scheduled_orders')
      .select('food_item_id')
      .in('schedule_id', ids)
      .not('food_item_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(limit);
    return (orders || []).map((o) => o.food_item_id).filter(Boolean);
  },

  async setFoodAvailability(foodItemId, available) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const item = state.food_items.find((f) => f.id === foodItemId);
      if (!item) return null;
      item.availability_status = Boolean(available);
      persistDemoState();
      return this.getFoodItemById(foodItemId);
    }
    const { error } = await supabase
      .from('food_items')
      .update({ availability_status: Boolean(available) })
      .eq('id', foodItemId);
    if (error) throw new Error(error.message);
    return this.getFoodItemById(foodItemId);
  },

  async listUserOccurrences(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const userSchedIds = new Set(
        state.schedules.filter((s) => s.user_id === userId).map((s) => s.id)
      );
      return state.scheduled_orders
        .filter((o) => o.user_id === userId || (o.schedule_id && userSchedIds.has(o.schedule_id)))
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    }

    const { data: schedules, error: sErr } = await supabase
      .from('schedules')
      .select('id')
      .eq('user_id', userId);
    if (sErr) throw new Error(sErr.message);
    const ids = (schedules || []).map((s) => s.id);

    const byUserRes = await supabase
      .from('scheduled_orders')
      .select('*')
      .eq('user_id', userId)
      .order('scheduled_date', { ascending: true });

    if (!byUserRes.error) {
      const byUserRows = byUserRes.data || [];
      if (ids.length === 0) return byUserRows;

      const { data: bySchedRows, error: bySchedErr } = await supabase
        .from('scheduled_orders')
        .select('*')
        .in('schedule_id', ids)
        .order('scheduled_date', { ascending: true });
      if (bySchedErr) throw new Error(bySchedErr.message);

      const merged = new Map();
      for (const row of [...byUserRows, ...(bySchedRows || [])]) {
        merged.set(row.id, row);
      }
      return Array.from(merged.values()).sort((a, b) =>
        a.scheduled_date.localeCompare(b.scheduled_date)
      );
    }

    if (ids.length === 0) return [];

    const { data, error } = await supabase
      .from('scheduled_orders')
      .select('*')
      .in('schedule_id', ids)
      .order('scheduled_date', { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async getOccurrenceById(occurrenceId, userId, { dbClient } = {}) {
    const all = await this.listUserOccurrences(userId, { dbClient });
    return all.find((o) => o.id === occurrenceId) || null;
  },

  async updateOccurrence(occurrenceId, patch, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const idx = state.scheduled_orders.findIndex((o) => o.id === occurrenceId);
      if (idx < 0) return null;
      state.scheduled_orders[idx] = { ...state.scheduled_orders[idx], ...patch };
      persistDemoState();
      return state.scheduled_orders[idx];
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .update(patch)
      .eq('id', occurrenceId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  /**
   * Atomic conditional update: succeeds only if current status is in `expectedStatuses`.
   * Prevents race conditions between concurrent workers or multi-process confirmations.
   */
  async updateOccurrenceIfStatus(occurrenceId, expectedStatuses, patch, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const idx = state.scheduled_orders.findIndex((o) => o.id === occurrenceId);
      if (idx < 0) return null;
      if (!expectedStatuses.includes(state.scheduled_orders[idx].status)) {
        return null;
      }
      state.scheduled_orders[idx] = { ...state.scheduled_orders[idx], ...patch };
      persistDemoState();
      return state.scheduled_orders[idx];
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .update(patch)
      .eq('id', occurrenceId)
      .in('status', expectedStatuses)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  },

  async createNotificationIdempotent({ user_id, scheduled_order_id, notify_at, expires_at }) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notifications)) state.notifications = [];
      const existing = state.notifications.find(
        (n) => n.scheduled_order_id === scheduled_order_id
      );
      if (existing) return { created: false, notification: existing };

      const record = {
        id: crypto.randomUUID(),
        user_id,
        scheduled_order_id,
        notify_at,
        expires_at,
        status: 'pending',
        sent_at: null,
        error_message: null,
        created_at: new Date().toISOString(),
      };
      state.notifications.push(record);
      persistDemoState();
      return { created: true, notification: record };
    }

    const { data: existing } = await supabase
      .from('notifications')
      .select('*')
      .eq('scheduled_order_id', scheduled_order_id)
      .maybeSingle();
    if (existing) return { created: false, notification: existing };

    const record = {
      id: crypto.randomUUID(),
      user_id,
      scheduled_order_id,
      notify_at,
      expires_at,
      status: 'pending',
      sent_at: null,
      error_message: null,
      created_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('notifications')
      .insert(record)
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        const { data: dupe } = await supabase
          .from('notifications')
          .select('*')
          .eq('scheduled_order_id', scheduled_order_id)
          .maybeSingle();
        return { created: false, notification: dupe };
      }
      throw new Error(error.message);
    }
    return { created: true, notification: data };
  },

  async listNotifications({ userId = null, status = null } = {}) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notifications)) state.notifications = [];
      return state.notifications
        .filter((n) => (!userId || n.user_id === userId) && (!status || n.status === status))
        .sort((a, b) => a.notify_at.localeCompare(b.notify_at));
    }

    let query = supabase.from('notifications').select('*');
    if (userId) query = query.eq('user_id', userId);
    if (status) query = query.eq('status', status);
    const { data, error } = await query.order('notify_at', { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async updateNotification(notificationId, patch) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notifications)) return null;
      const idx = state.notifications.findIndex((n) => n.id === notificationId);
      if (idx < 0) return null;
      state.notifications[idx] = { ...state.notifications[idx], ...patch };
      persistDemoState();
      return state.notifications[idx];
    }

    const { data, error } = await supabase
      .from('notifications')
      .update(patch)
      .eq('id', notificationId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async updateNotificationIfStatus(notificationId, expectedStatuses, patch) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notifications)) return null;
      const idx = state.notifications.findIndex((n) => n.id === notificationId);
      if (idx < 0) return null;
      if (!expectedStatuses.includes(state.notifications[idx].status)) {
        return null;
      }
      state.notifications[idx] = { ...state.notifications[idx], ...patch };
      persistDemoState();
      return state.notifications[idx];
    }

    const { data, error } = await supabase
      .from('notifications')
      .update(patch)
      .eq('id', notificationId)
      .in('status', expectedStatuses)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  },

  async upsertOrderHistory(entry) {
    const supabase = getSupabaseClient();
    const record = {
      id: crypto.randomUUID(),
      user_id: entry.user_id,
      scheduled_order_id: entry.scheduled_order_id,
      food_item_id: entry.food_item_id ?? null,
      food_name_snapshot: entry.food_name_snapshot || 'Scheduled Meal',
      restaurant_name_snapshot: entry.restaurant_name_snapshot || 'Partner Restaurant',
      total_amount: Number(entry.total_amount || 0),
      order_status: entry.order_status,
      payment_method: entry.payment_method || 'upi',
      is_simulated: true,
      execution_error: entry.execution_error ?? null,
      created_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.order_history)) state.order_history = [];
      const idx = state.order_history.findIndex(
        (h) => h.scheduled_order_id === entry.scheduled_order_id
      );
      if (idx >= 0) {
        state.order_history[idx] = { ...state.order_history[idx], ...record, id: state.order_history[idx].id };
        persistDemoState();
        return state.order_history[idx];
      }
      state.order_history.unshift(record);
      persistDemoState();
      return record;
    }

    const { data, error } = await supabase
      .from('order_history')
      .upsert(record, { onConflict: 'scheduled_order_id' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async deleteOrderHistoryByOccurrenceId(occurrenceId, userId) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.order_history)) return false;
      const before = state.order_history.length;
      state.order_history = state.order_history.filter(
        (h) => !(h.scheduled_order_id === occurrenceId && h.user_id === userId && h.order_status === 'skipped')
      );
      if (state.order_history.length !== before) {
        persistDemoState();
        return true;
      }
      return false;
    }

    const { error } = await supabase
      .from('order_history')
      .delete()
      .eq('scheduled_order_id', occurrenceId)
      .eq('user_id', userId)
      .eq('order_status', 'skipped');
    if (error) throw new Error(error.message);
    return true;
  },

  async listOrderHistory(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.order_history)) state.order_history = [];
      return state.order_history
        .filter((h) => h.user_id === userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    }

    const { data, error } = await supabase
      .from('order_history')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async listAllActiveSchedules() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return state.schedules
        .filter((s) => Boolean(s.active))
        .map((s) => ({
          ...s,
          preferred_time: normalizeTimeOutput(s.preferred_time),
          weekdays: state.schedule_days
            .filter((d) => d.schedule_id === s.id)
            .map((d) => d.weekday)
            .sort((a, b) => a - b),
        }));
    }

    const { data, error } = await supabase
      .from('schedules')
      .select('*, schedule_days(weekday)')
      .eq('active', true);
    if (error) throw new Error(error.message);
    return (data || []).map((s) => ({
      ...s,
      preferred_time: normalizeTimeOutput(s.preferred_time),
      weekdays: (s.schedule_days || []).map((d) => d.weekday).sort((a, b) => a - b),
    }));
  },

  async listAllPendingOrConfirmedOccurrences() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const schedMap = new Map(state.schedules.map((s) => [s.id, s]));
      return state.scheduled_orders
        .filter((o) =>
          ['pending_confirmation', 'confirmed', 'unavailable', 'execution_failed'].includes(o.status)
        )
        .map((o) => {
          const sched = schedMap.get(o.schedule_id);
          return {
            ...o,
            user_id: sched?.user_id || null,
            schedule: sched || null,
          };
        })
        .filter((o) => Boolean(o.user_id));
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .select('*, schedules!inner(id, user_id, title, meal_type, preferred_time, selection_mode, fixed_food_item_id, payment_method, active, timezone)')
      .in('status', ['pending_confirmation', 'confirmed', 'unavailable', 'execution_failed']);
    if (error) throw new Error(error.message);
    return (data || []).map((o) => ({
      ...o,
      user_id: o.schedules?.user_id || null,
      schedule: o.schedules || null,
    }));
  },

  async savePushSubscription(userId, sub, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const record = {
      id: crypto.randomUUID(),
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: sub.keys?.p256dh || sub.p256dh || '',
      auth: sub.keys?.auth || sub.auth || '',
      user_agent: sub.user_agent || null,
      active: true,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.push_subscriptions)) state.push_subscriptions = [];
      const idx = state.push_subscriptions.findIndex(
        (p) => p.user_id === userId && p.endpoint === record.endpoint
      );
      if (idx >= 0) {
        state.push_subscriptions[idx] = {
          ...state.push_subscriptions[idx],
          p256dh: record.p256dh,
          auth: record.auth,
          user_agent: record.user_agent,
          active: true,
          is_active: true,
          updated_at: record.updated_at,
        };
        persistDemoState();
        return state.push_subscriptions[idx];
      }
      state.push_subscriptions.push(record);
      persistDemoState();
      return record;
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(record, { onConflict: 'user_id,endpoint' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async deactivatePushSubscription(userId, endpoint, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.push_subscriptions)) return null;
      const idx = state.push_subscriptions.findIndex(
        (p) => p.user_id === userId && p.endpoint === endpoint
      );
      if (idx < 0) return null;
      state.push_subscriptions[idx].active = false;
      state.push_subscriptions[idx].is_active = false;
      state.push_subscriptions[idx].updated_at = new Date().toISOString();
      persistDemoState();
      return state.push_subscriptions[idx];
    }

    const { data, error } = await supabase
      .from('push_subscriptions')
      .update({ active: false, is_active: false, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('endpoint', endpoint)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data || null;
  },

  async listUserPushSubscriptions(userId, { activeOnly = true, dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.push_subscriptions)) state.push_subscriptions = [];
      return state.push_subscriptions.filter(
        (p) => p.user_id === userId && (!activeOnly || p.is_active)
      );
    }

    let query = supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId);
    if (activeOnly) query = query.eq('is_active', true);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async upsertAutomationJobIdempotent(job) {
    const supabase = getSupabaseClient();
    const record = {
      id: crypto.randomUUID(),
      user_id: job.user_id,
      schedule_id: job.schedule_id ?? null,
      scheduled_order_id: job.scheduled_order_id ?? null,
      job_type: job.job_type,
      idempotency_key: job.idempotency_key,
      status: job.status || 'completed',
      attempts: Number(job.attempts || 1),
      max_attempts: Number(job.max_attempts || 3),
      next_retry_at: job.next_retry_at ?? null,
      last_error: job.last_error ?? null,
      payload: job.payload ?? {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.automation_jobs)) state.automation_jobs = [];
      const existing = state.automation_jobs.find(
        (j) => j.idempotency_key === record.idempotency_key
      );
      if (existing) return { created: false, job: existing };
      state.automation_jobs.unshift(record);
      if (state.automation_jobs.length > 500) {
        state.automation_jobs = state.automation_jobs.slice(0, 500);
      }
      persistDemoState();
      return { created: true, job: record };
    }

    const { data: existing } = await supabase
      .from('automation_jobs')
      .select('*')
      .eq('idempotency_key', record.idempotency_key)
      .maybeSingle();
    if (existing) return { created: false, job: existing };

    const { data, error } = await supabase
      .from('automation_jobs')
      .insert(record)
      .select()
      .single();
    if (error) {
      if (error.code === '23505') {
        const { data: dupe } = await supabase
          .from('automation_jobs')
          .select('*')
          .eq('idempotency_key', record.idempotency_key)
          .maybeSingle();
        return { created: false, job: dupe };
      }
      throw new Error(error.message);
    }
    return { created: true, job: data };
  },

  async updateAutomationJob(id, patch) {
    const supabase = getSupabaseClient();
    const fullPatch = { ...patch, updated_at: new Date().toISOString() };
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.automation_jobs)) return null;
      const idx = state.automation_jobs.findIndex((j) => j.id === id);
      if (idx < 0) return null;
      state.automation_jobs[idx] = { ...state.automation_jobs[idx], ...fullPatch };
      persistDemoState();
      return state.automation_jobs[idx];
    }

    const { data, error } = await supabase
      .from('automation_jobs')
      .update(fullPatch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async listUserAutomationJobs(userId, { limit = 30, dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.automation_jobs)) state.automation_jobs = [];
      return state.automation_jobs
        .filter((j) => j.user_id === userId)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, limit);
    }

    const { data, error } = await supabase
      .from('automation_jobs')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return data || [];
  },
};
