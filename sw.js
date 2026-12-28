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
// v42.94 — MODO SIN CONEXIÓN COMPLETO (Alberto: «la app descargada ha de ser completamente operativa, aun sin conexión a la red»).
// Medido con un service worker real (servidor local que se «cae»): hasta la v42.93 la app sólo arrancaba sin red después de DOS aperturas en línea
// con la MISMA versión, porque el precaché sólo guardaba imágenes y fuentes (21 ficheros): el JS/CSS/HTML se guardaba «al pasar», y al ACTUALIZAR
// la app el service worker nuevo borraba la caché con todo eso (quedaban 21 ficheros) → hasta volver a abrir con conexión no arrancaba. Además el
// lector (/reader/) no pasaba por el service worker y se DESREGISTRABA a sí mismo el de la app, y los textos legales y las hojas de estilo del editor
// (se cargan al entrar en esas pantallas) no estaban guardados. Ahora (patrón estándar de Workbox, sin la herramienta: no hay paso de compilación):
//   · INSTALACIÓN = precaché de TODA la app: se lee index.html y reader/index.html (siempre frescos) y se guarda cada fichero que enlazan (JS, CSS,
//     iconos, manifest) + las hojas de estilo de las pantallas (router.js las pide sin «?v=») + textos legales + imágenes y fuentes. Si un fichero
//     falla por la red la instalación FALLA y sigue mandando el service worker anterior con su caché intacta (la caché vieja sólo se borra al
//     ACTIVAR el nuevo, ya completo). Un 404 se ignora (enlace roto: no debe impedir actualizar para siempre).
//   · Network-first con plazo (5 s) para HTML/JS/CSS/MD y navegaciones: con red se sirve lo último (como antes); sin red, o con una red que no
//     responde, se sirve lo guardado en el acto. Las URL «?v=» son inmutables: se piden con la caché HTTP normal; las demás se REVALIDAN (ETag → 304,
//     sin descargar de nuevo lo que no cambió).
//   · El lector pasa por aquí (antes se excluía): funciona sin conexión con las obras descargadas o preparadas en el dispositivo.
//   · Librerías pesadas de terceros (js/vendor/: importar PSD/XCF/TIFF) en su propia caché, que NO se borra al actualizar la app (se bajan una vez).
const CACHE = 'comxow-v43-22';
const LIBS_CACHE = 'comxow-libs-1';   // js/vendor/*: nunca cambia con la versión de la app (el nombre del fichero lleva la versión de la librería)
const NET_TIMEOUT = 5000;             // ms que se espera a la red antes de servir lo guardado
const FETCH_TIMEOUT = 40000;          // ms por fichero en la instalación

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
  // Si algún día cambia la imagen, cambiarle el nombre.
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

// v42.94 — lo que NO enlaza ningún HTML pero la app pide al entrar en una pantalla o al hacer una acción:
//   · css/*.css de las pantallas: js/router.js las añade con <link href="css/xxx.css"> SIN «?v=» (url distinta de la «?v=» de index.html).
//   · legal/terms-*.md: js/views.js los lee al aceptar las condiciones de uso (Nueva obra).
const EXTRA_ASSETS = [
  './css/home.css',
  './css/auth.css',
  './css/editor.css',
  './css/trix.css',
  './css/reader.css',
  './css/admin.css',
  './legal/terms-es.md',
  './legal/terms-en.md',
];

// Páginas de entrada: de ellas se sacan (src/href) todos los ficheros que cargan.
const SHELL_PAGES = ['./index.html', './reader/index.html'];

// Librerías de terceros grandes, usadas sólo al importar PSD/XCF/TIFF (js/editor.js, edImportLayers). Se bajan UNA vez, en segundo plano (mensaje de
// pwa.js), a su propia caché; si no se han bajado, se guardan al usarse por primera vez. Ver js/vendor/.
const OPTIONAL_LIBS = [
  './js/vendor/ag-psd-20.0.0.js',
  './js/vendor/UTIF-3.1.0.js',
  './js/vendor/xcfreader-1.1.0.js',   // v42.99
];

const ABS = (p) => new URL(p, self.registration.scope).href;
const KEY_INDEX  = ABS('./index.html');
const KEY_READER = ABS('./reader/index.html');

self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data?.type === 'PRECACHE_OPTIONAL') e.waitUntil(precacheLibs().catch(() => {}));
});

