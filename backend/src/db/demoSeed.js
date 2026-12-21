import crypto from 'crypto';

export const DEMO_USER_ID = '11111111-1111-4111-8111-111111111111';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export const DEMO_RESTAURANTS = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Hostel Bowl Co.',
    availability_status: true,
    rating: 4.4,
    delivery_fee: 15,
    eta_minutes: 25,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Dakshin Express',
    availability_status: true,
    rating: 4.5,
    delivery_fee: 10,
    eta_minutes: 20,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Campus Thali House',
    availability_status: true,
    rating: 4.3,
    delivery_fee: 15,
    eta_minutes: 30,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'Wok & Roll Hostel Kitchen',
    availability_status: true,
    rating: 4.1,
    delivery_fee: 15,
    eta_minutes: 25,
  },
];

export const DEMO_FOOD_ITEMS = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    restaurant_id: '10000000-0000-4000-8000-000000000001',
    name: 'Paneer Rice Bowl',
    description: 'Steamed basmati rice topped with spiced paneer makhani gravy.',
    price: 115,
    dietary_type: 'veg',
    is_vegan: false,
    contains_egg: false,
    spice_level: 'medium',
    cuisine: 'North Indian',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    restaurant_id: '10000000-0000-4000-8000-000000000001',
    name: 'Rajma Chawal Bowl',
    description: 'Homestyle Punjabi rajma simmered with jeera rice.',
    price: 95,
    dietary_type: 'veg',
    is_vegan: true,
    contains_egg: false,
    spice_level: 'mild',
    cuisine: 'North Indian',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    restaurant_id: '10000000-0000-4000-8000-000000000002',
    name: 'Masala Dosa & Idli Combo',
    description: 'Crispy masala dosa with steamed idli, sambar, and coconut chutney.',
    price: 105,
    dietary_type: 'veg',
    is_vegan: true,
    contains_egg: false,
    spice_level: 'medium',
    cuisine: 'South Indian',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    restaurant_id: '10000000-0000-4000-8000-000000000003',
    name: 'Mini Veg Thali',
    description: '2 rotis, dal tadka, seasonal sabzi, rice, and sweet.',
    price: 120,
    dietary_type: 'veg',
    is_vegan: false,
    contains_egg: false,
    spice_level: 'mild',
    cuisine: 'North Indian',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    restaurant_id: '10000000-0000-4000-8000-000000000003',
    name: 'Homestyle Egg Curry Meal',
    description: 'Two-egg masala curry served with steamed rice and 2 chapatis.',
    price: 125,
    dietary_type: 'non_veg',
    is_vegan: false,
    contains_egg: true,
    spice_level: 'spicy',
    cuisine: 'North Indian',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000006',
    restaurant_id: '10000000-0000-4000-8000-000000000004',
    name: 'Veg Hakka Noodles',
    description: 'Wok-tossed noodles with crunchy vegetables and soy-garlic sauce.',
    price: 115,
    dietary_type: 'veg',
    is_vegan: true,
    contains_egg: false,
    spice_level: 'spicy',
    cuisine: 'Chinese',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000007',
    restaurant_id: '10000000-0000-4000-8000-000000000004',
    name: 'Pepper Chicken Rice Bowl',
    description: 'Roasted black-pepper chicken tossed with scallions over steamed rice.',
    price: 140,
    dietary_type: 'non_veg',
    is_vegan: false,
    contains_egg: false,
    spice_level: 'spicy',
    cuisine: 'Chinese',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
  {
    id: '20000000-0000-4000-8000-000000000008',
    restaurant_id: '10000000-0000-4000-8000-000000000002',
    name: 'Chettinad Veg Biryani',
    description: 'Fragrant South Indian spiced rice cooked with garden vegetables and herbs.',
    price: 130,
    dietary_type: 'veg',
    is_vegan: true,
    contains_egg: false,
    spice_level: 'spicy',
    cuisine: 'Biryani',
    meal_tags: ['lunch', 'dinner'],
    availability_status: true,
  },
];

export function createInitialDemoState() {
  const now = new Date().toISOString();
  return {
    profiles: [
      {
        id: DEMO_USER_ID,
        name: 'Demo Student',
        email: 'demo@swiggy-scheduled.local',
        password_hash: hashPassword('demo1234'),
        created_at: now,
      },
    ],
    food_preferences: [
      {
        id: '50000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        dietary_type: 'veg',
        spice_level: 'medium',
        preferred_cuisines: ['North Indian', 'South Indian'],
        disliked_items: ['Bitter Gourd'],
        liked_food_ids: [],
        disliked_food_ids: [],
        daily_budget: 150,
        meal_type: 'lunch',
        variety_preference: 'balanced',
        updated_at: now,
      },
    ],
    restaurants: DEMO_RESTAURANTS.map((r) => ({ ...r })),
    food_items: DEMO_FOOD_ITEMS.map((f) => ({ ...f })),
    schedules: [
      {
        id: '30000000-0000-4000-8000-000000000001',
        user_id: DEMO_USER_ID,
        title: 'Hostel Paneer Rice Lunch',
        meal_type: 'lunch',
        preferred_time: '13:00:00',
        selection_mode: 'fixed',
        fixed_food_item_id: '20000000-0000-4000-8000-000000000001',
        payment_method: 'upi',
        active: true,
        timezone: 'Asia/Kolkata',
        created_at: now,
      },
      {
        id: '30000000-0000-4000-8000-000000000002',
        user_id: DEMO_USER_ID,
        title: 'Budget Veg AI Lunch',
        meal_type: 'lunch',
        preferred_time: '13:00:00',
        selection_mode: 'ai',
        fixed_food_item_id: null,
        payment_method: 'upi',
        active: true,
        timezone: 'Asia/Kolkata',
        created_at: now,
      },
    ],
    schedule_days: [
      { id: '40000000-0000-4000-8000-000000000001', schedule_id: '30000000-0000-4000-8000-000000000001', weekday: 2 },
      { id: '40000000-0000-4000-8000-000000000002', schedule_id: '30000000-0000-4000-8000-000000000001', weekday: 4 },
      { id: '40000000-0000-4000-8000-000000000003', schedule_id: '30000000-0000-4000-8000-000000000002', weekday: 1 },
      { id: '40000000-0000-4000-8000-000000000004', schedule_id: '30000000-0000-4000-8000-000000000002', weekday: 3 },
    ],
    scheduled_orders: [],
    notifications: [],
    order_history: [],
    push_subscriptions: [],
    automation_jobs: [],
  };
}
