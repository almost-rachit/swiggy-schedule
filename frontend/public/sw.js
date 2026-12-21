const SW_AUTH_DB = 'swiggy-sw-auth';
const SW_AUTH_STORE = 'session';
const STATIC_CACHE_NAME = 'swiggy-autopilot-assets-v2';
const PRECACHE_URLS = [
  '/favicon.svg',
  '/dishes/paneer-rice-bowl.jpg',
  '/dishes/rajma-chawal-bowl.jpg',
  '/dishes/masala-dosa-idli-combo.jpg',
  '/dishes/mini-veg-thali.jpg',
  '/dishes/homestyle-egg-curry-meal.jpg',
  '/dishes/veg-hakka-noodles.jpg',
  '/dishes/pepper-chicken-rice-bowl.jpg',
  '/dishes/chettinad-veg-biryani.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
      )
      .then(() => {
        // Activate immediately only on very first install; subsequent updates wait for user refresh
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('swiggy-autopilot-assets-') && k !== STATIC_CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Stale-while-revalidate caching strictly for static same-origin dish photos & favicon
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (!url.pathname.startsWith('/dishes/') && url.pathname !== '/favicon.svg') return;

  event.respondWith(
    caches.open(STATIC_CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

function readAuthFromIndexedDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(SW_AUTH_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SW_AUTH_STORE)) {
          db.createObjectStore(SW_AUTH_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(SW_AUTH_STORE, 'readonly');
          const getReq = tx.objectStore(SW_AUTH_STORE).get('current');
          getReq.onsuccess = () => resolve(getReq.result || null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function openOrFocusUrl(targetUrl) {
  const clientsList = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  for (const client of clientsList) {
    if ('focus' in client) {
      if ('navigate' in client) {
        await client.navigate(targetUrl);
      }
      return client.focus();
    }
  }
  if (self.clients.openWindow) {
    return self.clients.openWindow(targetUrl);
  }
  return null;
}

async function notifyOpenClients(message) {
  const clientsList = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  for (const client of clientsList) {
    client.postMessage(message);
  }
}

async function handleMealAction(action, data) {
  const occurrenceId = data.occurrence_id;
  const fallbackUrl = occurrenceId
    ? `/confirmations?occurrenceId=${encodeURIComponent(occurrenceId)}&action=${encodeURIComponent(action)}`
    : '/confirmations';

  if (!occurrenceId) {
    return openOrFocusUrl(data.url || '/confirmations');
  }

  const auth = await readAuthFromIndexedDb();
  if (!auth?.token) {
    return openOrFocusUrl(fallbackUrl);
  }

  const apiBase = auth.apiBaseUrl || '/api';
  const endpoint = `${apiBase}/confirmations/${encodeURIComponent(occurrenceId)}/${action}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({}),
    });

    const json = await response.json().catch(() => ({}));

    if (response.status === 401) {
      return openOrFocusUrl(fallbackUrl);
    }

    if (response.ok) {
      const isConfirm = action === 'confirm';
      await notifyOpenClients({
        type: 'SW_OCCURRENCE_UPDATED',
        occurrenceId,
        action,
        status: json.status || (isConfirm ? 'confirmed' : 'skipped'),
      });
      return self.registration.showNotification(
        isConfirm ? 'Order Confirmed' : 'Meal Skipped',
        {
          body:
            json.message ||
            (isConfirm
              ? `${data.food_name || 'Your meal'} is locked in.`
              : `${data.food_name || 'Your meal'} skipped. No order placed.`),
          tag: `action-result:${occurrenceId}`,
          data: { url: isConfirm ? '/history' : '/confirmations' },
        }
      );
    }

    if (response.status === 409) {
      return self.registration.showNotification('Already Processed', {
        body: json.message || json.error || 'This meal was already confirmed or skipped.',
        tag: `action-duplicate:${occurrenceId}`,
        data: { url: '/confirmations' },
      });
    }

    return self.registration.showNotification('Action Unavailable', {
      body: json.message || json.error || 'Could not complete action. Tap to review in app.',
      tag: `action-error:${occurrenceId}`,
      data: { url: fallbackUrl },
    });
  } catch {
    return self.registration.showNotification('Network Error — Tap to Review', {
      body: 'Could not reach Swiggy Schedule right now. Tap to open confirmations.',
      tag: `action-neterr:${occurrenceId}`,
      data: { url: fallbackUrl },
    });
  }
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Swiggy Schedule',
    body: 'Your meal is waiting for confirmation!',
    url: '/confirmations',
    tag: 'swiggy-scheduled-meal',
    actions: [],
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const actions = Array.isArray(payload.actions) ? payload.actions : [];

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      renotify: true,
      requireInteraction: actions.length > 0,
      actions,
      data: {
        url: payload.url || '/confirmations',
        event: payload.event || 'general',
        occurrence_id: payload.occurrence_id || null,
        food_name: payload.food_name || null,
        restaurant_name: payload.restaurant_name || null,
        scheduled_date: payload.scheduled_date || null,
        preferred_time: payload.preferred_time || null,
        total_payable: payload.total_payable ?? null,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification?.data || {};
  const action = event.action;

  if (action === 'confirm' || action === 'skip') {
    event.waitUntil(handleMealAction(action, data));
    return;
  }

  const targetUrl = data.url || '/confirmations';
  event.waitUntil(openOrFocusUrl(targetUrl));
});
