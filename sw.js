/* Service Worker der Energie-App (Lastenheft 2, Phase 5): macht die App offline nutzbar.
 * Speichert die App-Dateien im Browser zwischen. Die Daten selbst liegen weiterhin in localStorage.
 * Bei jeder neuen Version VERSION erhöhen: dann lädt der Browser die Dateien neu
 * und die App bietet „Neue Version – Jetzt laden“ an. Alle Pfade relativ (GitHub Pages). */
const VERSION = 'energie-v7';
const FILES = ['./', './index.html', './rechnen.js', './manifest.json', './icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Die App bittet nach „Jetzt laden“ darum, die wartende Version zu aktivieren. */
self.addEventListener('message', event => {
  if (event.data === 'activate') self.skipWaiting();
});

/* Zuerst aus dem Zwischenspeicher (schnell und offline), sonst aus dem Netz.
 * Nur Dateien der App selbst; es gibt keine Aufrufe fremder Server. */
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).catch(() =>
        req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
    })
  );
});