// ── Utilidades ──────────────────────────────────────────────────────────────
// Ficheros que carga un HTML: <script src>, <link rel=stylesheet|icon|manifest|preload href>, <img src> del mismo origen.
function parseRefs(html, baseUrl) {
  const out = new Set();
  const tagRe = /<(script|link|img)\b([^>]*)>/gi;
  let m;
  while ((m = tagRe.exec(html))) {
    const tag = m[1].toLowerCase(), attrs = m[2];
    const get = (n) => { const r = new RegExp('\\b' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(attrs); return r ? (r[1] !== undefined ? r[1] : r[2]) : null; };
    const ref = tag === 'link' ? get('href') : get('src');
    if (!ref) continue;
    if (tag === 'link' && !/(stylesheet|icon|manifest|preload|modulepreload)/i.test(get('rel') || '')) continue;
    if (/[${}+\s]/.test(ref) || /^(data:|blob:|javascript:|mailto:|#)/i.test(ref)) continue;   // texto de plantillas dentro de <script> en línea, etc.
    let u; try { u = new URL(ref, baseUrl); } catch (_) { continue; }
    if (u.origin !== self.location.origin) continue;
    u.hash = '';
    out.add(u.href);
  }
  return [...out];
}

// fetch con plazo
function fetchT(req, init, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  return fetch(req, Object.assign({}, init, { signal: ctl.signal })).finally(() => clearTimeout(t));
}

// URL con «?v=»: contenido inmutable (la versión va en la URL) → caché HTTP normal; el resto se revalida.
const isVersioned = (u) => /[?&]v=/.test(u);

// Copia que ya hay guardada en una versión anterior (misma ruta, otra «?v=»). Como cada versión nueva cambia la «?v=» de TODOS los ficheros, sin esto cada
// actualización bajaría la app entera (~3,5 MB) aunque sólo cambie una línea. Con esta copia se REVALIDA en vez de volver a descargar: se pregunta al
// servidor «¿ha cambiado respecto a este ETag?» y si no (304) se reutiliza la copia. Es la idea del precaché por «revisión» de Workbox, con el ETag
// del servidor como revisión: sólo se baja lo que ha cambiado.
async function findOld(u) {
  for (const k of await caches.keys()) {
    if (k === CACHE) continue;
    try { const m = await (await caches.open(k)).match(u, { ignoreSearch: true }); if (m) return m; } catch (_) {}
  }
  return null;
}

// ── Instalación: precaché de toda la app ────────────────────────────────────
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = new Set(STATIC_ASSETS.concat(EXTRA_ASSETS).map(ABS));

    // 1. Páginas de entrada (frescas, sin usar la caché HTTP) → se guardan y de ellas se sacan los ficheros que cargan.
    for (const page of SHELL_PAGES) {
      const pageUrl = ABS(page);
      const res = await fetchT(pageUrl, { cache: 'no-cache' }, FETCH_TIMEOUT);
      if (!res.ok) throw new Error('precaché: ' + pageUrl + ' → ' + res.status);
      const html = await res.clone().text();
      await cache.put(pageUrl, res);
      parseRefs(html, pageUrl).forEach(u => urls.add(u));
    }

    // 2. Todo lo demás. Error de red o 5xx → la instalación falla (se reintenta en la siguiente comprobación y mientras tanto manda el SW
    //    anterior con su caché intacta). 404/410 → se ignora (un enlace roto no debe impedir actualizar para siempre).
    const list = [...urls];
    await Promise.all(list.map(async (u) => {
      const old = await findOld(u);
      const et = old && old.headers.get('etag'), lm = old && old.headers.get('last-modified');
      // Con cabeceras condicionales puestas por nosotros el navegador no usa su caché HTTP y deja pasar el 304 tal cual.
      const cond = et ? { 'If-None-Match': et } : (lm ? { 'If-Modified-Since': lm } : null);
      const res = await fetchT(u, cond ? { headers: cond } : { cache: isVersioned(u) ? 'default' : 'no-cache' }, FETCH_TIMEOUT);
      if (res.status === 304 && old) { await cache.put(u, old.clone()); return; }   // sin cambios: se reutiliza la copia que ya había
      if (res.status === 404 || res.status === 410) { console.warn('[sw] precaché: no existe', u); return; }
      if (!res.ok) throw new Error('precaché: ' + u + ' → ' + res.status);
      await cache.put(u, res);
    }));

    // skipWaiting inmediato: JS/CSS son network-first, no hay riesgo de assets inconsistentes.
    // Sin esto, en Android como PWA instalada el SW nuevo queda en "waiting" indefinidamente
    // si el tab anterior sigue abierto (cx_editing bloqueaba pwa.js).
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  // clients.claim(): el SW nuevo toma control de todos los tabs abiertos inmediatamente.
  // Sin esto, el tab Android con el SW viejo nunca recibe el nuevo SW hasta que recarga.
  // Sólo ahora, con el precaché nuevo YA completo, se borran las cachés de versiones anteriores (la de librerías se conserva).
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== LIBS_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function precacheLibs() {
  const c = await caches.open(LIBS_CACHE);
  for (const p of OPTIONAL_LIBS) {
    const u = ABS(p);
    if (await c.match(u)) continue;
    const r = await fetchT(u, {}, 120000);
    if (r.ok) await c.put(u, r);
  }
}

// ── Peticiones ──────────────────────────────────────────────────────────────
// Clave de caché de una petición: las páginas de entrada se guardan siempre bajo UNA url (da igual «/», «/index.html?x», «/reader/?id=…»).
function cacheKey(req, url) {
  if (req.mode === 'navigate') {
    if (url.pathname.startsWith(new URL(ABS('./reader/')).pathname)) return KEY_READER;
    if (url.pathname === new URL(KEY_INDEX).pathname || url.pathname === new URL(ABS('./')).pathname) return KEY_INDEX;
  }
  return url.href;
}

// Sólo se lee de LA CAJA DE ESTE service worker (nunca de otras versiones, que pueden estar a medias si una instalación falló): caches.match() a secas
// busca en todas las cachés del sitio y devolvería, p. ej., un fichero sin «?v=» de una versión futura a medio guardar.
async function lookup(req, url) {
  const c = await caches.open(CACHE);
  let hit = await c.match(cacheKey(req, url));
  if (!hit && req.mode === 'navigate') {   // página sin guardar (enlace con otra ruta, etc.): la de entrada de su zona
    hit = await c.match(url.pathname.startsWith(new URL(ABS('./reader/')).pathname) ? KEY_READER : KEY_INDEX);
  }
  // Página abierta con la versión ANTERIOR que pide un fichero con SU «?v=» cuando el SW ya es el nuevo (la app se actualizó con ella abierta) y ya no
  // hay red: se sirve el del mismo nombre de la caché nueva. Con red, el servidor haría lo mismo (ignora la consulta): es el criterio de siempre
  // (Workbox: ignoreURLParametersMatching).
  if (!hit && req.mode !== 'navigate' && url.search) hit = await c.match(url.href, { ignoreSearch: true });
  return hit || null;
}

// Network-first con plazo: con red, lo último (se guarda); sin red o red que no responde en NET_TIMEOUT, lo guardado.
async function networkFirst(e, req, url) {
  const net = fetch(req, { cache: 'no-cache' }).then(r => {
    if (r.ok && !r.redirected) { const cl = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(cacheKey(req, url), cl)).catch(() => {})); }
    return r;
  });
  let timer;
  const first = await Promise.race([
    net.catch(() => null),
    new Promise(res => { timer = setTimeout(() => res(null), NET_TIMEOUT); }),
  ]);
  clearTimeout(timer);
  if (first) return first;
  const hit = await lookup(req, url);
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }   // la petición sigue en segundo plano y deja la caché al día
  return net;                                                   // nada guardado: se espera a la red (o falla como antes)
}

