-- Seed 001: Sample Mock Restaurants and Food Items for Swiggy Scheduled Meals
-- Run after 001_initial_schema.sql

insert into public.restaurants (id, name, availability_status, rating)
values
  ('10000000-0000-4000-8000-000000000001', 'Hostel Bowl Co.', true, 4.4),
  ('10000000-0000-4000-8000-000000000002', 'Dakshin Express', true, 4.5),
  ('10000000-0000-4000-8000-000000000003', 'Campus Thali House', true, 4.3),
  ('10000000-0000-4000-8000-000000000004', 'Wok & Roll Hostel Kitchen', true, 4.1)
on conflict (id) do nothing;

insert into public.food_items (id, restaurant_id, name, description, price, dietary_type, availability_status)
values
  (
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'Paneer Rice Bowl',
    'Steamed basmati rice topped with spiced paneer makhani gravy.',
    115.00,
    'veg',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'Rajma Chawal Bowl',
    'Homestyle Punjabi rajma simmered with jeera rice.',
    95.00,
    'veg',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000002',
    'Masala Dosa & Idli Combo',
    'Crispy masala dosa with steamed idli, sambar, and coconut chutney.',
    105.00,
    'veg',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000003',
    'Mini Veg Thali',
    '2 rotis, dal tadka, seasonal sabzi, rice, and sweet.',
    120.00,
    'veg',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000003',
    'Homestyle Egg Curry Meal',
    'Two-egg masala curry served with steamed rice and 2 chapatis.',
    125.00,
    'non_veg',
    true
  ),
  (
    '20000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000004',
    'Veg Hakka Noodles',
    'Wok-tossed noodles with crunchy vegetables and soy-garlic sauce.',
    115.00,
    'veg',
    true
  )
on conflict (id) do nothing;
