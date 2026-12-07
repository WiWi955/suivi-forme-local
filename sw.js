/* Service worker : garde les fichiers de l'appli en cache pour qu'elle s'ouvre sans connexion.
   Les données ne passent jamais par ici (elles sont dans le localStorage).
   Après une mise à jour du code, change VERSION pour que les téléphones récupèrent les nouveaux fichiers. */
const VERSION = "v1";
const FILES = ["./", "index.html", "style.css", "js/store.js", "js/app.js", "js/chart.umd.min.js",
  "manifest.webmanifest", "favicon.svg", "icon-192.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// réseau d'abord (pour avoir la dernière version), cache si hors connexion
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
