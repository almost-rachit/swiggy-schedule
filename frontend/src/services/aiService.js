import { apiRequest } from './apiClient.js';

export async function fetchPreferencesApi() {
  return apiRequest('/preferences');
}

export async function savePreferencesApi(payload) {
  return apiRequest('/preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function requestAiRecommendationApi(payload) {
  return apiRequest('/ai/recommend', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitAiFeedbackApi(payload) {
  return apiRequest('/ai/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPersonalizedRecommendationsApi(params = {}) {
  const qs = new URLSearchParams();
  if (params.mealType) qs.set('mealType', params.mealType);
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.dietaryType) qs.set('dietaryType', params.dietaryType);
  if (params.spiceLevel) qs.set('spiceLevel', params.spiceLevel);
  if (params.nutritionFocus) qs.set('nutritionFocus', params.nutritionFocus);
  if (params.maxBudget !== undefined && params.maxBudget !== '') {
    qs.set('maxBudget', String(params.maxBudget));
  }
  if (Array.isArray(params.preferredCuisines)) {
    qs.set('preferredCuisines', params.preferredCuisines.join(','));
  }
  if (params.useLearning === false) {
    qs.set('useLearning', 'false');
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/recommendations/personalized${suffix}`);
}

export async function fetchDishAlternativesApi({ dishId, mealType, limit = 3 } = {}) {
  const qs = new URLSearchParams();
  qs.set('dishId', dishId);
  if (mealType) qs.set('mealType', mealType);
  if (limit) qs.set('limit', String(limit));
  return apiRequest(`/recommendations/alternatives?${qs.toString()}`);
}
