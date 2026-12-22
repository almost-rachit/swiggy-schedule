export const PLATFORM_FEE = 5;

export const WEEKDAYS = [
  { id: 0, short: 'Sun', label: 'Sunday' },
  { id: 1, short: 'Mon', label: 'Monday' },
  { id: 2, short: 'Tue', label: 'Tuesday' },
  { id: 3, short: 'Wed', label: 'Wednesday' },
  { id: 4, short: 'Thu', label: 'Thursday' },
  { id: 5, short: 'Fri', label: 'Friday' },
  { id: 6, short: 'Sat', label: 'Saturday' },
];

export const DIETARY_OPTIONS = [
  { id: 'veg', label: 'Pure Veg' },
  { id: 'eggetarian', label: 'Eggetarian' },
  { id: 'non_veg', label: 'Non-Veg' },
  { id: 'any', label: 'All' },
];

export const SPICE_LEVEL_OPTIONS = [
  { id: 'mild', label: 'Mild', desc: 'Gentle & light heat' },
  { id: 'medium', label: 'Medium', desc: 'Balanced everyday spice' },
  { id: 'spicy', label: 'Spicy', desc: 'Bold & fiery kick' },
];

export const NUTRITION_OPTIONS = [
  { id: 'balanced', label: 'Balanced', desc: 'Everyday fuel' },
  { id: 'high_protein', label: 'High Protein', desc: '20g+ protein picks' },
  { id: 'light', label: 'Light & Low-Cal', desc: 'Easy post-class meals' },
  { id: 'comfort', label: 'Comfort', desc: 'Warm, hearty bowls' },
];

export const CUISINE_OPTIONS = [
  'North Indian',
  'South Indian',
  'Chinese',
  'Biryani',
  'Healthy Bowls',
];

export const DEFAULT_AI_PREFERENCES = {
  dailyBudget: 150,
  dietaryType: 'veg',
  spiceLevel: 'medium',
  nutritionFocus: 'balanced',
  preferredCuisines: ['North Indian', 'South Indian'],
  dislikedItems: [],
  likedFoodIds: [],
  dislikedFoodIds: [],
  mealType: 'lunch',
  varietyPreference: 'balanced',
};

export const DEMO_DELIVERY_LOCATIONS = [
  'Hostel Block B, Campus Gate',
  'Hostel Block A, North Wing',
  'Central Library Quad, Main Campus',
  'Academic Block 3, Reception',
];
