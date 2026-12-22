// Ordgruvan service worker: gör appen installerbar och startbar utan nät.
// Sidan och oversionerade filer hämtas från nätet först (så nya versioner syns direkt); filer med ?v=, ikoner och typsnitt från cachen.
// Anrop till Supabase går alltid direkt till nätet.
const CACHE = 'ordgruvan-0.5.0';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./']))) });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname.endsWith('supabase.co')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const k = r.clone(); caches.open(CACHE).then(c => c.put('./', k)); return r })
      .catch(() => caches.match('./')));
    return;
  }
  const own = url.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!own && !font) return;
  const save = r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(CACHE).then(c => c.put(req, k)) } return r };
  // versionerade filer, ikoner och typsnitt ändras aldrig: cachen först. Övrigt: nätet först, cachen om nätet saknas.
  if (font || url.searchParams.has('v') || url.pathname.includes('/ikoner/'))
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(save)));
  else
    e.respondWith(fetch(req).then(save).catch(() => caches.match(req)));
});
