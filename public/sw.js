// App-shell service worker. Scope-relative so it works at / and /weather/.
// Strategy: navigations network-first with cache fallback; same-origin
// static assets stale-while-revalidate. Weather/API requests are never
// cached here — the app keeps its last forecast in localStorage instead.
const CACHE = "weather-alive-v2";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./weather_icons/01d.png"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // APIs/fonts: network only

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("./index.html")),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(async cache => {
              await cache.put(request, copy);
              // Bound growth: hashed build assets change every deploy, so
              // drop older same-extension assets once a newer one is cached.
              if (url.pathname.includes("/assets/")) {
                const ext = url.pathname.split(".").pop();
                const keys = await cache.keys();
                await Promise.all(keys
                  .filter(k => k.url !== request.url &&
                    new URL(k.url).pathname.includes("/assets/") &&
                    k.url.split(".").pop() === ext)
                  .map(k => cache.delete(k)));
              }
            });
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
