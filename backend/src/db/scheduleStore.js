import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { getSupabaseClient } from '../config/supabase.js';
import {
  createInitialDemoState,
  DEMO_FOOD_ITEMS,
  DEMO_USER_ID,
  hashPassword,
  verifyPasswordHash,
} from './demoSeed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// routes guest sessions (DEMO_USER_ID) to isolated in-memory/tmp store instead of live supabase
function resolveClientForUser(userId, dbClient) {
  if (dbClient) return dbClient;
  if (userId === DEMO_USER_ID) return null;
  return getSupabaseClient();
}

function isGuestOwnedOccurrenceInDemoStore(occurrenceId, dbClient) {
  if (dbClient) return false;
  const state = ensureDemoState();
  return state.scheduled_orders.some(
    (o) => o.id === occurrenceId && o.user_id === DEMO_USER_ID
  );
}

function makeDeterministicGuestUuid(seed) {
  const hex = crypto.createHash('sha256').update(String(seed)).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const DEFAULT_DEMO_DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), 'demo-db.json')
  : path.resolve(__dirname, '../../data/demo-db.json');

let demoDbPath = process.env.DEMO_DB_PATH || DEFAULT_DEMO_DB_PATH;
let demoState = null;
let demoWriteSeq = 0;

function backupCorruptDemoFile() {
  try {
    if (fs.existsSync(demoDbPath)) {
      const backupPath = `${demoDbPath}.corrupt-${Date.now()}.bak`;
      fs.renameSync(demoDbPath, backupPath);
      return backupPath;
    }
  } catch {
    // Non-fatal if backup rename fails
  }
  return null;
}

function ensureDemoState() {
  if (demoState) return demoState;
  try {
    if (fs.existsSync(demoDbPath)) {
      const raw = fs.readFileSync(demoDbPath, 'utf-8');
      if (!raw || !raw.trim()) {
        throw new Error('demo-db.json is empty');
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('demo-db.json root value must be an object');
      }
      demoState = parsed;
      // Backfill Phase 05 catalogue metadata if an older demo-db.json is loaded
      if (Array.isArray(demoState.food_items)) {
        let changed = false;
        const existingIds = new Set(demoState.food_items.map((f) => f.id));
        const seedById = new Map(DEMO_FOOD_ITEMS.map((f) => [f.id, f]));
        for (const item of demoState.food_items) {
          const seed = seedById.get(item.id);
          if (!seed) continue;
          if (item.spice_level === undefined) {
            item.spice_level = seed.spice_level;
            changed = true;
          }
          if (item.is_vegan === undefined) {
            item.is_vegan = seed.is_vegan;
            changed = true;
          }
          if (item.contains_egg === undefined) {
            item.contains_egg = seed.contains_egg;
            changed = true;
          }
        }
        for (const seed of DEMO_FOOD_ITEMS) {
          if (!existingIds.has(seed.id)) {
            demoState.food_items.push({ ...seed });
            changed = true;
          }
        }
        if (changed) persistDemoState();
      }
      return demoState;
    }
  } catch (err) {
    const backupPath = backupCorruptDemoFile();
    if (process.env.NODE_ENV !== 'test') {
      console.warn(
        `Reinitializing demo-db.json (${err.message})${
          backupPath ? `; backup saved to ${backupPath}` : ''
        }`
      );
    }
  }
  demoState = createInitialDemoState();
  persistDemoState();
  return demoState;
}

/**
 * Atomic Demo Mode persistence: writes full JSON to a unique temp file in the
 * same directory, then atomically renames it over `demoDbPath`.
 */
function persistDemoState() {
  if (!demoState) return;
  const dir = path.dirname(demoDbPath);
  demoWriteSeq += 1;
  const tmpPath = `${demoDbPath}.${process.pid}.${demoWriteSeq}.tmp`;
  const serialized = JSON.stringify(demoState, null, 2);
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, demoDbPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    // fall back to in-memory state on read-only serverless filesystems
    if (['EROFS', 'EACCES', 'ENOENT'].includes(err?.code)) {
      return;
    }
    throw err;
  }
}

export function flushDemoState() {
  if (demoState) {
    persistDemoState();
  }
}

