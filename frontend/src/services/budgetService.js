import { apiRequest } from './apiClient.js';

export async function fetchBudgetApi() {
  return apiRequest('/budget');
}

export async function saveBudgetApi(payload) {
  return apiRequest('/budget', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
