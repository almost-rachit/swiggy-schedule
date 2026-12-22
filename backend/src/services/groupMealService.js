import crypto from 'crypto';
import { scheduleStore } from '../db/scheduleStore.js';
import { swiggyMcpService } from './swiggyMcpService.js';
import { getBudgetSummaryForUser, maybeEmitOverBudgetAlert } from './budgetService.js';
import { ValidationError } from './scheduleService.js';
import { sanitizeText } from '../utils/sanitize.js';

const SHARED_DELIVERY_FEE = 40;
const PLATFORM_FEE_TOTAL = 6;
const SOLO_DELIVERY_FEE = 40;
const VALID_DIETS = ['veg', 'egg', 'non_veg'];
const VALID_SPICE = ['mild', 'medium', 'spicy'];

function generateInviteCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function getAvatarSeed(name) {
  const parts = String(name || 'RM')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return String(parts[0] || 'RM').slice(0, 2).toUpperCase();
}

/**
 * Computes exact-rupee individual bill splits for a group order.
 * Remainder rupees are distributed deterministically so sum(payableTotal) === grandTotal.
 */
export function computeGroupBillSplit(group, members = [], ownerUserId = null) {
  const activeMembers = members.filter((m) => !m.is_skipped);
  const activeCount = activeMembers.length;

  const sharedDeliveryFee = group.campus_batch ? 0 : activeCount > 0 ? SHARED_DELIVERY_FEE : 0;
  const sharedPlatformFee = activeCount > 0 ? PLATFORM_FEE_TOTAL : 0;

  const deliveryBase = activeCount > 0 ? Math.floor(sharedDeliveryFee / activeCount) : 0;
  const deliveryRem = activeCount > 0 ? sharedDeliveryFee - deliveryBase * activeCount : 0;

  const platformBase = activeCount > 0 ? Math.floor(sharedPlatformFee / activeCount) : 0;
  const platformRem = activeCount > 0 ? sharedPlatformFee - platformBase * activeCount : 0;

  let activeIdx = 0;
  let itemSubtotal = 0;
  let grandTotal = 0;
  let currentUserShare = 0;

  const memberSplits = members.map((member) => {
    if (member.is_skipped) {
      return {
        ...member,
        is_owner: Boolean(ownerUserId && member.user_id === ownerUserId),
        itemTotal: 0,
        deliveryShare: 0,
        platformShare: 0,
        payableTotal: 0,
      };
    }
    const itemTotal = Math.round(Number(member.selected_dish_price || 0));
    const deliveryShare = deliveryBase + (activeIdx < deliveryRem ? 1 : 0);
    const platformShare = platformBase + (activeIdx < platformRem ? 1 : 0);
    const payableTotal = itemTotal + deliveryShare + platformShare;
    activeIdx += 1;

    itemSubtotal += itemTotal;
    grandTotal += payableTotal;
    if (ownerUserId && member.user_id === ownerUserId) {
      currentUserShare = payableTotal;
    }

    return {
      ...member,
      is_owner: Boolean(ownerUserId && member.user_id === ownerUserId),
      itemTotal,
      deliveryShare,
      platformShare,
      payableTotal,
    };
  });

  // Fallback: if owner wasn't matched by user_id, treat first active member as current user
  if (currentUserShare === 0 && activeMembers.length > 0 && !memberSplits.some((m) => m.is_owner)) {
    const firstActive = memberSplits.find((m) => !m.is_skipped);
    currentUserShare = firstActive ? firstActive.payableTotal : 0;
  }

  const soloDeliveryTotal = activeCount * SOLO_DELIVERY_FEE;
  const totalDeliverySavings = Math.max(0, soloDeliveryTotal - sharedDeliveryFee);
  const perPersonDeliverySavings =
    activeCount > 0 ? Math.round(totalDeliverySavings / activeCount) : 0;

  return {
    activeCount,
    itemSubtotal,
    groupAov: itemSubtotal,
    sharedDeliveryFee,
    sharedPlatformFee,
    grandTotal,
    totalDeliverySavings,
    perPersonDeliverySavings,
    currentUserShare,
    members: memberSplits,
  };
}

function enrichGroup(group, catalogueItems = [], ownerUserId = null) {
  const restaurantMenu = catalogueItems.filter(
    (item) => item.restaurant_id === group.restaurant_id && (item.availability_status ?? true)
  );
  const split = computeGroupBillSplit(group, group.members || [], ownerUserId);
  return {
    ...group,
    restaurant_menu: restaurantMenu,
    split,
  };
}

