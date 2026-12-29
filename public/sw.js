// Dynamic build metadata injected automatically by server.ts on every /sw.js request
const CACHE_NAME = '__DENJXZ_SW_CACHE_NAME__';
const APP_VERSION = '__DENJXZ_SW_APP_VERSION__';
const BUILD_ID = '__DENJXZ_SW_BUILD_ID__';
const DYNAMIC_PRECACHE_ASSETS = /*__DENJXZ_SW_PRECACHE_ASSETS__*/ [];

const BASE_STATIC_ASSETS = [
  '/',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/media_1795244121249_c3502353_fcf57ba6.jpg'
];

function getSafeCacheName() {
  if (CACHE_NAME && !CACHE_NAME.includes('__DENJXZ_SW_')) {
    return CACHE_NAME;
  }
  return 'denjxz12-bet-fallback-v1';
}

function getPrecacheList() {
  const extra = Array.isArray(DYNAMIC_PRECACHE_ASSETS) ? DYNAMIC_PRECACHE_ASSETS : [];
  return Array.from(new Set(BASE_STATIC_ASSETS.concat(extra)));
}

async function broadcastToClients(message) {
  try {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of allClients) {
      try {
        client.postMessage(message);
      } catch {
        // ignore closed client
      }
    }
  } catch {
    // ignore
  }
}

self.addEventListener('install', (event) => {
  const activeCacheName = getSafeCacheName();
  const assetsToCache = getPrecacheList();
  event.waitUntil(
    caches.open(activeCacheName).then((cache) => {
      return Promise.allSettled(
        assetsToCache.map((asset) =>
          cache.add(new Request(asset, { cache: 'reload' })).catch(() => null)
        )
      );
    })
  );
  // Active immédiatement la nouvelle version du Service Worker
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const activeCacheName = getSafeCacheName();
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map((name) => {
          if (name !== activeCacheName) {
            return caches.delete(name);
          }
          return Promise.resolve();
        })
      );
      await self.clients.claim();
      await broadcastToClients({
        type: 'DENJXZ12_SW_UPDATED',
        version: APP_VERSION.includes('__DENJXZ_SW_') ? '' : APP_VERSION,
        buildId: BUILD_ID.includes('__DENJXZ_SW_') ? '' : BUILD_ID,
        cacheName: activeCacheName,
      });
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'GET_SW_VERSION') {
    const payload = {
      type: 'DENJXZ12_SW_VERSION',
      version: APP_VERSION.includes('__DENJXZ_SW_') ? '' : APP_VERSION,
      buildId: BUILD_ID.includes('__DENJXZ_SW_') ? '' : BUILD_ID,
      cacheName: getSafeCacheName(),
    };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(payload);
    } else if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage(payload);
    }
    return;
  }
  if (data.type === 'CLEAR_OBSOLETE_CACHES') {
    const activeCacheName = getSafeCacheName();
    event.waitUntil(
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => (name !== activeCacheName ? caches.delete(name) : Promise.resolve()))
        )
      )
    );
  }
});

