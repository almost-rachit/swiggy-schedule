import { apiRequest } from './apiClient.js';

export async function fetchGroupsApi() {
  return apiRequest('/groups');
}

export async function createGroupApi(payload) {
  return apiRequest('/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGroupApi(groupId, patch) {
  return apiRequest(`/groups/${groupId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function addGroupMemberApi(groupId, payload) {
  return apiRequest(`/groups/${groupId}/members`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGroupMemberApi(groupId, memberId, patch) {
  return apiRequest(`/groups/${groupId}/members/${memberId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function removeGroupMemberApi(groupId, memberId) {
  return apiRequest(`/groups/${groupId}/members/${memberId}`, {
    method: 'DELETE',
  });
}

export async function confirmGroupOrderApi(groupId) {
  return apiRequest(`/groups/${groupId}/confirm`, {
    method: 'POST',
  });
}