export async function listGroupsForUser(userId, { dbClient } = {}) {
  const [groups, catalogue] = await Promise.all([
    scheduleStore.listMealGroups(userId, { dbClient }),
    swiggyMcpService.searchRestaurantsAndMenu({ userId }),
  ]);
  const catalogueItems = catalogue.food_items || [];
  return {
    groups: groups.map((g) => enrichGroup(g, catalogueItems, userId)),
    restaurants: catalogue.restaurants || [],
    catalogue: catalogueItems,
  };
}

export async function createGroupForUser(userId, payload = {}, { dbClient } = {}) {
  const name = sanitizeText(payload.name, 60);
  if (!name) {
    throw new ValidationError('Group name is required.');
  }

  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const restaurants = catalogue.restaurants || [];
  const items = catalogue.food_items || [];

  const restaurant = restaurants.find((r) => r.id === payload.restaurant_id);
  if (!restaurant) {
    throw new ValidationError('Selected restaurant was not found.');
  }

  const restaurantDishes = items.filter(
    (i) => i.restaurant_id === restaurant.id && (i.availability_status ?? true)
  );
  if (restaurantDishes.length === 0) {
    throw new ValidationError('Selected restaurant has no available dishes right now.');
  }

  const mealType = payload.meal_type === 'lunch' ? 'lunch' : 'dinner';
  const daysOfWeek = Array.isArray(payload.days_of_week) && payload.days_of_week.length > 0
    ? payload.days_of_week.map(Number).filter((d) => d >= 0 && d <= 6)
    : [1, 3, 5];
  const scheduledTime = String(payload.scheduled_time || (mealType === 'lunch' ? '13:00' : '20:30')).slice(0, 5);

  const initialNames = Array.isArray(payload.member_names)
    ? payload.member_names.map((n) => sanitizeText(n, 40)).filter(Boolean)
    : [];

  const ownerDish = restaurantDishes[0];
  const membersToCreate = [
    {
      user_id: userId,
      display_name: sanitizeText(payload.owner_name || 'Demo Student', 40) || 'Demo Student',
      avatar_seed: getAvatarSeed(payload.owner_name || 'Demo Student'),
      dietary_preference: 'veg',
      spice_level: 'medium',
      custom_note: '',
      selected_dish_id: ownerDish.id,
      selected_dish_name: ownerDish.name,
      selected_dish_price: Number(ownerDish.price),
      is_confirmed: false,
      is_skipped: false,
    },
  ];

  initialNames.forEach((roommateName, idx) => {
    const dish = restaurantDishes[(idx + 1) % restaurantDishes.length];
    membersToCreate.push({
      user_id: null,
      display_name: roommateName,
      avatar_seed: getAvatarSeed(roommateName),
      dietary_preference: 'veg',
      spice_level: 'medium',
      custom_note: '',
      selected_dish_id: dish.id,
      selected_dish_name: dish.name,
      selected_dish_price: Number(dish.price),
      is_confirmed: false,
      is_skipped: false,
    });
  });

  const created = await scheduleStore.createMealGroup(
    {
      owner_user_id: userId,
      name,
      hostel_address: sanitizeText(payload.hostel_address || 'Hostel Block B, Campus Gate', 80),
      invite_code: generateInviteCode(),
      restaurant_id: restaurant.id,
      restaurant_name: restaurant.name,
      meal_type: mealType,
      days_of_week: daysOfWeek,
      scheduled_time: scheduledTime,
      is_active: true,
      campus_batch: Boolean(payload.campus_batch),
    },
    membersToCreate,
    { dbClient }
  );

  return enrichGroup(created, items, userId);
}

