import { apiRequest } from './apiClient.js';

export async function fetchHealthStatus() {
  return apiRequest('/health');
}
