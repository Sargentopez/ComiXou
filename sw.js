/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/*
 * Librerías y código de terceros utilizados en este proyecto:
 *
 * - omggif (GIF encoder/decoder)
 *     Autor: Dean McNamee <dean@gmail.com>
 *     Licencia: MIT
 *     https://github.com/deanm/omggif
 *
 * - pako (compresión zlib/gzip)
 *     Autores: Andrei Tuputcyn, Vitaly Puzrin y colaboradores (Nodeca project)
 *     Licencia: MIT
 *     https://github.com/nodeca/pako
 *
 * - UPNG.js (codificador/decodificador PNG)
 *     Autor: Ivan Kutskir
 *     Licencia: MIT
 *     https://github.com/photopea/UPNG.js
 *
 * - LZW decompression (puerto JavaScript de implementación Java)
 *     Referencia original: https://gist.github.com/devunwired/4479231
 *     Licencia: dominio público / uso libre
 *
 * - Trix (editor de texto enriquecido)
 *     Autor: 37signals, LLC (Basecamp) — Javan Makhmali y Sam Stephenson
 *     Licencia: MIT
 *     https://trix-editor.org/  ·  https://github.com/basecamp/trix
 */
/* ComXow Service Worker — SPA */
const CACHE = 'comxow-v42-90';

// Solo cacheamos assets estáticos que no cambian con cada versión (imágenes)
// v40.54: la hoja de fuentes se llama «typefaces» (antes usaba el nombre genérico «fonts» + «.css»).
// El antivirus de Microsoft (nube, detección MalUri.A!cl) marcaba como troyano los ficheros que
// contenían esa ruta exacta; ver la carta de v40.54. NO volver a ese nombre.
// JS, CSS y HTML son siempre network-first para garantizar actualizaciones inmediatas
const STATIC_ASSETS = [
  './icon-192.png',
  './icon-512.png',
  './icon.svg',
  './logo.svg',
  './og-card.png',
  './loading-icon.png?v=36.42',
  // v42.89: la animación de bienvenida pasó de intro-anim.png (APNG, 1.074 KB) a intro-anim.webp (WebP sin pérdida, 620 KB). Va SIN «?v=»
  // y con la misma URL que usa index.html: así el precaché sí casa con la petición de la página (cache-first, sin red en cada arranque, también
  // sin conexión) y no hay que acordarse de tocarla en cada versión (con «?v=42.xx» no casaba nunca: el número se actualizaba solo en index.html).
  // Si algún día cambia la imagen, cambiarle el nombre. NO quitar el fichero de la lista sin quitarlo de index.html: c.addAll falla si una URL da 404.
  './intro-anim.webp',
  // Fuentes WOFF2 autoalojadas — precacheadas para funcionar offline/sin conexión
  './fonts/Bangers-Regular.woff2',
  './fonts/BebasNeue-Regular.woff2',
  './fonts/BungeeOutline-Regular.woff2',
  './fonts/ComicNeue-Bold.woff2',
  './fonts/ComicNeue-Regular.woff2',
  './fonts/Lora-Italic-Variable.woff2',
  './fonts/Lora-Variable.woff2',
  './fonts/Nunito-Italic-Variable.woff2',
  './fonts/Nunito-Variable.woff2',
  './fonts/Oswald-Variable.woff2',
  './fonts/PatrickHand-Regular.woff2',
  './fonts/PermanentMarker-Regular.woff2',
  './fonts/PressStart2P-Regular.woff2',
  './fonts/typefaces.css',
];

self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', e => {
  // skipWaiting inmediato: JS/CSS son network-first, no hay riesgo de assets inconsistentes.
  // Sin esto, en Android como PWA instalada el SW nuevo queda en "waiting" indefinidamente
  // si el tab anterior sigue abierto (cx_editing bloqueaba pwa.js).
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  // clients.claim(): el SW nuevo toma control de todos los tabs abiertos inmediatamente.
  // Sin esto, el tab Android con el SW viejo nunca recibe el nuevo SW hasta que recarga.
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = e.request.url;

  // No interceptar el reproductor externo — se desregistra cualquier SW él
  // mismo nada más cargar (para funcionar como página suelta, embebible en
  // cualquier sitio, sin depender de un SW con scope propio), y desde
  // v40.62 tiene su PROPIA protección anti-caché, en JS, al principio de
  // reader/index.html (comprueba reader/version.txt sin caché y se
  // autorrecarga si no coincide con lo que cree tener) — no le hace falta
  // el network-first de aquí abajo.
  if (url.includes('/reader/')) return;

  // HTML, JS, CSS y textos legales editables (legal/*.md): network-first
  // siempre — nunca servir versión antigua. Los .md viven en legal/ y Alberto
  // los edita directamente sin pasar por el proceso de versión de la app.
  // El parámetro cache de este fetch() es imprescindible: con el valor por
  // defecto, fetch() puede seguir resolviéndose contra la caché HTTP normal
  // del navegador (la que respeta Cache-Control del servidor) sin llegar a
  // tocar la red — GitHub Pages sirve los ficheros con cabeceras de caché de
  // varios minutos (max-age=600), así que justo después de subir una versión
  // nueva el navegador podía seguir devolviendo la copia vieja aunque este
  // código "pidiera red siempre".
  // v42.89: 'no-cache' en lugar de 'no-store'. Los dos evitan lo anterior
  // (ninguno usa la copia de la caché HTTP sin preguntar al servidor), pero
  // 'no-store' además se salta la caché por completo, y cada arranque volvía
  // a descargar TODO el JS/CSS (~1,7 MB) aunque no hubiera cambiado nada.
  // 'no-cache' REVALIDA: envía If-None-Match con el ETag que ya tiene; si el
  // fichero no ha cambiado el servidor contesta 304 (sin cuerpo) y se usa la
  // copia guardada; si ha cambiado, llega entero y se usa el nuevo. Medido en
  // local con un servidor con ETag + max-age=600 (como GitHub Pages).
  if (url.match(/\.(html|js|css|md)(\?|$)/) || e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request, { cache: 'no-cache' })
        .then(r => {
          if (r.ok) {
            const clone = r.clone();
            caches.open(CACHE).then(c => c.put(e.request, clone));
          }
          return r;
        })
        .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // Imágenes y otros assets estáticos: cache-first
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request))
  );
});
