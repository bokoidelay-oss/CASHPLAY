const V = 'cashplay-v8';
const FICHIERS = ['./', 'index.html', 'style.css', 'config.js', 'app.js', 'images/logo.svg', 'images/infini-blanc.svg', 'images/icon-192.png', 'pin.js', 'pin.css'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS))) });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/.netlify/') || u.pathname.endsWith('.apk')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(k => k.put(e.request, c)) } return r }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});