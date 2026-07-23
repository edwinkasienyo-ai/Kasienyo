/* IMIS service worker — offline shell; network-first for login CSS/JS */
const CACHE_NAME = "imis-offline-v128";

function isDashboardAsset(pathname) {
  return pathname === "/dashboard.html"
    || pathname === "/dashboard.js"
    || pathname.startsWith("/js/dashboard")
    || pathname.startsWith("/css/dashboard");
}
const OFFLINE_SHELL = [
  "/offline.html",
  "/mobile-connect.html",
  "/styles/theimis-login.css",
  "/css/imis-desktop-parity.css",
  "/js/imis-desktop-parity.js",
  "/main.js",
  "/assets/imis-crest.svg",
  "/icon.svg",
  "/site.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(pathname) {
  return /\.(css|js|svg|png|jpg|jpeg|webp|gif|woff2?)$/i.test(pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* Never intercept API — avoids masking transient server errors as "Offline — API unavailable." */
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname === '/dashboard.html' || url.pathname.endsWith('/dashboard.html')) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const offline = await cache.match("/offline.html");
        return offline || Response.error();
      })
    );
    return;
  }

  if (isDashboardAsset(url.pathname)) {
    event.respondWith(fetch(request).catch(() => Response.error()));
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return cache.match(request);
        })
    );
    return;
  }

  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return cache.match(request);
    })
  );
});
