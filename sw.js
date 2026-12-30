// الشبكة أولاً ثم النسخة المخزنة، ليعمل العالم دون إنترنت بعد أول فتح.
const CACHE = 'flow-company-v1';
const FILES = ['./', 'index.html', 'css/style.css', 'ai/agent-core.js', 'src/main.js', 'src/ui/ui.js',
  'src/game/personas.js', 'src/game/brain.js', 'src/game/company.js', 'src/world/layout.js', 'src/world/building.js',
  'src/world/characters.js', 'src/world/controls.js', 'src/world/world.js', 'vendor/three.module.min.js', 'vendor/BufferGeometryUtils.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
