/* EloHabit Native-Feel PWA Service Worker (Offline Shell + Smart Deep-Link Notifications + Web Push) */

const CACHE_NAME = 'elohabit-shell-v9';
const SHELL_PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/app-icon-192.png',
  '/icons/app-icon-512.png',
  '/icons/brand-logo.webp',
  '/icons/nav-today.webp?v=4',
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
          if (res.ok) {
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

/* Deep-link Notification Click Handler (supports action buttons + navigates existing window cleanly) */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = (event.notification && event.notification.data) || {};
  let targetUrl = data.url || '/today';

  if (event.action === 'open-urge') targetUrl = '/rewire';
  else if (event.action === 'open-focus') targetUrl = '/focus';
  else if (event.action === 'open-today') targetUrl = '/today';
  else if (event.action === 'open-profile') targetUrl = '/profile';

  const fullTarget = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          if ('navigate' in client && client.url !== fullTarget) {
            return client.navigate(fullTarget).then((navClient) => (navClient ? navClient.focus() : client.focus()));
          }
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

/* Real Web Push Event Handler (for server-sent background notifications) */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'EloHabit Check-In',
    body: 'Keep your streak alive with one quick habit.',
    url: '/today',
    tag: 'elohabit-push',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/app-icon-192.png',
      badge: '/icons/app-icon-192.png',
      tag: payload.tag,
      vibrate: [120, 60, 120],
      data: { url: payload.url || '/today' },
      actions: [
        { action: 'open-today', title: 'Open Today' },
        { action: 'open-urge', title: 'Rewire' },
      ],
    })
  );
});

/* Periodic Background Sync for installed Android PWAs */
self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'elohabit-streak-check') return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return; // App is already open
      const hour = new Date().getHours();
      if (hour >= 20 && hour <= 23) {
        return self.registration.showNotification('EloHabit Streak Check', {
          body: 'Quick check before midnight: finish your remaining habit to protect your streak.',
          icon: '/icons/app-icon-192.png',
          badge: '/icons/app-icon-192.png',
          tag: 'elohabit-evening-streak',
          vibrate: [140, 70, 140],
          data: { url: '/today' },
          actions: [
            { action: 'open-today', title: 'Check Habits' },
            { action: 'open-focus', title: 'Start Focus' },
          ],
        });
      }
      return undefined;
    })
  );
});
