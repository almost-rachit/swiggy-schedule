import { supabase } from '../lib/supabaseClient.js';

function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export function buildApiUrl(path = '') {
  const cleaned = String(path || '').trim();
  const normalizedPath = cleaned.startsWith('/api/')
    ? cleaned.slice(4)
    : cleaned === '/api'
    ? ''
    : cleaned.startsWith('/')
    ? cleaned
    : `/${cleaned}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
const DEMO_TOKEN_KEY = 'swiggy_sm_token';
const SW_AUTH_DB = 'swiggy-sw-auth';
const SW_AUTH_STORE = 'session';

function syncTokenToSwDb(token) {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(SW_AUTH_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SW_AUTH_STORE)) {
        db.createObjectStore(SW_AUTH_STORE);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(SW_AUTH_STORE, 'readwrite');
      const store = tx.objectStore(SW_AUTH_STORE);
      if (token) {
        store.put({ token, apiBaseUrl: API_BASE_URL }, 'current');
      } else {
        store.delete('current');
      }
    };
  } catch {
    // Non-fatal if IndexedDB is unavailable
  }
}

export function getDemoToken() {
  return localStorage.getItem(DEMO_TOKEN_KEY) || '';
}

export function setDemoToken(token) {
  if (token) {
    localStorage.setItem(DEMO_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(DEMO_TOKEN_KEY);
  }
  syncTokenToSwDb(token || '');
}

export async function getAccessToken() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      syncTokenToSwDb(data.session.access_token);
      return data.session.access_token;
    }
  }
  const demoToken = getDemoToken();
  if (demoToken) {
    syncTokenToSwDb(demoToken);
  }
  return demoToken;
}

const DEFAULT_TIMEOUT_MS = 15000;

export async function apiRequest(path, options = {}) {
  const token = options.token ?? (await getAccessToken());
  const timeoutMs =
    Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0
      ? Number(options.timeoutMs)
      : DEFAULT_TIMEOUT_MS;

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  let timedOut = false;
  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const callerSignal = options.signal || null;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const { timeoutMs: _t, skipAuthEvent, signal: _s, ...fetchOptions } = options;

  let response;
  try {
    response = await fetch(buildApiUrl(path), {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (timedOut) {
        const timeoutErr = new Error(
          'Request timed out. Please check your connection and try again.'
        );
        timeoutErr.code = 'TIMEOUT';
        throw timeoutErr;
      }
      const abortErr = new Error('Request was cancelled.');
      abortErr.code = 'ABORTED';
      throw abortErr;
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !skipAuthEvent) {
      window.dispatchEvent(new CustomEvent('swiggy:unauthorized'));
    }
    const requestId = response.headers.get('X-Request-Id') || data?.requestId || null;
    const errMsg =
      (typeof data?.error === 'object' && data?.error?.message) ||
      data?.message ||
      `API request failed (${response.status})`;
    const apiErr = new Error(errMsg);
    apiErr.status = response.status;
    apiErr.code = data?.code || data?.error?.code || 'API_ERROR';
    if (requestId) {
      apiErr.requestId = requestId;
    }
    throw apiErr;
  }
  return data;
}
