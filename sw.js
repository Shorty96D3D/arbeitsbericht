// Speichert alle App-Dateien auf dem Handy, damit die App ohne Internet läuft.
// Bei jeder neuen Version die Nummer erhöhen.
const CACHE = 'ab-v1';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './vendor/jspdf.umd.min.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/db.js',
  './js/exchange.js',
  './js/model.js',
  './js/pdf.js',
  './js/seed.js',
  './js/ui/archive.js',
  './js/ui/dom.js',
  './js/ui/editors.js',
  './js/ui/exchange-ui.js',
  './js/ui/report.js',
  './js/ui/search.js',
  './js/ui/settings.js',
  './js/ui/signature.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
