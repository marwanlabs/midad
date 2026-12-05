const CACHE_NAME = "midad-pwa-v6";
const SHELL_ASSETS = [
  "/manifest.webmanifest",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((asset) => cache.add(asset)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never serve stale cache for the manifest or service worker script
  if (
    url.origin === self.location.origin &&
    (url.pathname === "/sw.js" ||
      url.pathname === "/manifest.webmanifest" ||
      url.pathname === "/manifest.json")
  ) {
    return;
  }

  // Never intercept audiobook audio streaming (Range requests) or progress sync
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/api/audiobooks/") || url.pathname.startsWith("/api/listening/"))
  ) {
    return;
  }

  // 1. Cache-first for Google Fonts stylesheets & font files so custom fonts work offline
  if (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response.ok) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
              }
              return response;
            })
            .catch(() => cached || new Response("", { status: 504 }))
      )
    );
    return;
  }

  // 2. Cache-first for Next.js static chunks, EPUB files, and book covers
  if (
    url.pathname.startsWith("/_next/static/") ||
    (url.pathname.startsWith("/api/books/") &&
      (url.pathname.endsWith("/file") || url.pathname.endsWith("/cover")))
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              if (response.ok) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
              }
              return response;
            })
            .catch(() => new Response("Offline", { status: 503 }))
      )
    );
    return;
  }

  // 3. Network-first with cache fallback for GET /api/*
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then(
              (cached) =>
                cached ||
                new Response(JSON.stringify({ error: "Offline" }), {
                  status: 503,
                  headers: { "Content-Type": "application/json" },
                })
            )
        )
    );
    return;
  }

  // 4. Network-first with cache fallback for HTML navigations & same-origin assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !response.redirected) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match("/"))
            .then(
              (fallback) =>
                fallback ||
                new Response("Offline — please reconnect to load this page.", {
                  status: 503,
                  headers: { "Content-Type": "text/plain; charset=utf-8" },
                })
            )
        )
    );
  }
});
