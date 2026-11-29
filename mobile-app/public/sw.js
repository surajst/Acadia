/*
 * ACADIA service worker.
 *
 * What it caches, and why only that:
 *  - The app's own static files (/_expo/static, /assets, /icons). Their names
 *    carry a content hash, so a cached copy is never stale: cache-first.
 *  - Page HTML, network-first. Expo's static export pre-renders an empty shell
 *    per route; no user data is ever in it. The cached copy is only used when
 *    the network is down, so the app still opens from the home screen offline.
 *
 * What it never touches: the API. It lives on another origin
 * (acadia-backend-sg), and the handler below ignores every cross-origin
 * request, so marks, messages and tokens are never written to a cache.
 *
 * Bump VERSION when this file's caching rules change. A new deploy of the app
 * itself does not need a bump: page HTML is fetched fresh, and it names the new
 * hashed bundles.
 */
const VERSION = 'v1';
const STATIC_CACHE = 'acadia-static';
const PAGE_CACHE = 'acadia-pages-' + VERSION;
const OFFLINE_URL = '/offline.html';
const MAX_STATIC_ENTRIES = 200;

const PRECACHE = [OFFLINE_URL, '/manifest.json', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The static cache is kept across versions on purpose: a page that is
    // already open still holds the old bundle names, and a lazily loaded chunk
    // of the old build must stay loadable after the server has dropped it.
    const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
    for (const name of await caches.keys()) {
      if (name.startsWith('acadia-') && !keep.has(name)) await caches.delete(name);
    }
    if (self.registration.navigationPreload) {
      await self.registration.navigationPreload.enable();
    }
    await self.clients.claim();
  })());
});

function isStaticAsset(url) {
  return url.pathname.startsWith('/_expo/static/')
    || url.pathname.startsWith('/assets/')
    || url.pathname.startsWith('/icons/');
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC_ENTRIES; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    trim(cache);
  }
  return response;
}

async function networkFirstPage(event) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = (await event.preloadResponse) || (await fetch(event.request));
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  } catch {
    return (await cache.match(event.request, { ignoreSearch: true }))
      || (await cache.match('/', { ignoreSearch: true }))
      || (await cache.match(OFFLINE_URL));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(event));
  } else if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
