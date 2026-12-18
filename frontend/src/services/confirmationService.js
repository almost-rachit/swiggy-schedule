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

export async function approveAlternativeApi(id) {
  return apiRequest(`/confirmations/${id}/approve-alternative`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function fetchOrderHistoryApi() {
  return apiRequest('/orders/history');
}
