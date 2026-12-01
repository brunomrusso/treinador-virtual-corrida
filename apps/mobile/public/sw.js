// Service worker do Runquivo: deixa o app instalável e abre mesmo sem internet (com a última versão baixada).
// - Páginas: rede primeiro (sempre pega a versão nova após um deploy); sem rede, usa a cópia guardada.
// - Arquivos do app (/_expo/static, /assets, /icons): guardados na 1ª vez; os nomes mudam a cada versão.
// - Supabase, Strava, Mapbox e qualquer outro domínio: não passam por aqui.
const CACHE = 'runquivo-v1';
const SHELL = '/index.html';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(SHELL, copy)); }
          return res;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }

  if (/^\/(_expo\/static|assets|icons)\//.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })),
    );
  }
});
