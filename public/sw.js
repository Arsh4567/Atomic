/* EloHabit service worker: offline app shell, controlled updates, rich notification actions, and background reminders. */

const CACHE_NAME = 'elohabit-shell-v28';
// Written by src/services/reminders.ts
const REMINDER_CACHE = 'reminder-status-v1';
const REMINDER_STATUS_URL = '/__reminder-status.json';

const SHELL_PRECACHE = [
  '/',
  '/manifest.webmanifest?v=3',
  '/icon.svg?v=2',
  '/icons/app-icon-192.png?v=2',
  '/icons/app-icon-512.png?v=2',
  '/icons/app-icon-maskable-512.png?v=3',
  '/icons/apple-touch-icon-180.png?v=3',
  '/icons/badge-96.png?v=1',
  '/icons/brand-logo.webp?v=2',
  '/icons/urge-shield.webp?v=4',
  '/icons/focus-timer.webp?v=4',
  '/icons/nav-profile.webp?v=4',
  '/icons/win-trophy.webp?v=4',
  '/icons/nav-settings.webp?v=4',
  '/icons/streak-flame.webp',
  '/icons/shortcuts/urge-sos.png?v=2',
  '/icons/shortcuts/focus.png?v=2',
];

const ACTION_PATHS = {
  'open-urge': '/neuron',
  'open-neuron': '/neuron',
  'open-manifestation': '/manifestation',
  'open-focus': '/focus',
  'open-today': '/',
  'open-profile': '/profile',
  'open-settings': '/settings',
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(SHELL_PRECACHE.map((url) => cache.add(url)))
      )
      .then(() => {
        // Only take over immediately on the very first install; updates wait for user refresh
        // so active tabs never hit mismatched lazy-loaded chunks.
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
            .filter((k) => k.startsWith('elohabit-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

/* Caching strategy:
 * - Never intercept non-GET, cross-origin, /api/, or internal reminder status URL
 * - Navigations: network-first with cached app shell fallback for offline launches
 * - Hashed /assets/: cache-first (immutable)
 * - Icons, manifest, profile art, src/assets: stale-while-revalidate
 */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === REMINDER_STATUS_URL) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
            const copy = res.clone();
            void caches.open(CACHE_NAME).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error()))
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  const isRevalidatingAsset =
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/profile/') ||
    url.pathname.startsWith('/src/assets/') ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/manifest.webmanifest';

  if (isRevalidatingAsset) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
  }
});

/* Store every file of the current release and drop files from older ones. */
async function cacheApp() {
  const res = await fetch('/asset-list.json', { cache: 'no-store' });
  if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return;
  const files = await res.json();
  if (!Array.isArray(files)) return;
  const safeFiles = files.filter((f) => typeof f === 'string' && f.startsWith('/'));
  const cache = await caches.open(CACHE_NAME);
  const wanted = new Set(safeFiles);
  const stored = new Set();
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/assets/')) continue;
    if (wanted.has(path)) stored.add(path);
    else await cache.delete(req);
  }
  await Promise.allSettled(
    safeFiles.filter((f) => !stored.has(f)).map((f) => cache.add(f))
  );
  const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of allClients) {
    client.postMessage({ type: 'offline-ready', count: safeFiles.length });
  }
}

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'cache-app') {
    event.waitUntil(cacheApp().catch(() => undefined));
  } else if (msg.type === 'skip-waiting') {
    event.waitUntil(self.skipWaiting());
  } else if (msg.type === 'clear-reminder-status') {
    event.waitUntil(caches.delete(REMINDER_CACHE).catch(() => undefined));
  }
});

/* Deep-link Notification Click Handler (same-origin safe, action-aware, preserves running timers) */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const data = (event.notification && event.notification.data) || {};
  const actionPath = event.action ? ACTION_PATHS[event.action] : undefined;
  let targetUrl = actionPath || (typeof data.url === 'string' ? data.url : '/');

  let parsed;
  try {
    parsed = new URL(targetUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      parsed = new URL('/', self.location.origin);
    }
  } catch {
    parsed = new URL('/', self.location.origin);
  }

  const fullTarget = parsed.href;
  const targetPath = parsed.pathname + parsed.search;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // Prefer focusing an already-visible or same-origin client without reloading (keeps running focus timers alive)
      const sameOrigin = windowClients.filter((c) => {
        try {
          return new URL(c.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });
      const existing = sameOrigin.find((c) => c.focused) || sameOrigin[0];
      if (existing && 'focus' in existing) {
        existing.postMessage({ type: 'open-path', path: parsed.pathname, search: parsed.search, url: targetPath });
        return existing.focus();
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(fullTarget);
      }
      return undefined;
    })
  );
});

