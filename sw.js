// V4.11 offline app shell. Network first, so a deploy is always picked up when online; when the network is gone the last copy of
// each file is served, so the app opens and works on the data already stored on the device. Only same-origin GET requests.
const CACHE = 'solarops-shell-v1';
// On install the whole app shell is stored from precache.json (generated at build time), so the very first visit already works offline.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    try {
      const list = await (await fetch('precache.json', { cache: 'no-store' })).json();
      const c = await caches.open(CACHE);
      for (let i = 0; i < list.length; i += 20) await Promise.all(list.slice(i, i + 20).map((u) => fetch(u, { cache: 'no-store' }).then((r) => (r.ok ? c.put(new URL(u, self.location.href).href, r) : null)).catch(() => null)));
    } catch { /* no manifest: runtime caching still applies */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/index.html') || caches.match('/') : undefined) || new Response('Offline', { status: 503 }))));
});

// The page lists everything it loaded (its own files); they are stored once so the next start works without a network.
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'cache' || !Array.isArray(e.data.urls)) return;
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    for (const u of e.data.urls.slice(0, 1500)) {
      try { const url = new URL(u, self.location.origin); if (url.origin !== self.location.origin || (await c.match(url.href))) continue; const res = await fetch(url.href); if (res.ok) await c.put(url.href, res); } catch { /* skip */ }
    }
  }));
});

// V5.2 Owner alerts: clicking a notification opens (or focuses) the app on the alert's page.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = e.notification.data?.link || '#/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => new URL(x.url).origin === self.location.origin);
    if (c) { c.navigate ? c.navigate(new URL(link, self.registration.scope).href).catch(() => {}) : null; return c.focus(); }
    return self.clients.openWindow(new URL(link, self.registration.scope).href);
  }));
});