function isValidCacheableAsset(url, response) {
  if (!response || response.status !== 200 || response.type === 'opaque' || response.redirected) {
    return false;
  }
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  const path = url.pathname.toLowerCase();
  if ((path.endsWith('.js') || path.endsWith('.mjs')) && ct.includes('text/html')) {
    return false;
  }
  if (path.endsWith('.css') && ct.includes('text/html')) {
    return false;
  }
  if ((path.endsWith('.json') || path.endsWith('.webmanifest')) && ct.includes('text/html')) {
    return false;
  }
  if ((path.endsWith('.png') || path.endsWith('.jpg') || path.endsWith('.svg')) && ct.includes('text/html')) {
    return false;
  }
  if (path.startsWith('/assets/') && ct.includes('text/html')) {
    return false;
  }
  return true;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // Ne JAMAIS intercepter ni mettre en cache : API, sw.js, version.json, manifest, requêtes avec bypass, vidéos/gros médias ou paths dev
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/version.json' ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/__') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.endsWith('.mp4') ||
    url.pathname.endsWith('.webm') ||
    url.searchParams.has('v') ||
    url.searchParams.has('t') ||
    url.searchParams.has('_r') ||
    url.searchParams.has('_v') ||
    url.searchParams.has('_upd')
  ) {
    return;
  }

  const activeCacheName = getSafeCacheName();

  // Network-first strict pour le HTML / navigation (gère proprement les redirections proxy et le hors-ligne)
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request.url, {
            cache: 'no-store',
            credentials: 'same-origin',
            redirect: 'follow',
          });

          // Si une redirection proxy/auth a eu lieu, laisser le navigateur naviguer proprement (évite ERR_FAILED)
          if (networkResponse.redirected) {
            const targetUrl = new URL(networkResponse.url);
            if (targetUrl.origin !== self.location.origin) {
              return Response.redirect(networkResponse.url, 302);
            }
            const body = await networkResponse.clone().arrayBuffer();
            const headers = new Headers(networkResponse.headers);
            return new Response(body, {
              status: networkResponse.status,
              statusText: networkResponse.statusText,
              headers,
            });
          }

          if (networkResponse && networkResponse.status === 200) {
            const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
            if (ct.includes('text/html')) {
              const responseToCache = networkResponse.clone();
              caches.open(activeCacheName).then((cache) => {
                cache.put('/', responseToCache);
              }).catch(() => {});
            }
          }
          return networkResponse;
        } catch {
          const cached =
            (await caches.match(event.request)) ||
            (await caches.match('/')) ||
            (await caches.match('/index.html'));
          if (cached) return cached;
          return new Response(
            '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DENJXZ12 BET</title></head><body style="margin:0;min-height:100vh;background:#04112E;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;"><div><h1 style="font-size:20px;margin:0 0 10px;">Connexion temporairement indisponible</h1><p style="font-size:13px;color:#BAE6FD;margin:0 0 18px;">Vérifiez votre connexion puis réessayez.</p><button onclick="location.reload()" style="padding:12px 20px;border-radius:12px;border:none;background:#0EA5E9;color:#fff;font-weight:700;font-size:14px;cursor:pointer;">Réessayer</button></div></body></html>',
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
            }
          );
        }
      })()
    );
    return;
  }

  // Bundles JS/CSS hashés : cache-first avec vérification MIME + suppression automatique au changement de build
  if (url.pathname.startsWith('/assets/') && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
    event.respondWith(
      caches.open(activeCacheName).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse && isValidCacheableAsset(url, cachedResponse)) {
          return cachedResponse;
        }
        try {
          const networkResponse = await fetch(event.request);
          if (isValidCacheableAsset(url, networkResponse)) {
            cache.put(event.request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        } catch {
          if (cachedResponse) return cachedResponse;
          return new Response('', { status: 504, statusText: 'Gateway Timeout' });
        }
      })
    );
    return;
  }

  // Stale-while-revalidate pour les icônes, polices et images statiques
  event.respondWith(
    caches.open(activeCacheName).then(async (cache) => {
      const cachedResponse = await cache.match(event.request);
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (isValidCacheableAsset(url, networkResponse)) {
            cache.put(event.request, networkResponse.clone()).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || new Response('', { status: 504 }));

      return cachedResponse || networkFetch;
    })
  );
});

// ==========================================
// SYSTÈME DE PUSH NOTIFICATIONS WEB PUSH API
// ==========================================

self.addEventListener('push', (event) => {
  const brandIcon = `${self.location.origin}/icon-192.png`;
  let payload = {
    title: 'DENJXZ12 BET · Alerte Match',
    body: 'Votre match favori va bientôt commencer. Consultez l\'analyse et le pronostic.',
    icon: brandIcon,
    badge: brandIcon,
    tag: 'denjxz12-match-alert',
    data: {
      url: '/?tab=home',
      timestamp: Date.now()
    }
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  // Toujours afficher le logo officiel DENJXZ12 BET
  const resolvedIcon = brandIcon;
  const resolvedBadge = brandIcon;

  const isSilent = payload.silent === true;
  const vibratePattern = Array.isArray(payload.vibrate)
    ? payload.vibrate
    : [280, 100, 280, 100, 280];

  const options = {
    body: payload.body,
    icon: resolvedIcon,
    badge: resolvedBadge,
    silent: isSilent,
    vibrate: vibratePattern.length > 0 ? vibratePattern : undefined,
    timestamp: typeof payload.timestamp === 'number' ? payload.timestamp : Date.now(),
    tag: payload.tag || `denjxz12-${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    data: payload.data || { url: '/?tab=home' },
    actions: Array.isArray(payload.actions) && payload.actions.length > 0
      ? payload.actions
      : [
          { action: 'open', title: 'Ouvrir DENJXZ12 BET' },
          { action: 'close', title: 'Fermer' }
        ]
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'DENJXZ12 BET', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'close') {
    return;
  }

  const rawUrl = event.notification.data?.url || '/?tab=home';
  const targetUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/?tab=home';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          try {
            client.postMessage({ type: 'DENJXZ12_NAVIGATE', url: targetUrl });
          } catch {
            // ignore
          }
          if ('navigate' in client && targetUrl) {
            try {
              await client.navigate(targetUrl);
            } catch {
              // ignore if blocked by iframe/browser
            }
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
