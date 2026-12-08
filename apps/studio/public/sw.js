// Service worker de VYRA : rend l'application installable et garde l'interface disponible hors ligne.
// Les données (API, comptes, exports) ne sont jamais mises en cache : elles passent toujours par le réseau.
const CACHE = "vyra-shell-v1";
const SHELL = "/studio/index.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(SHELL, { cache: "reload" }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith("/studio/")) return;
  // Pages : réseau d'abord (toujours la dernière version), l'interface gardée en secours hors ligne.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { if (r.ok) caches.open(CACHE).then((c) => c.put(SHELL, r.clone())); return r.clone(); }).catch(() => caches.match(SHELL)));
    return;
  }
  // Fichiers compilés (nom unique par version), icônes : cache d'abord.
  if (url.pathname.startsWith("/studio/assets/") || url.pathname.startsWith("/studio/icons/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })));
  }
});
