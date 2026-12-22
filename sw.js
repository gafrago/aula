// Service worker de la Academia: permite instalar la app y abrirla sin conexión.
// Siempre pide primero la versión nueva a internet; usa la copia guardada solo si no hay red.
// Nunca guarda los datos de Supabase (cursos, alumnos, exámenes): esos van siempre en vivo.
const CACHE = 'academia-v6';
const BASE = ['./', 'index.html', 'estilos.css', 'config.js', 'marca.js', 'api.js', 'certificado.js', 'app.js',
  'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  const propio = url.origin === location.origin;
  const libreria = url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if (!propio && !libreria) return; // Supabase y todo lo demás: directo a internet
  e.respondWith(
    fetch(r).then((resp) => {
      if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(r, copia)); }
      return resp;
    }).catch(() => caches.match(r).then((m) => m || (r.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
