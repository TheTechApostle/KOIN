// KOIN service worker: keeps the app shell available offline. Never caches data or uploads.
const CACHE = "koin-v6";
const SHELL = ["/", "/static/style.css", "/static/theme.css", "/static/meet.css", "/static/meet-loader.js", "/static/button-sounds.js", "/static/app.js", "/static/social.js", "/static/chat.js", "/static/war.js", "/static/lamps.js", "/static/tags.js", "/static/safety.js", "/static/mobile.js", "/static/church.js", "/static/presence.js", "/static/ticker.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/legal/") || u.pathname.startsWith("/static/uploads/")) return;
  e.respondWith(fetch(r).then(res => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r).then(m => m || caches.match("/"))));
});
