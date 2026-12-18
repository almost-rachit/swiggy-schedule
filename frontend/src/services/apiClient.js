import { supabase } from '../lib/supabaseClient.js';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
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

export async function apiRequest(path, options = {}) {
  const token = options.token ?? (await getAccessToken());
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !options.skipAuthEvent) {
      window.dispatchEvent(new CustomEvent('swiggy:unauthorized'));
    }
    const errMsg =
      (typeof data?.error === 'object' && data?.error?.message) ||
      data?.message ||
      `API request failed (${response.status})`;
    throw new Error(errMsg);
  }
  return data;
}
