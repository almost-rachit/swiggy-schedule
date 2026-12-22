import { apiRequest } from './apiClient.js';

export async function fetchAvailabilityApi() {
  return apiRequest('/availability');
}

export async function createAvailabilityApi(payload) {
  return apiRequest('/availability', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function pauseDateRangeApi(payload) {
  return apiRequest('/availability/pause-period', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteAvailabilityApi(periodId) {
  return apiRequest(`/availability/${periodId}`, {
    method: 'DELETE',
  });
}

export async function applySkipSuggestionApi(payload) {
  return apiRequest('/availability/suggestions/apply', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function dismissSkipSuggestionApi(suggestionId) {
  return apiRequest('/availability/suggestions/dismiss', {
    method: 'POST',
    body: JSON.stringify({ suggestionId }),
  });
}
