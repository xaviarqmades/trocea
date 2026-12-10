// Guarda la app para que abra sin conexión. El modelo de voz lo guarda el propio worker en IndexedDB.
const V = 'trocea-v1';
const SHELL = ['./', 'index.html', 'worker.js', 'transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'models/whisper-base/config.json', 'models/whisper-base/generation_config.json', 'models/whisper-base/preprocessor_config.json', 'models/whisper-base/tokenizer_config.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\.(onnx|wasm)$/.test(u.pathname) || u.pathname.endsWith('tokenizer.json')) return; // grandes: van por IndexedDB
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put('index.html', c)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })));
});
