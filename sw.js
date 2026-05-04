// ============================================================
// sw.js — RajXShare Service Worker
// ============================================================

const CACHE_NAME = 'rajxshare-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800;900&display=swap'
];

// Install
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('Cache partial fail:', err);
      });
    })
  );
});

// Activate
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch — network first, cache fallback
self.addEventListener('fetch', event => {
  // Skip Firebase, Transfer.sh, and non-GET requests
  const url = event.request.url;
  if (event.request.method !== 'GET') return;
  if (url.includes('firebase') || url.includes('transfer.sh') || url.includes('googleapis.com/identitytoolkit')) return;

  event.respondWith(
    fetch(event.request)
      .then(resp => {
        // Cache successful responses for static assets
        if (resp && resp.status === 200 && (url.includes('.css') || url.includes('.js') || url.includes('.html') || url.includes('.png'))) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
