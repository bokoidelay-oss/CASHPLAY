const V = 'cashplay-v10';
/* Chemins relatifs : fonctionne sur GitHub Pages (sous-dossier), sur un domaine perso ou chez n'importe quel hébergeur. */
const FICHIERS = ['./', 'index.html', 'style.css', 'config.js', 'app.js', 'pin.js', 'pin.css', 'images/logo.svg', 'images/infini-blanc.svg', 'images/icon-192.png', 'images/bonnet-noel.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => Promise.all(FICHIERS.map(f => c.add(f).catch(() => {}))))) });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.apk') || u.pathname.endsWith('recharge-retour.html') || u.pathname.endsWith('admin.html') || u.pathname.endsWith('admin.js')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(k => k.put(e.request, c)) } return r }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
