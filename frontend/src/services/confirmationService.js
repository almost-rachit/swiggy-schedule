import { apiRequest } from './apiClient.js';

export async function fetchConfirmationsApi() {
  return apiRequest('/confirmations');
}

export async function confirmOccurrenceApi(id) {
  return apiRequest(`/confirmations/${id}/confirm`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function skipOccurrenceApi(id) {
  return apiRequest(`/confirmations/${id}/skip`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function unskipOccurrenceApi(id) {
  return apiRequest(`/confirmations/${id}/unskip`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function cancelOccurrenceApi(id) {
  return apiRequest(`/confirmations/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function approveAlternativeApi(id) {
  return apiRequest(`/confirmations/${id}/approve-alternative`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function regenerateOccurrenceApi(id, preferredFoodItemId = null) {
  return apiRequest(`/confirmations/${id}/regenerate`, {
    method: 'POST',
    body: JSON.stringify(
      preferredFoodItemId ? { preferred_food_item_id: preferredFoodItemId } : {}
    ),
  });
}

export async function fetchOrderHistoryApi() {
  return apiRequest('/orders/history');
}

export async function confirmAllOccurrencesApi(occurrenceIds = null) {
  return apiRequest('/confirmations/confirm-all', {
    method: 'POST',
    body: JSON.stringify(
      Array.isArray(occurrenceIds) && occurrenceIds.length > 0
        ? { occurrenceIds }
        : {}
    ),
  });
}

export async function rescheduleOccurrenceApi(occurrenceId, { date, time, meal_type } = {}) {
  return apiRequest(`/occurrences/${occurrenceId}/reschedule`, {
    method: 'PATCH',
    body: JSON.stringify({ date, time, meal_type }),
  });
}
