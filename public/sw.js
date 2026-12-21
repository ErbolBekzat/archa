/* Archa service worker
 * - App files (/_next/static, icons): cache-first, they are versioned and never change.
 * - Product photos from Supabase Storage: show the cached copy, refresh it in the background.
 * - Pages: network-first; when offline, the last copy of that page, else /offline.html.
 * - Data (Supabase API) is never cached: stock and prices must always be live.
 */
const VERSION = "archa-v1";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const PHOTOS = `${VERSION}-photos`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC)
      .then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) (await caches.open(STATIC)).put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(PHOTOS);
  const cached = await cache.match(event.request);
  const network = fetch(event.request).then((res) => {
    if (res.ok) cache.put(event.request, res.clone()).then(() => trim(PHOTOS, 300));
    return res;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

async function networkFirstPage(request) {
  try {
    const res = await fetch(request);
    if (res.ok && res.type === "basic") {
      const cache = await caches.open(PAGES);
      cache.put(request, res.clone()).then(() => trim(PAGES, 50));
    }
    return res;
  } catch {
    return (await caches.match(request)) || (await caches.match(OFFLINE_URL));
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
      event.respondWith(cacheFirst(request));
    } else if (request.mode === "navigate") {
      event.respondWith(networkFirstPage(request));
    }
    return;
  }

  if (url.pathname.includes("/storage/v1/object/public/")) {
    event.respondWith(staleWhileRevalidate(event));
  }
  // Everything else (Supabase data, auth) goes straight to the network.
});
