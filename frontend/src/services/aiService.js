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
