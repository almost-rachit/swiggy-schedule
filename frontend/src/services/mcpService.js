import { apiRequest } from './apiClient.js';

export async function fetchMcpStatusApi() {
  return apiRequest('/mcp/status');
}

export async function fetchMcpTracesApi(limit = 10) {
  return apiRequest(`/mcp/traces?limit=${limit}`);
}

export async function fetchMcpAddressesApi() {
  return apiRequest('/mcp/addresses');
}

export async function callMcpToolApi(tool, args = {}) {
  return apiRequest('/mcp/call', {
    method: 'POST',
    body: { tool, arguments: args },
  });
}