// Cache-first (imágenes, fuentes, librerías…): lo guardado si existe; si no, red y se guarda.
async function cacheFirst(e, req, url, cacheName) {
  const own = await caches.open(cacheName || CACHE);
  const hit = await own.match(req);
  if (hit) return hit;
  let r;
  try { r = await fetch(req); }
  catch (err) {   // sin red: el del mismo nombre con otra «?v=» (página abierta con la versión anterior; ver lookup)
    const alt = url.search ? await own.match(url.href, { ignoreSearch: true }) : null;
    if (alt) return alt;
    throw err;
  }
  if (r.ok && r.status === 200 && !r.redirected) { const cl = r.clone(); e.waitUntil(own.put(url.href, cl).catch(() => {})); }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Sólo el propio sitio: Supabase, almacenamiento de obras y CDN los trata el navegador (el SW no es un proxy de datos de usuario).
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range')) return;                 // audio/vídeo parciales: tal cual
  // Consulta de versión del lector (reader/index.html): SIEMPRE a la red; si no hay red falla y el lector lo da por bueno.
  if (url.pathname.endsWith('/reader/version.txt')) return;

  const fallback = () => fetch(req);
  // v42.94 — librerías de terceros de js/vendor/: cache-first en su caché propia (el fichero lleva la versión en el nombre).
  if (url.pathname.includes('/js/vendor/')) {
    e.respondWith(cacheFirst(e, req, url, LIBS_CACHE).catch(fallback));
    return;
  }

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
  // v42.94: con plazo (NET_TIMEOUT) y TAMBIÉN para el lector (/reader/): antes se excluía porque el propio lector desregistraba el SW.
  if (/\.(html|js|css|md)$/.test(url.pathname) || req.mode === 'navigate') {
    e.respondWith(networkFirst(e, req, url).catch(fallback));
    return;
  }

  // Imágenes y otros assets estáticos: cache-first (v42.94: los que no estaban en el precaché se guardan al pedirse la primera vez)
  e.respondWith(cacheFirst(e, req, url).catch(fallback));
});
