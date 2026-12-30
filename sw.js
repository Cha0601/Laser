/* Éclat · fonctionnement hors ligne.
   À CHAQUE NOUVELLE VERSION : le numéro ci-dessous change, ce qui déclenche la mise à jour. */
var VERSION = '2.0.0';
var CACHE = 'eclat-ipl-' + VERSION;
var FILES = ['./', 'index.html', 'styles.css', 'data.js', 'core.js', 'db.js', 'app.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'tests.html', 'tests.js', 'corps-face.png', 'corps-dos.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.registration.active ? null : self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('eclat-ipl-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('version.json')) { e.respondWith(fetch(req, { cache: 'no-store' })); return; }
  e.respondWith(caches.open(CACHE).then(function (c) {
    var key = req.mode === 'navigate' && !url.pathname.endsWith('tests.html') ? 'index.html' : req;
    return c.match(key, { ignoreSearch: true }).then(function (hit) {
      return hit || fetch(req).then(function (res) { if (res.ok && res.type === 'basic') c.put(req, res.clone()); return res; });
    });
  }));
});
