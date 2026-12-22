import crypto from 'crypto';
import { addDaysToDateStr, computeScheduleTimeline, getTodayIstDateStr } from '../utils/timezone.js';

/**
 * Idempotently seeds realistic campus data for the dedicated Supabase Guest account
 * (`guest@swiggy-schedule.local`, "Rachit (Guest)"). Never runs for real Supabase users.
 */
export async function seedGuestAccount(adminClient, guestUserId) {
  if (!adminClient || !guestUserId) return { seeded: false, reason: 'missing_client_or_user' };

  try {
    // 1. Ensure profile exists
    await adminClient.from('profiles').upsert({
      id: guestUserId,
      name: 'Rachit (Guest)',
      email: 'guest@swiggy-schedule.local',
    });

    // 2. Fetch live catalogue items so all IDs satisfy FK constraints
    const { data: items = [], error: itemsErr } = await adminClient
      .from('food_items')
      .select('id, name, price, restaurant_id, dietary_type, availability_status')
      .eq('availability_status', true);

    if (itemsErr || !items || items.length === 0) {
      return { seeded: false, reason: itemsErr?.message || 'empty_catalogue' };
    }

    const eggItem =
      items.find((f) => /egg/i.test(f.name)) ||
      items.find((f) => f.dietary_type === 'non_veg') ||
      items[0];
    const brunchItem =
      items.find((f) => /dosa|idli/i.test(f.name)) ||
      items.find((f) => f.id !== eggItem.id) ||
      items[0];
    const aiPickItem =
      items.find((f) => /paneer|rajma|thali/i.test(f.name) && f.price <= 135) ||
      items.find((f) => f.id !== eggItem.id && f.id !== brunchItem.id) ||
      items[0];

    // 3. Seed Food Preferences & Budget (only if missing)
    const { data: existingPrefs } = await adminClient
      .from('food_preferences')
      .select('user_id')
      .eq('user_id', guestUserId)
      .maybeSingle();

    if (!existingPrefs) {
      await adminClient.from('food_preferences').insert({
        user_id: guestUserId,
        dietary_type: 'non_veg',
        spice_level: 'medium',
        preferred_cuisines: ['North Indian', 'South Indian', 'Bowls'],
        daily_budget: 150,
        budget_period: 'weekly',
        budget_amount: 3000,
      });
    }

    // 4. Seed 3 Recurring Schedules + Occurrences + Order History (only if user has 0 schedules)
    const { count: schedCount } = await adminClient
      .from('schedules')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', guestUserId);

    if (!schedCount || schedCount === 0) {
      const todayIst = getTodayIstDateStr();
      const lunchId = crypto.randomUUID();
      const nightId = crypto.randomUUID();
      const brunchId = crypto.randomUUID();

      const scheduleRows = [
        {
          id: lunchId,
          user_id: guestUserId,
          title: 'Weekday Class Lunch',
          meal_type: 'lunch',
          preferred_time: '13:00:00',
          selection_mode: 'fixed',
          fixed_food_item_id: eggItem.id,
          payment_method: 'upi',
          active: true,
          timezone: 'Asia/Kolkata',
          campus_batch: true,
          saved_dish_price: Number(eggItem.price || 125) + 5,
        },
        {
          id: nightId,
          user_id: guestUserId,
          title: 'Late-Night Study Fuel',
          meal_type: 'dinner',
          preferred_time: '22:00:00',
          selection_mode: 'ai',
          fixed_food_item_id: null,
          payment_method: 'upi',
          active: true,
          timezone: 'Asia/Kolkata',
          ai_budget: 140,
          campus_batch: true,
          saved_dish_price: Number(aiPickItem.price || 115) + 5,
        },
        {
          id: brunchId,
          user_id: guestUserId,
          title: 'Weekend Hostel Brunch',
          meal_type: 'lunch',
          preferred_time: '11:30:00',
          selection_mode: 'fixed',
          fixed_food_item_id: brunchItem.id,
          payment_method: 'upi',
          active: true,
          timezone: 'Asia/Kolkata',
          campus_batch: true,
          saved_dish_price: Number(brunchItem.price || 105) + 5,
        },
      ];

      await adminClient.from('schedules').insert(scheduleRows);

      const dayRows = [
        ...[1, 2, 3, 4, 5].map((wd) => ({ schedule_id: lunchId, weekday: wd })),
        ...[1, 2, 3, 4].map((wd) => ({ schedule_id: nightId, weekday: wd })),
        ...[6, 7].map((wd) => ({ schedule_id: brunchId, weekday: wd })),
      ];
      await adminClient.from('schedule_days').insert(dayRows);

      const makeOcc = ({ schedId, title, mealType, time, dayOffset, item, status }) => {
        const dateStr = addDaysToDateStr(todayIst, dayOffset);
        const timeline = computeScheduleTimeline(dateStr, time, 'Asia/Kolkata');
        const total = Number(item.price || 120) + 5;
        return {
          id: crypto.randomUUID(),
          user_id: guestUserId,
          schedule_id: schedId,
          schedule_title_snapshot: title,
          meal_type_snapshot: mealType,
          preferred_time_snapshot: time,
          timezone_snapshot: 'Asia/Kolkata',
          scheduled_date: dateStr,
          food_item_id: item.id,
          status,
          confirmation_deadline: timeline.confirmation_deadline,
          preferred_delivery_at: timeline.preferred_delivery_at,
          order_processing_at: timeline.order_processing_at,
          prepare_at: timeline.prepare_at,
          confirmed_at: status === 'confirmed' ? new Date().toISOString() : null,
          payment_method: 'upi',
          is_simulated: true,
          total_amount: total,
          campus_batch: true,
          lifecycle_stage: status === 'confirmed' ? 'SIMULATED_COMPLETED' : 'OCCURRENCE_GENERATED',
        };
      };

      const occRows = [
        makeOcc({ schedId: lunchId, title: 'Weekday Class Lunch', mealType: 'lunch', time: '13:00', dayOffset: 1, item: eggItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: nightId, title: 'Late-Night Study Fuel', mealType: 'dinner', time: '22:00', dayOffset: 1, item: aiPickItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: lunchId, title: 'Weekday Class Lunch', mealType: 'lunch', time: '13:00', dayOffset: 2, item: eggItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: nightId, title: 'Late-Night Study Fuel', mealType: 'dinner', time: '22:00', dayOffset: 2, item: aiPickItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: lunchId, title: 'Weekday Class Lunch', mealType: 'lunch', time: '13:00', dayOffset: 3, item: eggItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: brunchId, title: 'Weekend Hostel Brunch', mealType: 'lunch', time: '11:30', dayOffset: 4, item: brunchItem, status: 'pending_confirmation' }),
        makeOcc({ schedId: lunchId, title: 'Weekday Class Lunch', mealType: 'lunch', time: '13:00', dayOffset: -1, item: eggItem, status: 'confirmed' }),
        makeOcc({ schedId: nightId, title: 'Late-Night Study Fuel', mealType: 'dinner', time: '22:00', dayOffset: -2, item: aiPickItem, status: 'confirmed' }),
      ];

      await adminClient.from('scheduled_orders').insert(occRows);

      const confirmedOccs = occRows.filter((o) => o.status === 'confirmed');
      const historyRows = confirmedOccs.map((o) => {
        const item = o.food_item_id === eggItem.id ? eggItem : aiPickItem;
        return {
          id: crypto.randomUUID(),
          user_id: guestUserId,
          scheduled_order_id: o.id,
          food_item_id: item.id,
          food_name_snapshot: item.name,
          restaurant_name_snapshot: 'Campus Kitchen Partner',
          total_amount: o.total_amount,
          order_status: 'confirmed',
          payment_method: 'upi',
          is_simulated: true,
          campus_batch: true,
          student_rewards_savings: 15,
        };
      });
      await adminClient.from('order_history').insert(historyRows);
    }

    // 5. Seed 1 Active Group Meal ("Hostel Night Crew") with 3 friends (only if 0 groups)
    const { count: groupCount } = await adminClient
      .from('meal_groups')
      .select('id', { count: 'exact', head: true })
      .eq('owner_user_id', guestUserId);

    if (!groupCount || groupCount === 0) {
      const restId = aiPickItem.restaurant_id;
      const sameRestItems = items.filter((f) => f.restaurant_id === restId);
      const dish1 = sameRestItems[0] || aiPickItem;
      const dish2 = sameRestItems[1] || dish1;
      const dish3 = sameRestItems[2] || dish1;

      const { data: rest } = await adminClient
        .from('restaurants')
        .select('name')
        .eq('id', restId)
        .maybeSingle();

      const groupId = crypto.randomUUID();
      const { error: groupErr } = await adminClient.from('meal_groups').insert({
        id: groupId,
        owner_user_id: guestUserId,
        name: 'Hostel Night Crew',
        hostel_address: 'Hostel Block B, Campus Gate',
        invite_code: 'HNC304',
        restaurant_id: restId,
        restaurant_name: rest?.name || 'Hostel Bowl Co.',
        meal_type: 'dinner',
        days_of_week: [1, 3, 5],
        scheduled_time: '21:30',
        is_active: true,
        campus_batch: true,
      });

      if (!groupErr) {
        const toDiet = (d) => (d === 'non_veg' ? 'non_veg' : d === 'egg' ? 'egg' : 'veg');
        await adminClient.from('meal_group_members').insert([
          {
            id: crypto.randomUUID(),
            group_id: groupId,
            user_id: guestUserId,
            display_name: 'Aditya',
            avatar_seed: 'AD',
            dietary_preference: toDiet(dish1.dietary_type),
            spice_level: 'medium',
            selected_dish_id: dish1.id,
            selected_dish_name: dish1.name,
            selected_dish_price: Number(dish1.price || 115),
            is_confirmed: false,
            is_skipped: false,
          },
          {
            id: crypto.randomUUID(),
            group_id: groupId,
            display_name: 'Honnesha',
            avatar_seed: 'HO',
            dietary_preference: toDiet(dish2.dietary_type),
            spice_level: 'mild',
            selected_dish_id: dish2.id,
            selected_dish_name: dish2.name,
            selected_dish_price: Number(dish2.price || 110),
            is_confirmed: false,
            is_skipped: false,
          },
          {
            id: crypto.randomUUID(),
            group_id: groupId,
            display_name: 'Khushi',
            avatar_seed: 'KH',
            dietary_preference: toDiet(dish3.dietary_type),
            spice_level: 'spicy',
            selected_dish_id: dish3.id,
            selected_dish_name: dish3.name,
            selected_dish_price: Number(dish3.price || 120),
            is_confirmed: false,
            is_skipped: false,
          },
        ]);
      }
    }

    // 6. Seed 3 App Notifications (only if 0 notifications)
    const { count: notifCount } = await adminClient
      .from('app_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', guestUserId);

    if (!notifCount || notifCount === 0) {
      await adminClient.from('app_notifications').insert([
        {
          id: crypto.randomUUID(),
          user_id: guestUserId,
          category: 'reminder',
          title: 'Lunch ready to confirm',
          message: 'Weekday Class Lunch (Homestyle Egg Curry Meal) is lined up for 1:00 PM IST.',
          severity: 'info',
          action_url: '/confirmations',
          action_label: 'Review',
          dedupe_key: 'guest-seed:lunch-reminder',
          is_read: false,
        },
        {
          id: crypto.randomUUID(),
          user_id: guestUserId,
          category: 'system',
          title: 'Hostel Night Crew split ready',
          message: 'Aditya, Honnesha, and Khushi have dishes selected. View exact rupee split in Group Meals.',
          severity: 'info',
          action_url: '/groups',
          action_label: 'View split',
          dedupe_key: 'guest-seed:group-split',
          is_read: false,
        },
        {
          id: crypto.randomUUID(),
          user_id: guestUserId,
          category: 'system',
          title: 'Campus Batch saves ₹15 per meal',
          message: 'Your scheduled plans qualify for ₹0 delivery on hostel-gate batch slots.',
          severity: 'success',
          action_url: '/budget',
          action_label: 'Budget',
          dedupe_key: 'guest-seed:batch-savings',
          is_read: false,
        },
      ]);
    }

    return { seeded: true };
  } catch (err) {
    console.warn('[seedGuestAccount] non-fatal error:', err?.message || err);
    return { seeded: false, error: err?.message || String(err) };
  }
}
