import { apiRequest } from './apiClient.js';

export async function fetchCatalogueApi() {
  return apiRequest('/catalogue');
}

export async function fetchHolidaysApi() {
  return apiRequest('/schedules/holidays');
}

export async function fetchSchedulesApi() {
  return apiRequest('/schedules');
}

export async function createScheduleApi(payload) {
  return apiRequest('/schedules', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateScheduleApi(id, payload) {
  return apiRequest(`/schedules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function toggleScheduleApi(id) {
  return apiRequest(`/schedules/${id}/toggle`, {
    method: 'PATCH',
  });
}

export async function toggleAllSchedulesApi(active) {
  return apiRequest('/schedules/toggle-all', {
    method: 'POST',
    body: JSON.stringify({ active: Boolean(active) }),
  });
}

export async function deleteScheduleApi(id) {
  return apiRequest(`/schedules/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchScheduleOccurrencesApi(id) {
  return apiRequest(`/schedules/${id}/occurrences`);
}

export async function skipScheduleDateApi(scheduleId, date) {
  return apiRequest(`/schedules/${scheduleId}/skip-date`, {
    method: 'POST',
    body: JSON.stringify({ date }),
  });
}

export async function unskipScheduleDateApi(scheduleId, date) {
  return apiRequest(`/schedules/${scheduleId}/unskip-date`, {
    method: 'POST',
    body: JSON.stringify({ date }),
  });
}

export async function toggleScheduleAutoConfirmApi(scheduleId, autoConfirm) {
  return apiRequest(`/schedules/${scheduleId}/auto-confirm`, {
    method: 'PATCH',
    body: JSON.stringify({ auto_confirm: Boolean(autoConfirm) }),
  });
}
