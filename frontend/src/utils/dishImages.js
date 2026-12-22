/**
 * Centralized Dish Photo Registry
 * Maps every catalogue dish ID, normalized dish name, and cuisine fallback
 * to local optimized studio food photographs under /dishes/.
 */

export const DISH_PHOTO_BY_ID = {
  '20000000-0000-4000-8000-000000000001': '/dishes/paneer-rice-bowl.jpg',
  '20000000-0000-4000-8000-000000000002': '/dishes/rajma-chawal-bowl.jpg',
  '20000000-0000-4000-8000-000000000003': '/dishes/masala-dosa-idli-combo.jpg',
  '20000000-0000-4000-8000-000000000004': '/dishes/mini-veg-thali.jpg',
  '20000000-0000-4000-8000-000000000005': '/dishes/homestyle-egg-curry-meal.jpg',
  '20000000-0000-4000-8000-000000000006': '/dishes/veg-hakka-noodles.jpg',
  '20000000-0000-4000-8000-000000000007': '/dishes/pepper-chicken-rice-bowl.jpg',
  '20000000-0000-4000-8000-000000000008': '/dishes/chettinad-veg-biryani.jpg',
  '20000000-0000-4000-8000-000000000009': '/dishes/paneer-rice-bowl.jpg',
  '20000000-0000-4000-8000-000000000010': '/dishes/rajma-chawal-bowl.jpg',
  '20000000-0000-4000-8000-000000000011': '/dishes/mini-veg-thali.jpg',
  '20000000-0000-4000-8000-000000000012': '/dishes/veg-hakka-noodles.jpg',
  '20000000-0000-4000-8000-000000000013': '/dishes/masala-dosa-idli-combo.jpg',
};

const DISH_PHOTO_BY_KEYWORD = [
  ['paneer', '/dishes/paneer-rice-bowl.jpg'],
  ['rajma', '/dishes/rajma-chawal-bowl.jpg'],
  ['chole', '/dishes/rajma-chawal-bowl.jpg'],
  ['dal rice', '/dishes/mini-veg-thali.jpg'],
  ['dal', '/dishes/mini-veg-thali.jpg'],
  ['maggi', '/dishes/veg-hakka-noodles.jpg'],
  ['sandwich', '/dishes/masala-dosa-idli-combo.jpg'],
  ['dosa', '/dishes/masala-dosa-idli-combo.jpg'],
  ['idli', '/dishes/masala-dosa-idli-combo.jpg'],
  ['thali', '/dishes/mini-veg-thali.jpg'],
  ['egg', '/dishes/homestyle-egg-curry-meal.jpg'],
  ['hakka', '/dishes/veg-hakka-noodles.jpg'],
  ['noodle', '/dishes/veg-hakka-noodles.jpg'],
  ['chicken', '/dishes/pepper-chicken-rice-bowl.jpg'],
  ['biryani', '/dishes/chettinad-veg-biryani.jpg'],
];

const CUISINE_FALLBACKS = {
  'north indian': '/dishes/paneer-rice-bowl.jpg',
  'south indian': '/dishes/masala-dosa-idli-combo.jpg',
  chinese: '/dishes/veg-hakka-noodles.jpg',
  biryani: '/dishes/chettinad-veg-biryani.jpg',
  'healthy bowls': '/dishes/rajma-chawal-bowl.jpg',
};

const DEFAULT_DISH_PHOTO = '/dishes/mini-veg-thali.jpg';

/**
 * Resolves the best studio food photo URL for a dish object, occurrence, or name.
 */
export function getDishImageUrl(input) {
  if (!input) return DEFAULT_DISH_PHOTO;

  if (typeof input === 'string') {
    if (DISH_PHOTO_BY_ID[input]) return DISH_PHOTO_BY_ID[input];
    const lower = input.toLowerCase();
    for (const [keyword, url] of DISH_PHOTO_BY_KEYWORD) {
      if (lower.includes(keyword)) return url;
    }
    return DEFAULT_DISH_PHOTO;
  }

  const directId = input.id || input.food_item_id || input.fixedFoodId || '';
  if (directId && DISH_PHOTO_BY_ID[directId]) return DISH_PHOTO_BY_ID[directId];

  const name = String(
    input.name || input.food_name_snapshot || input.dishName || ''
  ).toLowerCase();
  if (name) {
    for (const [keyword, url] of DISH_PHOTO_BY_KEYWORD) {
      if (name.includes(keyword)) return url;
    }
  }

  const cuisine = String(input.cuisine || '').toLowerCase().trim();
  if (cuisine && CUISINE_FALLBACKS[cuisine]) return CUISINE_FALLBACKS[cuisine];

  return DEFAULT_DISH_PHOTO;
}

/**
 * Normalizes dietary type for classic Indian Veg / Egg / Non-Veg food mark.
 */
export function resolveFoodMarkType(item) {
  if (!item) return 'veg';
  if (typeof item === 'string') {
    const val = item.toLowerCase();
    if (val === 'non_veg' || val === 'non-veg' || val === 'nonveg') return 'non_veg';
    if (val === 'egg' || val === 'eggetarian') return 'egg';
    return 'veg';
  }
  const diet = String(item.dietary_type || item.dietaryType || '').toLowerCase();
  const hasEgg = Boolean(item.contains_egg || item.containsEgg);
  if (hasEgg && diet !== 'veg') return 'egg';
  if (diet === 'non_veg' || diet === 'non-veg' || diet === 'nonveg') return 'non_veg';
  if (diet === 'egg' || diet === 'eggetarian') return 'egg';
  const name = String(item.name || item.food_name_snapshot || '').toLowerCase();
  if (name.includes('chicken') || name.includes('mutton') || name.includes('fish')) {
    return 'non_veg';
  }
  if (name.includes('egg')) return 'egg';
  return 'veg';
}