export async function updateGroupForUser(userId, groupId, patch = {}, { dbClient } = {}) {
  const existing = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  if (!existing) {
    throw new ValidationError('Group not found', 404);
  }

  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const items = catalogue.food_items || [];
  const updateFields = {};

  if (patch.name !== undefined) {
    const clean = sanitizeText(patch.name, 60);
    if (!clean) throw new ValidationError('Group name cannot be empty.');
    updateFields.name = clean;
  }
  if (patch.is_active !== undefined) updateFields.is_active = Boolean(patch.is_active);
  if (patch.campus_batch !== undefined) updateFields.campus_batch = Boolean(patch.campus_batch);
  if (patch.meal_type !== undefined) {
    if (!['lunch', 'dinner'].includes(patch.meal_type)) {
      throw new ValidationError("meal_type must be 'lunch' or 'dinner'");
    }
    updateFields.meal_type = patch.meal_type;
  }
  if (patch.scheduled_time !== undefined) {
    updateFields.scheduled_time = String(patch.scheduled_time).slice(0, 5);
  }
  if (Array.isArray(patch.days_of_week) && patch.days_of_week.length > 0) {
    updateFields.days_of_week = patch.days_of_week.map(Number).filter((d) => d >= 0 && d <= 6);
  }

  const updated = await scheduleStore.updateMealGroup(groupId, userId, updateFields, { dbClient });
  return enrichGroup(updated, items, userId);
}

export async function addMemberToGroup(userId, groupId, payload = {}, { dbClient } = {}) {
  const group = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  if (!group) {
    throw new ValidationError('Group not found', 404);
  }
  const displayName = sanitizeText(payload.display_name, 40);
  if (!displayName) {
    throw new ValidationError('Roommate name is required.');
  }

  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const items = catalogue.food_items || [];
  const restMenu = items.filter(
    (i) => i.restaurant_id === group.restaurant_id && (i.availability_status ?? true)
  );
  if (restMenu.length === 0) {
    throw new ValidationError('No available dishes at this restaurant right now.');
  }

  let selectedDish = restMenu[0];
  if (payload.selected_dish_id) {
    const requested = items.find((i) => i.id === payload.selected_dish_id);
    if (!requested || requested.restaurant_id !== group.restaurant_id) {
      throw new ValidationError(
        `Dish must belong to ${group.restaurant_name} (single-restaurant group order).`,
        400
      );
    }
    selectedDish = requested;
  }

  await scheduleStore.addGroupMember(
    groupId,
    {
      user_id: null,
      display_name: displayName,
      avatar_seed: getAvatarSeed(displayName),
      dietary_preference: VALID_DIETS.includes(payload.dietary_preference)
        ? payload.dietary_preference
        : 'veg',
      spice_level: VALID_SPICE.includes(payload.spice_level) ? payload.spice_level : 'medium',
      custom_note: sanitizeText(payload.custom_note || '', 60),
      selected_dish_id: selectedDish.id,
      selected_dish_name: selectedDish.name,
      selected_dish_price: Number(selectedDish.price),
      is_confirmed: false,
      is_skipped: false,
    },
    { dbClient }
  );

  const refreshed = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  return enrichGroup(refreshed, items, userId);
}

export async function updateMemberInGroup(
  userId,
  groupId,
  memberId,
  patch = {},
  { dbClient } = {}
) {
  const group = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  if (!group) {
    throw new ValidationError('Group not found', 404);
  }
  const existingMember = (group.members || []).find((m) => m.id === memberId);
  if (!existingMember) {
    throw new ValidationError('Roommate not found in this group', 404);
  }

  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const items = catalogue.food_items || [];
  const updateFields = {};

  if (patch.selected_dish_id !== undefined) {
    const dish = items.find((i) => i.id === patch.selected_dish_id);
    if (!dish) {
      throw new ValidationError('Selected dish was not found.', 404);
    }
    if (dish.restaurant_id !== group.restaurant_id) {
      throw new ValidationError(
        `Dish must belong to ${group.restaurant_name}. Group orders are from one restaurant.`,
        400
      );
    }
    updateFields.selected_dish_id = dish.id;
    updateFields.selected_dish_name = dish.name;
    updateFields.selected_dish_price = Number(dish.price);
  }
  if (patch.dietary_preference !== undefined) {
    if (!VALID_DIETS.includes(patch.dietary_preference)) {
      throw new ValidationError("dietary_preference must be 'veg', 'egg', or 'non_veg'");
    }
    updateFields.dietary_preference = patch.dietary_preference;
  }
  if (patch.spice_level !== undefined) {
    if (!VALID_SPICE.includes(patch.spice_level)) {
      throw new ValidationError("spice_level must be 'mild', 'medium', or 'spicy'");
    }
    updateFields.spice_level = patch.spice_level;
  }
  if (patch.custom_note !== undefined) {
    updateFields.custom_note = sanitizeText(patch.custom_note, 60);
  }
  if (patch.is_skipped !== undefined) {
    updateFields.is_skipped = Boolean(patch.is_skipped);
  }

  await scheduleStore.updateGroupMember(groupId, memberId, updateFields, { dbClient });
  const refreshed = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  return enrichGroup(refreshed, items, userId);
}

