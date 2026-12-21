import { apiRequest } from './apiClient.js';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchAutomationStatus() {
  return apiRequest('/automation/status');
}

export async function fetchNotifications() {
  return apiRequest('/notifications');
}

export async function fetchNotificationPreferences() {
  return apiRequest('/notifications/preferences');
}

export async function saveNotificationPreferences(payload) {
  return apiRequest('/notifications/preferences', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function markNotificationReadApi(id) {
  return apiRequest(`/notifications/${id}/read`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function markAllNotificationsReadApi() {
  return apiRequest('/notifications/read-all', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function dismissNotificationApi(id) {
  return apiRequest(`/notifications/${id}`, {
    method: 'DELETE',
  });
}

export async function runAutomationCycleNow() {
  return apiRequest('/automation/run-now', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function fetchVapidPublicKey() {
  return apiRequest('/push/vapid-public-key');
}

export async function subscribeBrowserPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Browser push notifications are not supported in this browser.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  const vapid = await fetchVapidPublicKey();
  if (!vapid.configured || !vapid.publicKey) {
    throw new Error('Push notifications are not configured on the backend (missing VAPID keys).');
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
    });
  }

  const subJson = subscription.toJSON();
  return apiRequest('/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: subJson.endpoint,
      keys: subJson.keys,
      user_agent: navigator.userAgent,
    }),
  });
}

export async function unsubscribeBrowserPush() {
  if (!('serviceWorker' in navigator)) {
    return { unsubscribed: false };
  }
  const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  if (!registration) {
    return { unsubscribed: false };
  }
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    return { unsubscribed: false };
  }
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return apiRequest('/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}