function formatLocalDate(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatLocalTime(now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/* Best-effort background reminders on installed Chromium PWAs (never names what the user is quitting). */
async function scheduledReminderCheck() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (windows.length > 0) return; // The open app handles its own reminders accurately
  const cache = await caches.open(REMINDER_CACHE);
  const res = await cache.match(REMINDER_STATUS_URL);
  if (!res) return;
  const status = await res.json();
  if (!status || !status.enabled || status.hasActivePlan === false) return;

  const now = new Date();
  const today = formatLocalDate(now);
  const time = formatLocalTime(now);
  const sameDay = status.date === today;
  if (sameDay && !status.roadOpen) return;

  const eveningEnabled = status.eveningEnabled !== false;
  const eveningTime = typeof status.eveningTime === 'string' ? status.eveningTime : status.time || '21:30';
  const morningTime = typeof status.morningTime === 'string' ? status.morningTime : '07:30';

  if (eveningEnabled && status.sentEveningDate !== today && status.sentDate !== today && time >= eveningTime) {
    await self.registration.showNotification('How was today?', {
      body: "One tap lights today's lamp.",
      icon: '/icons/app-icon-192.png?v=2',
      badge: '/icons/badge-96.png?v=1',
      tag: 'elohabit-evening-streak',
      renotify: false,
      timestamp: Date.now(),
      data: { url: '/neuron' },
      actions: [
        { action: 'open-neuron', title: 'Check in' },
        { action: 'dismiss', title: 'Later' },
      ],
    });
    await cache.put(
      REMINDER_STATUS_URL,
      new Response(JSON.stringify({ ...status, sentDate: today, sentEveningDate: today }))
    );
    return;
  }

  if (status.morningEnabled && status.sentMorningDate !== today && time >= morningTime && (!eveningEnabled || time < eveningTime)) {
    await self.registration.showNotification('New day on your road', {
      body: 'Check your next step and keep the lamps moving toward morning.',
      icon: '/icons/app-icon-192.png?v=2',
      badge: '/icons/badge-96.png?v=1',
      tag: 'elohabit-morning-kickoff',
      renotify: false,
      timestamp: Date.now(),
      data: { url: '/neuron' },
      actions: [
        { action: 'open-neuron', title: 'Open road' },
        { action: 'open-focus', title: 'Focus' },
      ],
    });
    await cache.put(
      REMINDER_STATUS_URL,
      new Response(JSON.stringify({ ...status, sentMorningDate: today }))
    );
  }
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'elohabit-streak-check') {
    event.waitUntil(scheduledReminderCheck().catch(() => undefined));
  }
});

/* Real Web Push listener (works when the app is closed or backgrounded). */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    const text = event.data ? event.data.text() : '';
    payload = { title: 'EloHabit', body: text || 'Open EloHabit for your update.' };
  }

  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.slice(0, 80) : 'EloHabit';
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 200) : '';
  const rawUrl = typeof payload.url === 'string' ? payload.url : '/';
  const safeUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';
  const tag = typeof payload.tag === 'string' && payload.tag.trim() ? payload.tag.slice(0, 60) : 'elohabit-push';
  const actions = Array.isArray(payload.actions)
    ? payload.actions
        .filter((a) => a && typeof a.action === 'string' && typeof a.title === 'string')
        .slice(0, 2)
    : [{ action: 'open-neuron', title: 'Open' }];

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/app-icon-192.png?v=2',
      badge: '/icons/badge-96.png?v=1',
      tag,
      renotify: Boolean(payload.renotify),
      timestamp: Date.now(),
      data: { url: safeUrl },
      vibrate: payload.urgent ? [180, 80, 180, 80, 180] : [120, 60, 120],
      actions,
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({ type: 'push-subscription-changed' });
      }
    })
  );
});
