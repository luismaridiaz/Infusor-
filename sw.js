/* ═══════════════════════════════════════════════════════
   PaliaCalc · Service Worker v2
   Estrategia: Cache-First con actualización en background
═══════════════════════════════════════════════════════ */

const CACHE_NAME = 'paliacalc-v3.9';
const CACHE_STATIC = 'paliacalc-static-v2.1';

// Recursos a cachear en instalación
const PRECACHE_URLS = [
  './index.html',
  './manifest.webmanifest',
  './sw.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// ── INSTALL ──────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_STATIC)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(err => {
        // Si algún icono no existe, cachear solo el HTML
        console.warn('[SW] Precache parcial:', err);
        return caches.open(CACHE_STATIC)
          .then(cache => cache.addAll(['./index.html', './manifest.webmanifest']));
      })
  );
});

// ── ACTIVATE ─────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(k => k !== CACHE_STATIC && k !== CACHE_NAME)
          .map(k => {
            console.log('[SW] Eliminando caché antigua:', k);
            return caches.delete(k);
          })
      ))
      .then(() => self.clients.claim())
  );
});

// ── FETCH ─────────────────────────────────────────────
// Cache-first para recursos locales; network-first para externos
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Solo gestionar peticiones GET
  if (event.request.method !== 'GET') return;

  // Recursos locales: Cache-First
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request)
        .then(cached => {
          if (cached) {
            // Servir desde caché y actualizar en background
            fetchAndCache(event.request);
            return cached;
          }
          // No está en caché: fetch y guardar
          return fetchAndCache(event.request);
        })
        .catch(() => {
          // Offline fallback: devolver index.html
          return caches.match('./index.html');
        })
    );
    return;
  }

  // Recursos externos (fuentes, CDN): Network-First con fallback a caché
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

function fetchAndCache(request) {
  return fetch(request)
    .then(response => {
      if (!response || response.status !== 200 || response.type === 'opaque') {
        return response;
      }
      const clone = response.clone();
      caches.open(CACHE_STATIC).then(cache => cache.put(request, clone));
      return response;
    })
    .catch(() => caches.match(request));
}

// ── MESSAGE: forzar actualización ───────────────────
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
