/*
 * Service worker minimal untuk PWA.
 *
 * Sengaja TIDAK menyimpan (cache) halaman, data, maupun respons API — aplikasi memuat data pribadi
 * (bimbingan, chat, nilai) sehingga selalu diambil langsung dari jaringan. Satu-satunya yang di-cache
 * adalah halaman /offline.html, yang ditampilkan bila perangkat sedang tidak punya koneksi.
 */
const CACHE = 'ta-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Hanya navigasi halaman (bukan API/Supabase/aset): jika offline tampilkan halaman offline
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
  }
});
