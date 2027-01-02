// Keeps the app working offline. Always asks the server first, and skips the browser's own saved copies:
// GitHub Pages lets browsers reuse files for 10 minutes, which could mix a new page with old code.
const CACHE = 'cam-guide-v8';
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest',
  'js/main.js', 'js/painter.js', 'js/viewer.js', 'js/album.js', 'js/cloud.js', 'js/config.js', 'js/camera.js', 'js/editor.js', 'js/geometry.js', 'js/gestures.js', 'js/guides.js', 'js/level.js', 'js/looks.js', 'js/store.js',
  'fonts/saira-400.woff2', 'fonts/saira-500.woff2', 'fonts/saira-600.woff2', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cam-guide-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
// Hands the file to the page marked "check before reusing", so the browser does not keep its own stale copy either.
const fresh = r => { const headers = new Headers(r.headers); headers.set('Cache-Control', 'no-cache'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers }); };
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); } return fresh(r); })
    .catch(async () => { const r = await caches.match(e.request, { ignoreSearch: true }); return r ? fresh(r) : Response.error(); }));
});