export function getDemoStoreHealth() {
  try {
    const state = ensureDemoState();
    return {
      ok: true,
      mode: 'demo',
      fileExists: fs.existsSync(demoDbPath),
      schedulesCount: Array.isArray(state.schedules) ? state.schedules.length : 0,
      catalogueCount: Array.isArray(state.food_items) ? state.food_items.length : 0,
    };
  } catch (err) {
    return { ok: false, mode: 'demo', error: 'Demo store unavailable' };
  }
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
            nutrition_tags: Array.isArray(item.nutrition_tags)
              ? item.nutrition_tags
              : ['balanced'],
            approx_calories: Number(item.approx_calories ?? 480),
            approx_protein_grams: Number(item.approx_protein_grams ?? 14),
            approx_carbs_grams: Number(item.approx_carbs_grams ?? 58),
            approx_fat_grams: Number(item.approx_fat_grams ?? 14),
            available: Boolean(
              (item.availability_status ?? true) && (rest?.availability_status ?? true)
            ),
            restaurant_name: rest?.name || 'Unknown Restaurant',
            restaurant_rating: Number(rest?.rating ?? 4.2),
            delivery_fee: Number(rest?.delivery_fee ?? 15),
            eta_minutes: Number(rest?.eta_minutes ?? 25),
            restaurant_available: Boolean(rest?.availability_status ?? true),
            open_late: Boolean(rest?.open_late),
            late_night_hours: rest?.late_night_hours || null,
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
        spice_level: item.spice_level || 'medium',
        is_vegan: Boolean(item.is_vegan),
        contains_egg: Boolean(item.contains_egg),
        cuisine: item.cuisine || 'Indian',
        nutrition_tags: Array.isArray(item.nutrition_tags)
          ? item.nutrition_tags
          : ['balanced'],
        approx_calories: Number(item.approx_calories ?? 480),
        approx_protein_grams: Number(item.approx_protein_grams ?? 14),
        approx_carbs_grams: Number(item.approx_carbs_grams ?? 58),
        approx_fat_grams: Number(item.approx_fat_grams ?? 14),
        meal_tags: Array.isArray(item.meal_tags) ? item.meal_tags : ['lunch', 'dinner'],
        availability_status: item.availability_status,
        available: Boolean(
          item.availability_status && (item.restaurants?.availability_status ?? true)
        ),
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
    const supabase = resolveClientForUser(userId, dbClient);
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
            campus_batch: Boolean(s.campus_batch),
            auto_confirm: Boolean(s.auto_confirm),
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
      campus_batch: Boolean(s.campus_batch),
            auto_confirm: Boolean(s.auto_confirm),
      created_at: s.created_at,
      weekdays: (s.schedule_days || []).map((d) => d.weekday).sort((a, b) => a - b),
    }));
  },

  async getScheduleById(scheduleId, userId, { dbClient } = {}) {
    const all = await this.listSchedules(userId, { dbClient });
    return all.find((s) => s.id === scheduleId) || null;
  },

  async createSchedule(userId, payload, { dbClient } = {}) {
    const supabase = resolveClientForUser(userId, dbClient);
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
      campus_batch: Boolean(payload.campus_batch),
      auto_confirm: Boolean(payload.auto_confirm),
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
        campus_batch: _cb,
        auto_confirm: _ac,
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
    const supabase = resolveClientForUser(userId, dbClient);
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
        campus_batch:
          updates.campus_batch !== undefined
            ? Boolean(updates.campus_batch)
            : Boolean(existing.campus_batch),
        auto_confirm:
          updates.auto_confirm !== undefined
            ? Boolean(updates.auto_confirm)
            : Boolean(existing.auto_confirm),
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
    if (updates.campus_batch !== undefined) patch.campus_batch = Boolean(updates.campus_batch);
    if (updates.auto_confirm !== undefined) patch.auto_confirm = Boolean(updates.auto_confirm);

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
        campus_batch: _cb,
        auto_confirm: _ac,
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
    const supabase = resolveClientForUser(userId, dbClient);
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

  /**
   * Batched lookup to prevent N+1 queries when enriching schedule lists.
   */
  async listScheduledOrdersForSchedules(scheduleIds = [], { dbClient } = {}) {
    if (!Array.isArray(scheduleIds) || scheduleIds.length === 0) {
      return [];
    }
    const idSet = new Set(scheduleIds);
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      return state.scheduled_orders
        .filter((o) => o.schedule_id && idSet.has(o.schedule_id))
        .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
    }

    const { data, error } = await supabase
      .from('scheduled_orders')
      .select('*')
      .in('schedule_id', Array.from(idSet))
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
    const isGuestOcc = payload?.user_id === DEMO_USER_ID;
    const existing = isGuestOcc
      ? ensureDemoState().scheduled_orders.find(
          (o) => o.schedule_id === payload.schedule_id && o.scheduled_date === payload.scheduled_date
        ) || null
      : await this.findOccurrence(payload.schedule_id, payload.scheduled_date);
    if (existing) {
      return { created: false, occurrence: existing };
    }

    const supabase = isGuestOcc ? null : getSupabaseClient();
    const record = {
      id: isGuestOcc
        ? makeDeterministicGuestUuid(`guest-occ:${payload.schedule_id}:${payload.scheduled_date}`)
        : crypto.randomUUID(),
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
      ai_reasoning: Array.isArray(payload.ai_reasoning) ? payload.ai_reasoning : [],
      ai_source: payload.ai_source ?? null,
      lifecycle_stage: payload.lifecycle_stage || 'OCCURRENCE_GENERATED',
      prepare_at: payload.prepare_at ?? null,
      cart_snapshot: payload.cart_snapshot ?? null,
      campus_batch: Boolean(payload.campus_batch),
      auto_confirm: Boolean(payload.auto_confirm),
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
        ai_reasoning: _ar,
        ai_source: _as,
        campus_batch: _cb,
        auto_confirm: _ac,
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
      spice_level: 'medium',
      nutrition_focus: 'balanced',
      preferred_cuisines: ['North Indian', 'South Indian'],
      disliked_items: [],
      liked_food_ids: [],
      disliked_food_ids: [],
      daily_budget: 150,
      budget_period: 'monthly',
      budget_amount: 3000,
      meal_allocation: { breakfast: 15, lunch: 35, snacks: 15, dinner: 35 },
      budget_alerts_enabled: true,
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
      return {
        ...defaultPrefs,
        ...pref,
        daily_budget: Number(pref.daily_budget),
        budget_period: pref.budget_period || 'monthly',
        budget_amount: Number(pref.budget_amount ?? 3000),
        meal_allocation: pref.meal_allocation || { breakfast: 15, lunch: 35, snacks: 15, dinner: 35 },
        budget_alerts_enabled: pref.budget_alerts_enabled !== false,
        spice_level: pref.spice_level || 'medium',
        nutrition_focus: pref.nutrition_focus || 'balanced',
        liked_food_ids: Array.isArray(pref.liked_food_ids) ? pref.liked_food_ids : [],
        disliked_food_ids: Array.isArray(pref.disliked_food_ids) ? pref.disliked_food_ids : [],
      };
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
      budget_period: data.budget_period || 'monthly',
      budget_amount: Number(data.budget_amount ?? 3000),
      meal_allocation: data.meal_allocation || { breakfast: 15, lunch: 35, snacks: 15, dinner: 35 },
      budget_alerts_enabled: data.budget_alerts_enabled !== false,
      meal_type: data.meal_type || 'lunch',
      variety_preference: data.variety_preference || 'balanced',
      spice_level: data.spice_level || 'medium',
      nutrition_focus: data.nutrition_focus || 'balanced',
      liked_food_ids: Array.isArray(data.liked_food_ids) ? data.liked_food_ids : [],
      disliked_food_ids: Array.isArray(data.disliked_food_ids) ? data.disliked_food_ids : [],
    };
  },

  async upsertFoodPreferences(userId, updates, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const payload = {
      user_id: userId,
      dietary_type: updates.dietary_type,
      spice_level: updates.spice_level || 'medium',
      nutrition_focus: updates.nutrition_focus || 'balanced',
      preferred_cuisines: Array.isArray(updates.preferred_cuisines)
        ? updates.preferred_cuisines
        : [],
      disliked_items: Array.isArray(updates.disliked_items)
        ? updates.disliked_items
        : [],
      liked_food_ids: Array.isArray(updates.liked_food_ids)
        ? updates.liked_food_ids
        : [],
      disliked_food_ids: Array.isArray(updates.disliked_food_ids)
        ? updates.disliked_food_ids
        : [],
      daily_budget: Number(updates.daily_budget),
      budget_period: updates.budget_period || 'monthly',
      budget_amount: Number(updates.budget_amount ?? 3000),
      meal_allocation: updates.meal_allocation || { breakfast: 15, lunch: 35, snacks: 15, dinner: 35 },
      budget_alerts_enabled: updates.budget_alerts_enabled !== false,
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
      // Fallback if migration 003 / 011 columns are not yet applied remotely
      const {
        meal_type: _m,
        variety_preference: _v,
        spice_level: _sp,
        nutrition_focus: _nf,
        budget_period: _bp,
        budget_amount: _ba,
        meal_allocation: _ma,
        budget_alerts_enabled: _bae,
        liked_food_ids: _lf,
        disliked_food_ids: _df,
        ...corePayload
      } = payload;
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
        spice_level: payload.spice_level,
        liked_food_ids: payload.liked_food_ids,
        disliked_food_ids: payload.disliked_food_ids,
      };
    }

    if (error) throw new Error(error.message);
    return {
      ...data,
      daily_budget: Number(data.daily_budget),
      meal_type: data.meal_type || payload.meal_type,
      variety_preference: data.variety_preference || payload.variety_preference,
      spice_level: data.spice_level || payload.spice_level,
      liked_food_ids: Array.isArray(data.liked_food_ids)
        ? data.liked_food_ids
        : payload.liked_food_ids,
      disliked_food_ids: Array.isArray(data.disliked_food_ids)
        ? data.disliked_food_ids
        : payload.disliked_food_ids,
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

  async listRecentMealContext(userId, limit = 6) {
    const [recentOccs, catalogue] = await Promise.all([
      this.listUserOccurrences(userId),
      this.listCatalogue(),
    ]);
    const itemById = new Map((catalogue.food_items || []).map((f) => [f.id, f]));
    return recentOccs
      .filter((o) => o.food_item_id && o.status !== 'skipped')
      .sort((a, b) => {
        const dCmp = String(b.scheduled_date || '').localeCompare(
          String(a.scheduled_date || '')
        );
        if (dCmp !== 0) return dCmp;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      })
      .slice(0, limit)
      .map((o) => {
        const food = itemById.get(o.food_item_id);
        return {
          food_item_id: o.food_item_id,
          restaurant_id: food?.restaurant_id || null,
          cuisine: food?.cuisine || null,
          scheduled_date: o.scheduled_date,
        };
      });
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
    const supabase = resolveClientForUser(userId, dbClient);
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
    const supabase = isGuestOwnedOccurrenceInDemoStore(occurrenceId, dbClient)
      ? null
      : dbClient || getSupabaseClient();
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
    if (error && error.message?.includes('column')) {
      const { ai_reasoning: _ar, ai_source: _as, ...safePatch } = patch;
      const retry = await supabase
        .from('scheduled_orders')
        .update(safePatch)
        .eq('id', occurrenceId)
        .select()
        .single();
      if (retry.error) throw new Error(retry.error.message);
      return retry.data;
    }
    if (error) throw new Error(error.message);
    return data;
  },

  /**
   * Atomic conditional update: succeeds only if current status is in `expectedStatuses`.
   * Prevents race conditions between concurrent workers or multi-process confirmations.
   */
  async updateOccurrenceIfStatus(occurrenceId, expectedStatuses, patch, { dbClient } = {}) {
    const supabase = isGuestOwnedOccurrenceInDemoStore(occurrenceId, dbClient)
      ? null
      : dbClient || getSupabaseClient();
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
    const supabase = resolveClientForUser(user_id, null);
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
    const supabase = resolveClientForUser(userId, null);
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
    const supabase = resolveClientForUser(entry?.user_id, null);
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
      campus_batch: Boolean(entry.campus_batch),
      student_rewards_savings: Number(entry.student_rewards_savings || 0),
      mcp_cart_id: entry.mcp_cart_id || null,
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

    let { data, error } = await supabase
      .from('order_history')
      .upsert(record, { onConflict: 'scheduled_order_id' })
      .select()
      .single();
    if (error && error.message?.includes('column')) {
      const {
        campus_batch: _cb,
        auto_confirm: _ac,
        student_rewards_savings: _sr,
        mcp_cart_id: _mc,
        ...coreRecord
      } = record;
      const retry = await supabase
        .from('order_history')
        .upsert(coreRecord, { onConflict: 'scheduled_order_id' })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }
    if (error) throw new Error(error.message);
    return data;
  },

  async deleteOrderHistoryByOccurrenceId(occurrenceId, userId) {
    const supabase = resolveClientForUser(userId, null);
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
    const supabase = resolveClientForUser(userId, dbClient);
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
    const supabase = resolveClientForUser(job?.user_id, null);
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
    const supabase = resolveClientForUser(userId, dbClient);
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

  // --- Phase 06: Notification Preferences, In-App Inbox & Automation Logs ---

  async getNotificationPreferences(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const defaults = {
      user_id: userId,
      in_app_enabled: true,
      browser_push_enabled: false,
      reminder_lead_minutes: 30,
      category_confirmations: true,
      category_missed: true,
      category_price_alerts: true,
      category_holidays: true,
      quiet_hours_enabled: false,
      quiet_hours_start: '22:30',
      quiet_hours_end: '07:00',
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notification_preferences)) {
        state.notification_preferences = [];
      }
      let existing = state.notification_preferences.find((p) => p.user_id === userId);
      if (!existing) {
        existing = { ...defaults };
        state.notification_preferences.push(existing);
        persistDemoState();
      }
      return { ...defaults, ...existing };
    }

    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error && (error.message?.includes('does not exist') || error.message?.includes('column'))) {
      return defaults;
    }
    if (error) throw new Error(error.message);
    return data ? { ...defaults, ...data } : defaults;
  },

  async upsertNotificationPreferences(userId, updates, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const current = await this.getNotificationPreferences(userId, { dbClient });
    const payload = {
      user_id: userId,
      in_app_enabled:
        updates.in_app_enabled !== undefined
          ? Boolean(updates.in_app_enabled)
          : current.in_app_enabled,
      browser_push_enabled:
        updates.browser_push_enabled !== undefined
          ? Boolean(updates.browser_push_enabled)
          : current.browser_push_enabled,
      reminder_lead_minutes:
        updates.reminder_lead_minutes !== undefined
          ? Number(updates.reminder_lead_minutes)
          : current.reminder_lead_minutes,
      category_confirmations:
        updates.category_confirmations !== undefined
          ? Boolean(updates.category_confirmations)
          : current.category_confirmations,
      category_missed:
        updates.category_missed !== undefined
          ? Boolean(updates.category_missed)
          : current.category_missed,
      category_price_alerts:
        updates.category_price_alerts !== undefined
          ? Boolean(updates.category_price_alerts)
          : current.category_price_alerts,
      category_holidays:
        updates.category_holidays !== undefined
          ? Boolean(updates.category_holidays)
          : current.category_holidays,
      quiet_hours_enabled:
        updates.quiet_hours_enabled !== undefined
          ? Boolean(updates.quiet_hours_enabled)
          : current.quiet_hours_enabled,
      quiet_hours_start: updates.quiet_hours_start || current.quiet_hours_start || '22:30',
      quiet_hours_end: updates.quiet_hours_end || current.quiet_hours_end || '07:00',
      updated_at: new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.notification_preferences)) {
        state.notification_preferences = [];
      }
      const idx = state.notification_preferences.findIndex((p) => p.user_id === userId);
      if (idx >= 0) {
        state.notification_preferences[idx] = payload;
      } else {
        state.notification_preferences.push(payload);
      }
      persistDemoState();
      return payload;
    }

    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single();
    if (error && (error.message?.includes('does not exist') || error.message?.includes('column'))) {
      return payload;
    }
    if (error) throw new Error(error.message);
    return data;
  },

  async createAppNotificationIdempotent(payload, { dbClient } = {}) {
    const supabase = resolveClientForUser(payload?.user_id, dbClient);
    const record = {
      id: crypto.randomUUID(),
      user_id: payload.user_id,
      category: payload.category || 'system',
      severity: payload.severity || 'info',
      title: String(payload.title || 'Notification'),
      message: String(payload.message || ''),
      action_url: payload.action_url || null,
      action_label: payload.action_label || null,
      occurrence_id: payload.occurrence_id || null,
      schedule_id: payload.schedule_id || null,
      dedupe_key: String(payload.dedupe_key || `${payload.category}:${crypto.randomUUID()}`),
      is_read: false,
      read_at: null,
      dismissed: false,
      delivery_channels: Array.isArray(payload.delivery_channels)
        ? payload.delivery_channels
        : ['in_app'],
      delivery_status: payload.delivery_status || 'delivered',
      created_at: payload.created_at || new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.app_notifications)) state.app_notifications = [];
      const existing = state.app_notifications.find(
        (n) => n.user_id === record.user_id && n.dedupe_key === record.dedupe_key
      );
      if (existing) {
        return { created: false, notification: existing };
      }
      state.app_notifications.push(record);
      // Keep inbox bounded per user (latest 200 items)
      const userCount = state.app_notifications.filter((n) => n.user_id === record.user_id).length;
      if (userCount > 200) {
        const sorted = [...state.app_notifications].sort((a, b) =>
          b.created_at.localeCompare(a.created_at)
        );
        state.app_notifications = sorted.slice(0, 500);
      }
      persistDemoState();
      return { created: true, notification: record };
    }

    const { data: existing } = await supabase
      .from('app_notifications')
      .select('*')
      .eq('user_id', record.user_id)
      .eq('dedupe_key', record.dedupe_key)
      .maybeSingle();
    if (existing) {
      return { created: false, notification: existing };
    }

    const { data, error } = await supabase
      .from('app_notifications')
      .insert(record)
      .select()
      .single();
    if (error && (error.message?.includes('does not exist') || error.message?.includes('column'))) {
      return { created: false, notification: null };
    }
    if (error) {
      if (error.code === '23505') {
        const { data: dupe } = await supabase
          .from('app_notifications')
          .select('*')
          .eq('user_id', record.user_id)
          .eq('dedupe_key', record.dedupe_key)
          .maybeSingle();
        return { created: false, notification: dupe };
      }
      throw new Error(error.message);
    }
    return { created: true, notification: data };
  },

  async listAppNotifications(
    userId,
    { limit = 40, includeDismissed = false, unreadOnly = false, dbClient } = {}
  ) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.app_notifications)) state.app_notifications = [];
      let rows = state.app_notifications.filter((n) => n.user_id === userId);
      if (!includeDismissed) rows = rows.filter((n) => !n.dismissed);
      if (unreadOnly) rows = rows.filter((n) => !n.is_read);
      return rows
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, limit);
    }

    let q = supabase
      .from('app_notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (!includeDismissed) q = q.eq('dismissed', false);
    if (unreadOnly) q = q.eq('is_read', false);
    const { data, error } = await q;
    if (error && error.message?.includes('does not exist')) return [];
    if (error) throw new Error(error.message);
    return data || [];
  },

  async markAppNotificationRead(userId, notificationId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const readAt = new Date().toISOString();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.app_notifications)) return null;
      const item = state.app_notifications.find(
        (n) => n.id === notificationId && n.user_id === userId && !n.dismissed
      );
      if (!item) return null;
      item.is_read = true;
      item.read_at = item.read_at || readAt;
      persistDemoState();
      return item;
    }

    const { data, error } = await supabase
      .from('app_notifications')
      .update({ is_read: true, read_at: readAt })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select()
      .maybeSingle();
    if (error && error.message?.includes('does not exist')) return null;
    if (error) throw new Error(error.message);
    return data || null;
  },

  async markAllAppNotificationsRead(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const readAt = new Date().toISOString();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.app_notifications)) return 0;
      let count = 0;
      for (const n of state.app_notifications) {
        if (n.user_id === userId && !n.dismissed && !n.is_read) {
          n.is_read = true;
          n.read_at = readAt;
          count += 1;
        }
      }
      if (count > 0) persistDemoState();
      return count;
    }

    const { data, error } = await supabase
      .from('app_notifications')
      .update({ is_read: true, read_at: readAt })
      .eq('user_id', userId)
      .eq('dismissed', false)
      .eq('is_read', false)
      .select('id');
    if (error && error.message?.includes('does not exist')) return 0;
    if (error) throw new Error(error.message);
    return (data || []).length;
  },

  async dismissAppNotification(userId, notificationId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.app_notifications)) return false;
      const item = state.app_notifications.find(
        (n) => n.id === notificationId && n.user_id === userId
      );
      if (!item) return false;
      item.dismissed = true;
      item.is_read = true;
      persistDemoState();
      return true;
    }

    const { data, error } = await supabase
      .from('app_notifications')
      .update({ dismissed: true, is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select('id');
    if (error && error.message?.includes('does not exist')) return false;
    if (error) throw new Error(error.message);
    return (data || []).length > 0;
  },

  async addAutomationLog(entry, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const record = {
      id: crypto.randomUUID(),
      user_id: entry.user_id || null,
      event_type: String(entry.event_type || 'automation_tick'),
      status: ['ok', 'warning', 'error'].includes(entry.status) ? entry.status : 'ok',
      summary: String(entry.summary || ''),
      details: entry.details && typeof entry.details === 'object' ? entry.details : {},
      created_at: entry.created_at || new Date().toISOString(),
    };

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.automation_logs)) state.automation_logs = [];
      state.automation_logs.push(record);
      if (state.automation_logs.length > 200) {
        state.automation_logs = state.automation_logs
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, 150);
      }
      persistDemoState();
      return record;
    }

    const { data, error } = await supabase
      .from('automation_logs')
      .insert(record)
      .select()
      .single();
    if (error && error.message?.includes('does not exist')) return record;
    if (error) throw new Error(error.message);
    return data;
  },

  async listAutomationLogs(userId, { limit = 20, dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.automation_logs)) state.automation_logs = [];
      return state.automation_logs
        .filter((l) => !userId || !l.user_id || l.user_id === userId)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, limit);
    }

    let q = supabase
      .from('automation_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (userId) {
      q = q.or(`user_id.eq.${userId},user_id.is.null`);
    }
    const { data, error } = await q;
    if (error && error.message?.includes('does not exist')) return [];
    if (error) throw new Error(error.message);
    return data || [];
  },

  async listMealGroups(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.meal_groups)) state.meal_groups = [];
      if (!Array.isArray(state.meal_group_members)) state.meal_group_members = [];
      const groups = state.meal_groups.filter((g) => g.owner_user_id === userId);
      return groups.map((g) => ({
        ...g,
        members: state.meal_group_members.filter((m) => m.group_id === g.id),
      }));
    }
    const { data: groups, error } = await supabase
      .from('meal_groups')
      .select('*, meal_group_members(*)')
      .eq('owner_user_id', userId)
      .order('created_at', { ascending: true });
    if (error && error.message?.includes('does not exist')) return [];
    if (error) throw new Error(error.message);
    return (groups || []).map((g) => ({
      ...g,
      members: Array.isArray(g.meal_group_members) ? g.meal_group_members : [],
    }));
  },

  async getMealGroupById(groupId, userId, { dbClient } = {}) {
    const groups = await this.listMealGroups(userId, { dbClient });
    return groups.find((g) => g.id === groupId) || null;
  },

  async createMealGroup(payload, members = [], { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const now = new Date().toISOString();
    const groupRow = {
      id: payload.id || crypto.randomUUID(),
      owner_user_id: payload.owner_user_id,
      name: payload.name,
      hostel_address: payload.hostel_address || 'Hostel Block B, Campus Gate',
      invite_code: payload.invite_code,
      restaurant_id: payload.restaurant_id,
      restaurant_name: payload.restaurant_name,
      meal_type: payload.meal_type || 'dinner',
      days_of_week: Array.isArray(payload.days_of_week) ? payload.days_of_week : [1, 3, 5],
      scheduled_time: payload.scheduled_time || '20:30',
      is_active: payload.is_active !== false,
      campus_batch: Boolean(payload.campus_batch),
      created_at: now,
      updated_at: now,
    };
    const memberRows = members.map((m) => ({
      id: m.id || crypto.randomUUID(),
      group_id: groupRow.id,
      user_id: m.user_id || null,
      display_name: m.display_name,
      avatar_seed: m.avatar_seed || String(m.display_name || 'RM').slice(0, 2).toUpperCase(),
      dietary_preference: m.dietary_preference || 'veg',
      spice_level: m.spice_level || 'medium',
      custom_note: m.custom_note || '',
      selected_dish_id: m.selected_dish_id || null,
      selected_dish_name: m.selected_dish_name || null,
      selected_dish_price: Number(m.selected_dish_price || 0),
      is_confirmed: Boolean(m.is_confirmed),
      is_skipped: Boolean(m.is_skipped),
      created_at: now,
      updated_at: now,
    }));

    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.meal_groups)) state.meal_groups = [];
      if (!Array.isArray(state.meal_group_members)) state.meal_group_members = [];
      state.meal_groups.push(groupRow);
      state.meal_group_members.push(...memberRows);
      persistDemoState();
      return { ...groupRow, members: memberRows };
    }

    const { data: created, error } = await supabase
      .from('meal_groups')
      .insert(groupRow)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (memberRows.length > 0) {
      await supabase.from('meal_group_members').insert(memberRows);
    }
    return { ...created, members: memberRows };
  },

  async updateMealGroup(groupId, userId, patch, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const now = new Date().toISOString();
    if (!supabase) {
      const state = ensureDemoState();
      const idx = (state.meal_groups || []).findIndex(
        (g) => g.id === groupId && g.owner_user_id === userId
      );
      if (idx < 0) return null;
      state.meal_groups[idx] = { ...state.meal_groups[idx], ...patch, updated_at: now };
      persistDemoState();
      const members = (state.meal_group_members || []).filter((m) => m.group_id === groupId);
      return { ...state.meal_groups[idx], members };
    }
    const { data, error } = await supabase
      .from('meal_groups')
      .update({ ...patch, updated_at: now })
      .eq('id', groupId)
      .eq('owner_user_id', userId)
      .select('*, meal_group_members(*)')
      .single();
    if (error) return null;
    return {
      ...data,
      members: Array.isArray(data.meal_group_members) ? data.meal_group_members : [],
    };
  },

  async addGroupMember(groupId, member, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const now = new Date().toISOString();
    const row = {
      id: member.id || crypto.randomUUID(),
      group_id: groupId,
      user_id: member.user_id || null,
      display_name: member.display_name,
      avatar_seed: member.avatar_seed || String(member.display_name || 'RM').slice(0, 2).toUpperCase(),
      dietary_preference: member.dietary_preference || 'veg',
      spice_level: member.spice_level || 'medium',
      custom_note: member.custom_note || '',
      selected_dish_id: member.selected_dish_id || null,
      selected_dish_name: member.selected_dish_name || null,
      selected_dish_price: Number(member.selected_dish_price || 0),
      is_confirmed: Boolean(member.is_confirmed),
      is_skipped: Boolean(member.is_skipped),
      created_at: now,
      updated_at: now,
    };
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.meal_group_members)) state.meal_group_members = [];
      state.meal_group_members.push(row);
      persistDemoState();
      return row;
    }
    const { data, error } = await supabase
      .from('meal_group_members')
      .insert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async updateGroupMember(groupId, memberId, patch, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const now = new Date().toISOString();
    if (!supabase) {
      const state = ensureDemoState();
      const idx = (state.meal_group_members || []).findIndex(
        (m) => m.id === memberId && m.group_id === groupId
      );
      if (idx < 0) return null;
      state.meal_group_members[idx] = {
        ...state.meal_group_members[idx],
        ...patch,
        updated_at: now,
      };
      persistDemoState();
      return state.meal_group_members[idx];
    }
    const { data, error } = await supabase
      .from('meal_group_members')
      .update({ ...patch, updated_at: now })
      .eq('id', memberId)
      .eq('group_id', groupId)
      .select()
      .single();
    if (error) return null;
    return data;
  },

  async deleteGroupMember(groupId, memberId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      const before = (state.meal_group_members || []).length;
      state.meal_group_members = (state.meal_group_members || []).filter(
        (m) => !(m.id === memberId && m.group_id === groupId)
      );
      const removed = state.meal_group_members.length < before;
      if (removed) persistDemoState();
      return removed;
    }
    const { error } = await supabase
      .from('meal_group_members')
      .delete()
      .eq('id', memberId)
      .eq('group_id', groupId);
    return !error;
  },

  async listAvailabilityPeriods(userId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.user_availability_periods)) {
        state.user_availability_periods = [];
      }
      return state.user_availability_periods
        .filter((p) => p.user_id === userId)
        .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
    }
    const { data, error } = await supabase
      .from('user_availability_periods')
      .select('*')
      .eq('user_id', userId)
      .order('start_date', { ascending: true });
    if (error && error.message?.includes('does not exist')) return [];
    if (error) throw new Error(error.message);
    return data || [];
  },

  async createAvailabilityPeriod(userId, payload, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    const row = {
      id: payload.id || crypto.randomUUID(),
      user_id: userId,
      start_date: payload.start_date,
      end_date: payload.end_date,
      reason: payload.reason || 'away',
      label: payload.label || 'Away',
      auto_pause_schedules: payload.auto_pause_schedules !== false,
      schedule_ids: Array.isArray(payload.schedule_ids) ? payload.schedule_ids : null,
      created_at: new Date().toISOString(),
    };
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.user_availability_periods)) {
        state.user_availability_periods = [];
      }
      state.user_availability_periods.push(row);
      persistDemoState();
      return row;
    }
    const { data, error } = await supabase
      .from('user_availability_periods')
      .insert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async deleteAvailabilityPeriod(userId, periodId, { dbClient } = {}) {
    const supabase = dbClient || getSupabaseClient();
    if (!supabase) {
      const state = ensureDemoState();
      if (!Array.isArray(state.user_availability_periods)) return null;
      const idx = state.user_availability_periods.findIndex(
        (p) => p.id === periodId && p.user_id === userId
      );
      if (idx < 0) return null;
      const [removed] = state.user_availability_periods.splice(idx, 1);
      persistDemoState();
      return removed;
    }
    const { data, error } = await supabase
      .from('user_availability_periods')
      .delete()
      .eq('id', periodId)
      .eq('user_id', userId)
      .select()
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  },

  async listDismissedSuggestionKeys(userId) {
    const state = ensureDemoState();
    if (!Array.isArray(state.dismissed_skip_suggestions)) {
      state.dismissed_skip_suggestions = [];
    }
    return state.dismissed_skip_suggestions
      .filter((d) => d.user_id === userId)
      .map((d) => d.suggestion_id);
  },

  async dismissSuggestionKey(userId, suggestionId) {
    const state = ensureDemoState();
    if (!Array.isArray(state.dismissed_skip_suggestions)) {
      state.dismissed_skip_suggestions = [];
    }
    const exists = state.dismissed_skip_suggestions.some(
      (d) => d.user_id === userId && d.suggestion_id === suggestionId
    );
    if (!exists) {
      state.dismissed_skip_suggestions.push({
        user_id: userId,
        suggestion_id: suggestionId,
        created_at: new Date().toISOString(),
      });
      persistDemoState();
    }
    return true;
  },
};