export async function removeMemberFromGroup(userId, groupId, memberId, { dbClient } = {}) {
  const group = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  if (!group) {
    throw new ValidationError('Group not found', 404);
  }
  const member = (group.members || []).find((m) => m.id === memberId);
  if (!member) {
    throw new ValidationError('Roommate not found in this group', 404);
  }
  if (member.user_id && member.user_id === userId) {
    throw new ValidationError('Cannot remove the group owner.', 400);
  }
  await scheduleStore.deleteGroupMember(groupId, memberId, { dbClient });
  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const refreshed = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  return enrichGroup(refreshed, catalogue.food_items || [], userId);
}

export async function confirmGroupOrder(userId, groupId, { now = new Date(), dbClient } = {}) {
  const group = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  if (!group) {
    throw new ValidationError('Group not found', 404);
  }

  const catalogue = await swiggyMcpService.searchRestaurantsAndMenu({ userId });
  const items = catalogue.food_items || [];
  const enriched = enrichGroup(group, items, userId);
  const activeMembers = enriched.split.members.filter((m) => !m.is_skipped);

  if (activeMembers.length === 0) {
    throw new ValidationError('All roommates are skipped. At least 1 meal is required.');
  }

  // Verify every active member's dish via Swiggy MCP
  const verifiedItems = [];
  for (const m of activeMembers) {
    const check = await swiggyMcpService.verifyItemAvailabilityAndPrice({
      userId,
      itemId: m.selected_dish_id,
      restaurantId: group.restaurant_id,
      campusBatch: Boolean(group.campus_batch),
    });
    if (!check.found || !check.available) {
      throw new ValidationError(
        `${m.selected_dish_name || 'A dish'} for ${m.display_name} is currently unavailable.`,
        409
      );
    }
    verifiedItems.push(check.item);
  }

  // Single combined Swiggy MCP cart handoff
  const cartRes = await swiggyMcpService.createSwiggyCart({
    userId,
    item: verifiedItems[0],
    pricing: {
      item_price: enriched.split.itemSubtotal,
      delivery_fee: enriched.split.sharedDeliveryFee,
      platform_fee: enriched.split.sharedPlatformFee,
      fees_total: enriched.split.sharedDeliveryFee + enriched.split.sharedPlatformFee,
      total_payable: enriched.split.grandTotal,
    },
    addressLabel: group.hostel_address,
    batchSlot: group.scheduled_time,
    studentRewardsApplied: Boolean(group.campus_batch),
    paymentMethod: 'upi',
  });

  // Record ONLY current user's personal split into order_history & budgetService
  const personalShare = enriched.split.currentUserShare;
  await scheduleStore.upsertOrderHistory({
    user_id: userId,
    scheduled_order_id: null,
    food_item_id: verifiedItems[0].id,
    food_name_snapshot: `${group.name} (${activeMembers.length} meals)`,
    restaurant_name_snapshot: group.restaurant_name,
    total_amount: personalShare,
    order_status: 'confirmed',
    campus_batch: Boolean(group.campus_batch),
    student_rewards_savings: enriched.split.perPersonDeliverySavings,
    mcp_cart_id: cartRes?.cart?.cart_id || null,
    ordered_at: now.toISOString(),
  });

  // Mark active members confirmed
  for (const m of activeMembers) {
    await scheduleStore.updateGroupMember(groupId, m.id, { is_confirmed: true }, { dbClient });
  }

  const budgetSummary = await getBudgetSummaryForUser(userId, { now, dbClient });
  await maybeEmitOverBudgetAlert(userId, budgetSummary, { now });

  const refreshed = await scheduleStore.getMealGroupById(groupId, userId, { dbClient });
  return {
    group: enrichGroup(refreshed, items, userId),
    receipt: {
      cart_id: cartRes?.cart?.cart_id || null,
      restaurant_name: group.restaurant_name,
      active_count: activeMembers.length,
      grand_total: enriched.split.grandTotal,
      your_share: personalShare,
      delivery_saved: enriched.split.totalDeliverySavings,
      confirmed_at: now.toISOString(),
    },
    budget_summary: budgetSummary,
  };
}
