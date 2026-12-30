/* EloHabit service worker: offline app files, notification taps, evening reminder on installed Android apps. */

const CACHE_NAME = 'elohabit-shell-v13';
// Written by src/services/reminders.ts
const REMINDER_CACHE = 'reminder-status-v1';
const REMINDER_STATUS_URL = '/__reminder-status.json';
const SHELL_PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/app-icon-192.png',
  '/icons/app-icon-512.png',
  '/icons/brand-logo.webp',
  '/icons/nav-today.webp?v=4',
  '/icons/nav-roadmap.webp?v=1',
  '/icons/urge-shield.webp?v=4',
  '/icons/focus-timer.webp?v=4',
  '/icons/nav-profile.webp?v=4',
  '/icons/win-trophy.webp?v=4',
  '/icons/nav-settings.webp?v=4',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_PRECACHE))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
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

/* Safe caching: Network-first for HTML navigations, Stale-While-Revalidate for static icons/assets, NEVER cache API or Supabase */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests: network-first with cached shell fallback for offline opens
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Only the app page itself: opening a file directly must not replace the offline page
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

  // Static assets (bundled JS/CSS/icons/profile webp): stale-while-revalidate
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/profile/');

  if (isStaticAsset) {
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
  const cache = await caches.open(CACHE_NAME);
  const wanted = new Set(files);
  const stored = new Set();
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/assets/')) continue;
    if (wanted.has(path)) stored.add(path);
    else await cache.delete(req);
  }
  await Promise.all(files.filter((f) => !stored.has(f)).map((f) => cache.add(f).catch(() => undefined)));
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'cache-app') {
    event.waitUntil(cacheApp().catch(() => undefined));
  }
});

/* Deep-link Notification Click Handler (supports action buttons + navigates existing window cleanly) */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = (event.notification && event.notification.data) || {};
  let targetUrl = data.url || '/today';

  if (event.action === 'open-urge') targetUrl = '/sos';
  else if (event.action === 'open-roadmap') targetUrl = '/roadmap';
  else if (event.action === 'open-focus') targetUrl = '/focus';
  else if (event.action === 'open-today') targetUrl = '/today';
  else if (event.action === 'open-profile') targetUrl = '/profile';

  const fullTarget = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.postMessage({ type: 'open-path', path: new URL(fullTarget).pathname });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(fullTarget);
      }
      return undefined;
    })
  );
});

/* Evening reminder on installed Android apps. The browser decides if and when this runs. */
async function eveningReminder() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (windows.length > 0) return; // The open app sends its own reminder
  const cache = await caches.open(REMINDER_CACHE);
  const res = await cache.match(REMINDER_STATUS_URL);
  if (!res) return;
  const status = await res.json();
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (!status.enabled || status.sentDate === today || time < status.time) return;
  const sameDay = status.date === today;
  if (sameDay && status.pending <= 0 && !status.roadOpen) return;

  // Never names what someone is quitting: other people can see a lock screen
  const askDay = Boolean(status.roadOpen) && (!sameDay || status.pending <= 0);
  await self.registration.showNotification(askDay ? 'How was today?' : 'Habits still open today', {
    body:
      askDay
        ? "One tap lights today's lamp."
        : sameDay
          ? `${status.pending} left. There is still time before midnight.`
          : 'You have not opened EloHabit today.',
    icon: '/icons/app-icon-192.png',
    badge: '/icons/app-icon-192.png',
    tag: 'elohabit-evening-streak',
    data: { url: askDay ? '/roadmap' : '/today' },
  });
  await cache.put(REMINDER_STATUS_URL, new Response(JSON.stringify({ ...status, sentDate: today })));
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'elohabit-streak-check') event.waitUntil(eveningReminder().catch(() => undefined));
});
