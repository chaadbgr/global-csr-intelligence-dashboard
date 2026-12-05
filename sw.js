const CACHE_NAME = "ashrujit-csr-shell-v1";
const APP_SHELL = ["/", "/index.html", "/favicon.svg", "/assets/brand-mark.svg", "/manifest.webmanifest", "/icons/app-icon.svg", "/icons/app-icon-maskable.svg"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put("/index.html", copy)); }
      return response;
    }).catch(() => caches.match("/index.html")));
    return;
  }
  if (["/data.json", "/opportunities.json", "/disbursements.json", "/proposal_channels.json", "/dashboard_health.json", "/funder_directory.json"].includes(url.pathname)) return;
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && (url.pathname.endsWith(".js") || url.pathname.endsWith(".css") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/assets/"))) {
      const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});