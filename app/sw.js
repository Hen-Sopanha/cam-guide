// Keeps the app working offline. Always tries the network first, so a new deploy shows up straight away.
const CACHE = 'cam-guide-v3';
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/main.js', 'js/camera.js', 'js/editor.js', 'js/geometry.js', 'js/gestures.js', 'js/guides.js', 'js/level.js', 'js/looks.js', 'js/store.js',
  'fonts/saira-400.woff2', 'fonts/saira-500.woff2', 'fonts/saira-600.woff2', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cam-guide-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
