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
 *
 * - gifuct-js (decodificador de GIF animados; incluido dentro de editor.js y de reader/reader.js)
 *     Autor: Matt Way
 *     Licencia: MIT
 *     https://github.com/matt-way/gifuct-js
 *
 * - js-binary-schema-parser (analizador de esquemas binarios; parte de gifuct-js)
 *     Autor: Matt Way
 *     Licencia: MIT
 *     https://github.com/matt-way/jsBinarySchemaParser
 *
 * - jsgif (función de desentrelazado de GIF; parte de gifuct-js)
 *     Autor: Shachaf Ben-Kiki
 *     Licencia: MIT
 *     https://github.com/shachaf/jsgif
 */
/* ============================================================
   supabase-client.js — Comunicación con Supabase
   Thin wrapper sobre fetch. Sin SDK externo.
   ============================================================ */

// ── Compresión gzip de layer_data (CompressionStream W3C nativo) ──────────────
// Comprime JSON strings grandes antes de subir a Supabase.
// Prefijo 'gz:' + base64 identifica datos comprimidos. Sin prefijo = sin comprimir (legado).
// Solo se comprimen strings mayores de 512 bytes — por debajo no merece la pena.
const _CZ_MIN = 512;
const _CZ_PFX = 'gz:';

// v41.46 — ¿es casi todo el texto un dataUrl base64 (PNG/JPEG/WebP ya comprimidos)? Entonces gzip no
// puede reducirlo (ver el comentario de abajo, junto al «solo si pesa menos»): base64 ya es el
// 75 % de la entropía de unos bytes ya comprimidos, y volver a codificar el resultado en base64
// lo vuelve a inflar un 33 % — siempre se acababa DESCARTANDO el resultado, pero solo después de
// comprimir MB enteros y recorrerlos byte a byte en JS para pasarlos a base64 (en un móvil, unas
// décimas de segundo por capa, en cada guardado en nube). Con este atajo se devuelve el original
// directamente: exactamente lo mismo que devolvía la función en ese caso, sin el trabajo.
// Solo cuenta bloques base64 largos (≥ 4000 caracteres seguidos tras «;base64,») para no confundir
// un texto normal con uno de datos.
function _czMostlyBase64(s) {
  if (s.length < 20000) return false;
  const re = /;base64,[A-Za-z0-9+\/=]{4000,}/g;
  let n = 0, m;
  while ((m = re.exec(s))) n += m[0].length;
  return n >= s.length * 0.6;
}

async function _czCompress(jsonStr) {
  // No comprimir si las APIs no están disponibles en este navegador
  if (!jsonStr || jsonStr.length < _CZ_MIN ||
      typeof CompressionStream === 'undefined' ||
      typeof DecompressionStream === 'undefined') return jsonStr;
  if (_czMostlyBase64(jsonStr)) return jsonStr;
  try {
    const bytes = new TextEncoder().encode(jsonStr);
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = cs.readable.getReader();
    let done, value;
    while (!({ done, value } = await reader.read(), done)) chunks.push(value);
    const merged = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
    let off = 0;
    for (const c of chunks) { merged.set(c, off); off += c.length; }
    // btoa sin spread operator — evita stack overflow en Android
    // String.fromCharCode con bucle explícito, chunks de 1024 bytes
    let b64 = '';
    const CHUNK = 1024;
    for (let i = 0; i < merged.length; i += CHUNK) {
      const end = Math.min(i + CHUNK, merged.length);
      let bin = '';
      for (let j = i; j < end; j++) bin += String.fromCharCode(merged[j]);
      b64 += btoa(bin);
    }
    const _compressed = _CZ_PFX + b64;
    // BUG CORREGIDO (reportado por Alberto: "un objeto o grupo muy grande"
    // no se sube a la nube; confirmado con datos reales — ver comentario de
    // bibSync/_uploadPanels). gzip apenas reduce datos de ALTA ENTROPÍA
    // (una imagen o dibujo YA comprimido, embebido como dataUrl base64 —
    // justo lo más probable en un objeto/grupo grande) porque ya no tienen
    // la redundancia que gzip explota — y luego hace falta volver a
    // codificar el resultado en base64 para poder guardarlo como texto, lo
    // que añade ~33% MÁS por sí solo. Con contenido así, "comprimir" podía
    // acabar dando un resultado IGUAL o MAYOR que el original — justo en
    // los objetos con más probabilidad de rozar el límite de tamaño de
    // subida, la "compresión" los empujaba por encima en vez de ayudar.
    // Con datos vectoriales/repetitivos (trazos, puntos) sigue reduciendo
    // muchísimo (comprobado: a una quinta parte) — el problema es solo con
    // datos ya comprimidos. Arreglo estándar: quedarse con la versión
    // comprimida SOLO si de verdad pesa menos que el original.
    return (_compressed.length < jsonStr.length) ? _compressed : jsonStr;
  } catch(e) { return jsonStr; } // fallback: sin comprimir
}

async function _czDecompress(str) {
  if (!str || !str.startsWith(_CZ_PFX)) return str;
  // Decodificar base64 → Uint8Array (chunks de 32768 chars, múltiplos de 4)
  const b64 = str.slice(_CZ_PFX.length);
  // Intentar decodificar base64 completo de una vez primero
  // Si falla (base64 corrupto por chunks), intentar chunk a chunk
  let bytes = null;
  try {
    // Intentar atob completo con padding
    const rem0 = b64.length % 4;
    const padded0 = rem0 ? b64 + '===='.slice(rem0) : b64;
    const bin0 = atob(padded0);
    bytes = new Uint8Array(bin0.length);
    for (let j = 0; j < bin0.length; j++) bytes[j] = bin0.charCodeAt(j);
  } catch(e) {
    // Fallback: chunk a chunk ignorando chunks inválidos
    const CHUNK = 4;  // múltiplo de 4 mínimo
    const parts = [];
    let byteLen = 0;
    for (let i = 0; i < b64.length; i += CHUNK) {
      const slice = b64.slice(i, Math.min(i + CHUNK, b64.length));
      if (slice.length < 4) continue;
      try {
        const bin = atob(slice);
        const part = new Uint8Array(bin.length);
        for (let j = 0; j < bin.length; j++) part[j] = bin.charCodeAt(j);
        parts.push(part); byteLen += part.length;
      } catch(e2) { continue; }
    }
    if (!byteLen) return str;
    bytes = new Uint8Array(byteLen);
    let off2 = 0;
    for (const p of parts) { bytes.set(p, off2); off2 += p.length; }
  }
  // Usar pako si está disponible (más fiable en Android WebView)
  if (typeof pako !== 'undefined') {
    try {
      const result = new TextDecoder().decode(pako.inflate(bytes));
      if (result && result.length > 0) return result;
    } catch(e) {}
  }
  // Fallback: DecompressionStream nativo
  if (typeof DecompressionStream === 'undefined') return str;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = ds.readable.getReader();
    let done, value;
    while (!({ done, value } = await reader.read(), done)) chunks.push(value);
    const total = chunks.reduce((a,c)=>a+c.length,0);
    const merged = new Uint8Array(total);
    let off=0; for(const c of chunks){merged.set(c,off);off+=c.length;}
    return new TextDecoder().decode(merged);
  } catch(e) { return str; }
}

// ── Pool de concurrencia limitada ("promise pool") ─────────────────────────
// Patrón estándar para paralelizar tareas async sin fan-out ilimitado:
// ejecuta como mucho `limit` tareas a la vez, encadenando la siguiente en
// cuanto una termina. Se usa para descargas/subidas de red donde secuencial
// (una a una) es demasiado lento pero lanzar todo a la vez arriesga saturar
// memoria/ancho de banda en Android con obras pesadas (muchas imágenes/GIFs/
// APNG grandes a la vez).
async function _sbPoolMap(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function runNext() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  const runners = [];
  const n = Math.max(1, Math.min(limit, items.length));
  for (let k = 0; k < n; k++) runners.push(runNext());
  await Promise.all(runners);
  return results;
}

// ══════════════════════════════════════════════════════════════════════════
// LIBRO DE EGRESS (v42.27)
//
// El 28-oct-2026 Supabase (plan Free) restringió el proyecto por superar la cuota de egress (6,06 GB de 5 GB). Hasta ahora el
// reparto de ese gasto estaba solo DEDUCIDO leyendo el código; este libro lo MIDE: cada respuesta que se lee de la nube apunta
// cuántos bytes trajo, por tipo de petición (panel_layers, biblioteca, works…) y por día, en el propio dispositivo
// (localStorage, sin enviar nada a ningún sitio). Lo enseña el pie de «Mis obras» («Datos de la nube»). Cuenta lo que ve ESTE
// dispositivo (la app y el lector comparten el libro); los bytes son los del texto recibido ya descomprimido, así que son una
// cota por arriba de lo que cuenta Supabase en la red. Lo de R2 (animaciones, portadas) se apunta aparte: no es egress de Supabase.
// Se escribe agrupando (cada ~4 s y al irse) y mezclando con lo que haya guardado, para que dos pestañas no se pisen.
//
// v42.54 (petición de Alberto: «no quiero que vaya acumulando datos infinitamente»): el libro SOLO anota en los dispositivos con el diagnóstico
// activado (Administración → Diagnóstico, js/diag.js). Apagado de serie: note() no hace nada, no se guarda ni se pide nada, y al arrancar
// js/diag.js borra el cx_egress_v1 que dejaran las versiones anteriores. El botón «📊 Consumo de datos» de «Mis obras» tampoco se ve.
// ══════════════════════════════════════════════════════════════════════════
const EgressLedger = (() => {
  const KEY = 'cx_egress_v1', KEEP_DAYS = 21;
  const diagOn = () => !!(typeof window !== 'undefined' && window.CxDiag && window.CxDiag.on());
  let pend = {}, timer = 0;
  const pad = n => (n < 10 ? '0' : '') + n;
  const dayOf = (t) => { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function kindOf(url) {
    const u = String(url || '');
    const m = u.match(/supabase\.co\/rest\/v1\/([a-z_]+(?:\/[a-z_]+)?)/i);
    if (m) return m[1].toLowerCase();
    if (/supabase\.co\/storage\//i.test(u)) return 'storage';
    if (/supabase\.co\/auth\//i.test(u)) return 'auth';
    if (/supabase\.co/i.test(u)) return 'supabase';
    if (/workers\.dev|r2\.dev|cloudflarestorage/i.test(u)) return 'r2';
    return 'otros';
  }
  const isSupabase = k => k !== 'r2' && k !== 'otros';
  function read() {
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object' && o.d && typeof o.d === 'object') return o; } catch (_) {}
    return { d: {} };
  }
  function flush() {
    clearTimeout(timer); timer = 0;
    const p = pend; pend = {};
    if (!diagOn() || !Object.keys(p).length) return;
    try {
      const o = read();
      for (const day in p) {
        const dst = o.d[day] || (o.d[day] = {});
        for (const src in p[day]) {
          const s = dst[src] || (dst[src] = {});
          for (const k in p[day][src]) { const a = s[k] || (s[k] = [0, 0]); a[0] += p[day][src][k][0]; a[1] += p[day][src][k][1]; }
        }
      }
      const keep = Object.keys(o.d).sort().slice(-KEEP_DAYS);
      for (const day in o.d) if (keep.indexOf(day) < 0) delete o.d[day];
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (_) {}
  }
  // src: 'app' (la aplicación) o 'rd' (el lector). bytes: tamaño del cuerpo recibido.
  function note(url, bytes, src) {
    if (!diagOn()) return;   // v42.54: diagnóstico apagado en este dispositivo → no se anota nada
    try {
      const b = +bytes; if (!(b >= 0)) return;
      const day = dayOf(), s = src || 'app', k = kindOf(url);
      const a = ((pend[day] || (pend[day] = {}))[s] || (pend[day][s] = {}))[k] || (pend[day][s][k] = [0, 0]);
      a[0]++; a[1] += b;
      if (!timer) timer = setTimeout(flush, 4000);
    } catch (_) {}
  }
  const fmt = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : (b >= 1024 ? Math.round(b / 1024) + ' kB' : b + ' B');
  // Resumen por día: { day, supa: bytes, supaN, r2: bytes, kinds: {kind: [n, bytes]}, src: {app: bytes, rd: bytes} } (días más recientes primero).
  function days() {
    flush();
    const o = read(), out = [];
    Object.keys(o.d).sort().reverse().forEach(day => {
      const r = { day, supa: 0, supaN: 0, r2: 0, kinds: {}, src: {} };
      for (const s in o.d[day]) for (const k in o.d[day][s]) {
        const [n, b] = o.d[day][s][k];
        const t = r.kinds[k] || (r.kinds[k] = [0, 0]); t[0] += n; t[1] += b;
        if (isSupabase(k)) { r.supa += b; r.supaN += n; r.src[s] = (r.src[s] || 0) + b; } else if (k === 'r2') r.r2 += b;
      }
      out.push(r);
    });
    return out;
  }
  function reset() { pend = {}; clearTimeout(timer); timer = 0; try { localStorage.removeItem(KEY); } catch (_) {} }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    if (window.CxDiag) window.CxDiag.onOff(reset);   // v42.54: al apagar/borrar el diagnóstico se vacía también lo pendiente de escribir
  }
  return { note, flush, days, reset, fmt, kindOf, isSupabase };
})();
if (typeof window !== 'undefined') window.EgressLedger = EgressLedger;

// ── Progreso real de descarga para el contador bloqueante (v41.69) ──────────
// El contador de «Abriendo obra…» (utils.js, _cxLoadOverlay*) da la carga por colgada tras 25 s SIN progreso. Una
// descarga lenta pero constante no es un cuelgue: mientras el contador está en pantalla, los cuerpos de respuesta se
// leen por trozos (Streams API, el patrón estándar para medir progreso con fetch) y cada trozo que llega avisa de que
// sigue llegando información (_cxLoadOverlayPoke). Con el contador oculto se lee como siempre (text()/blob()): mismo
// resultado y mismo camino de siempre para los guardados y todo lo demás.
function _sbDlWatched(res) {
  return !!(res && res.body && typeof res.body.getReader === 'function' &&
            typeof _cxLoadOverlayActive === 'function' && _cxLoadOverlayActive());
}
async function _sbDlChunks(res) {
  const reader = res.body.getReader();
  const chunks = [];
  if (typeof _cxLoadOverlayPoke === 'function') _cxLoadOverlayPoke(); // ya han llegado las cabeceras
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
    if (typeof _cxLoadOverlayPoke === 'function') _cxLoadOverlayPoke();
  }
  return chunks;
}
async function _sbResText(res) {
  let out;
  if (!_sbDlWatched(res)) out = await res.text();
  else {
    const chunks = await _sbDlChunks(res);
    const dec = new TextDecoder('utf-8'); // quita el BOM inicial igual que Response.text()
    out = '';
    for (const c of chunks) out += dec.decode(c, { stream: true });
    out += dec.decode();
  }
  EgressLedger.note(res.url, out.length, 'app'); // v42.27: libro de egress
  return out;
}
async function _sbResBlob(res) {
  let blob;
  if (!_sbDlWatched(res)) blob = await res.blob();
  else {
    const chunks = await _sbDlChunks(res);
    blob = new Blob(chunks, { type: res.headers.get('content-type') || '' });
  }
  EgressLedger.note(res.url, blob.size, 'app'); // v42.27: libro de egress
  return blob;
}

const SupabaseClient = (() => {
  const BASE    = 'https://qqgsbyylaugsagbxsetc.supabase.co/rest/v1';
  const STORAGE = 'https://qqgsbyylaugsagbxsetc.supabase.co/storage/v1';
  const KEY     = 'sb_publishable_1bB9Y8TtvFjhP49kwLpZmA_nTVsE2Hd';
  // Worker de Cloudflare que media el acceso al bucket R2 "comxow-storage"
  // (jurisdicción EU). Migración Storage → R2, Etapa 3. Las subidas nuevas
  // van siempre aquí; STORAGE se mantiene solo para poder borrar/leer
  // contenido antiguo que aún no se ha migrado (ver Etapa 4 del plan).
  const WORKER = 'https://comxow-storage-worker.albertobicho.workers.dev';

  const hdrs = {
    'apikey':        KEY,
    'Authorization': `Bearer ${KEY}`,
    'Content-Type':  'application/json',
  };

  // Cabeceras con JWT del usuario autenticado (necesario para tablas con RLS estricto)
  function _hdrsUser() {
    try {
      const session = JSON.parse(localStorage.getItem('cs_session') || 'null');
      if (session && session.token) {
        return { 'apikey': KEY, 'Authorization': `Bearer ${session.token}`, 'Content-Type': 'application/json' };
      }
    } catch(e) {}
    return hdrs; // fallback a anon key
  }

  // Cabeceras para el Worker de Storage (Etapa 3 migración R2): solo necesita
  // Authorization con el JWT del usuario, que el propio Worker valida contra
  // /auth/v1/user de Supabase. Si no hay sesión, cae a la anon key, que el
  // Worker rechazará correctamente con 401 (comportamiento seguro por defecto).
  function _hdrsWorker() {
    return { 'Authorization': _hdrsUser().Authorization };
  }

  // Ejecuta un borrado de storage con refresco de token y un reintento.
  // Motivo: se detectó que _animDelete/_gifDelete no refrescaban el token de
  // sesión antes de borrar (a diferencia de las subidas, que sí lo hacen), y
  // el 401 resultante quedaba tragado en silencio por el catch(()=>{}) — la
  // causa confirmada de los huérfanos acumulados en Storage. Si tras el
  // reintento sigue fallando, se deja constancia en consola en vez de
  // desaparecer sin rastro.
  async function _deleteWithRetry(label, doDelete) {
    if (window._authTryRefresh) await window._authTryRefresh();
    try {
      let r = await doDelete();
      if (r && r.ok) return;
      if (window._authTryRefresh) await window._authTryRefresh();
      r = await doDelete();
      if (!r || !r.ok) {
        console.warn(`[storage] no se pudo borrar: ${label} (HTTP ${r && r.status})`);
      }
    } catch (e) {
      console.warn(`[storage] no se pudo borrar: ${label} (excepción)`, e);
    }
  }

  // v40.52 — Renovar el token ANTES de leer, como ya hacen _upsert/_patch/_delete. Con el token
  // caducado PostgREST responde 401 «JWT expired» AUNQUE los datos sean públicos: la portada
  // fallaba en su primera carga al abrir la app con la sesión caducada. Si el token es válido (o no
  // hay sesión) no cuesta nada: _authTryRefresh vuelve al instante. Tope de 6 s: si la renovación
  // se colgara, se lee igual con lo que haya (el 401 de siempre) en vez de colgar también la lectura.
  async function _ensureFreshToken() {
    if (!window._authTryRefresh) return;
    let t;
    try {
      await Promise.race([window._authTryRefresh(), new Promise(r => { t = setTimeout(r, 6000); })]);
    } catch(_) {}
    clearTimeout(t);
  }

  // ── REGISTRO DE LA ÚLTIMA SUBIDA A LA NUBE (v41.46) ─────────────────────────────────────
  // Solo MIDE (no cambia nada de lo que se envía): saveDraft() lo activa mientras dura y deja
  // el resumen en window._sbLastSave, que enseña el botón 🩺 del editor. Alberto reportó un
  // guardado en nube de 12 s con una sola hoja modificada: el tiempo se reparte entre CPU del
  // móvil, viajes de red y megas subidos, y cada uno se arregla de forma distinta — de ahí que
  // se registre cada petición (qué, cuánto tardó, cuántos bytes subió/bajó).
  let _rec = null;
  function _recBegin(kind) {
    _rec = { kind, t0: performance.now(), startedAt: new Date().toISOString(), reqs: [], marks: [], pages: [] };
    return _rec;
  }
  function _recMark(name) { if (_rec) _rec.marks.push([name, Math.round(performance.now() - _rec.t0)]); }
  function _recEnd(rec) {
    if (!rec) return;
    rec.total = Math.round(performance.now() - rec.t0);
    let up = 0, down = 0;
    rec.reqs.forEach(r => { up += r.up || 0; down += r.down || 0; });
    // «Solo red»: suma del tiempo en que había al menos una petición en vuelo (unión de intervalos).
    const iv = rec.reqs.map(r => [r.t0, r.t0 + r.ms]).sort((a, b) => a[0] - b[0]);
    let busy = 0, cs = -1, ce = -1;
    iv.forEach(([s, e]) => { if (s > ce) { if (ce > cs) busy += ce - cs; cs = s; ce = e; } else if (e > ce) ce = e; });
    if (ce > cs) busy += ce - cs;
    window._sbLastSave = {
      kind: rec.kind, startedAt: rec.startedAt, totalMs: rec.total, netBusyMs: Math.round(busy),
      requests: rec.reqs.length, upKB: Math.round(up / 1024), downKB: Math.round(down / 1024),
      layerSha: _layerShaOk === true ? 'activa' : (_layerShaOk === false ? 'no disponible (falta la función SQL layer_sha)' : 'sin probar'),
      marks: rec.marks, pages: rec.pages,
      ly: rec.ly ? Object.assign({}, rec.ly, { cap: _lyCap }) : null, // v42.44: resumen de las capas enviadas en trozos (ver _upsertLayerRows)
      xr: rec.xr ? Object.assign({}, rec.xr, { errs: (rec.xr.errs || []).slice() }) : null, // v42.45: resumen de las capas pesadas enviadas a R2 (ver _xrFlushRows)
      reqs: rec.reqs.slice().sort((a, b) => b.ms - a.ms).slice(0, 14).map(r => ({ tag: r.tag, t0: r.t0, ms: r.ms, up: r.up, down: r.down, status: r.status })),
    };
    if (_rec === rec) _rec = null;
  }
  // fetch con cronómetro: registra método+tabla, ms hasta recibir la cabecera, bytes subidos y (si
  // quien llama los lee) bajados. Si no hay registro activo se comporta exactamente como fetch.
  async function _rqFetch(tag, url, init, upBytes) {
    const rec = _rec; const t0 = performance.now();
    let res;
    try { res = await fetch(url, init); }
    catch (e) {
      if (rec) rec.reqs.push({ tag, t0: Math.round(t0 - rec.t0), ms: Math.round(performance.now() - t0), up: upBytes || 0, down: 0, status: 'ERR' });
      throw e;
    }
    if (rec) {
      const r1 = { tag, t0: Math.round(t0 - rec.t0), a: t0, ms: Math.round(performance.now() - t0), up: upBytes || 0, down: 0, status: res.status };
      rec.reqs.push(r1);
      try { res.__rec = r1; } catch(_) {}
    }
    return res;
  }
  // Lee el cuerpo de la respuesta y, si hay registro, anota los bytes bajados y el tiempo total
  // (hasta tener el cuerpo entero, no solo la cabecera).
  async function _rqText(res) {
    const txt = await _sbResText(res); // v41.69: con el contador de carga en pantalla, lee por trozos y avisa de progreso
    if (res.__rec) { res.__rec.down = txt.length; res.__rec.ms = Math.round(performance.now() - res.__rec.a); }
    return txt;
  }

  async function _get(path) {
    await _ensureFreshToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000); // 8s timeout
    try {
      // cache:'no-store' — nunca servir una respuesta guardada por el navegador.
      // Esta es la función genérica de lectura (works/panels/panel_layers/
      // biblioteca): si el navegador cacheara una fila desactualizada, el
      // editor (y su visor interno) podría cargar una obra con capas u
      // opciones "anim_url"/"gif_url" antiguas aunque ya se hubiera guardado
      // una versión más reciente en Supabase.
      const r = await _rqFetch('GET ' + path.split('?')[0], `${BASE}/${path}`, { headers: _hdrsUser(), signal: controller.signal, cache: 'no-store' }, 0);
      clearTimeout(timer);
      if (!r.ok) throw new Error(`GET ${path}: ${r.status} ${await r.text()}`);
      return JSON.parse(await _rqText(r));
    } catch(e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') throw new Error(`Timeout en GET ${path}`);
      throw e;
    }
  }

  // opts (opcional, v41.46):
  //   ret:'min'      → Prefer: return=minimal. PostgREST NO devuelve las filas escritas. Hasta ahora
  //                    todo se pedía con return=representation: Supabase devolvía de vuelta, byte a
  //                    byte, lo mismo que se acababa de subir (1,4 MB de ida y 1,4 MB de vuelta para
  //                    una hoja con tres imágenes) y luego se parseaba ese JSON para nada, porque
  //                    quien llama a _upsert('panel_layers'/'panel_texts') nunca usaba el resultado.
  //   select:'id'    → return=representation pero solo con esa(s) columna(s).
  // Sin opts se comporta exactamente como antes.
  async function _upsert(table, data, opts) {
    opts = opts || {};
    if (window._authTryRefresh) await window._authTryRefresh();
    const _min = opts.ret === 'min';
    const _body = JSON.stringify(data);
    const r = await _rqFetch('POST ' + table, `${BASE}/${table}${opts.select ? '?select=' + opts.select : ''}`, {
      method:  'POST',
      headers: { ..._hdrsUser(), 'Prefer': 'resolution=merge-duplicates,return=' + (_min ? 'minimal' : 'representation') },
      body:    _body,
    }, _body.length);
    if (!r.ok) throw new Error(`UPSERT ${table}: ${r.status} ${await r.text()}`);
    if (_min) return null;
    return JSON.parse(await _rqText(r));
  }

  // opts.returning:'col1,col2' (v41.46) → pide que PostgREST devuelva las filas borradas (solo esas
  // columnas) en la MISMA petición: así se sabe qué archivos del bucket dejan de estar referenciados
  // sin un GET previo (un viaje de red menos por hoja). Sin opts devuelve undefined, como siempre.
  async function _delete(table, filter, opts) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const _ret = opts && opts.returning;
    const r = await _rqFetch('DELETE ' + table, `${BASE}/${table}?${filter}${_ret ? '&select=' + _ret : ''}`, {
      method: 'DELETE',
      headers: _ret ? { ..._hdrsUser(), 'Prefer': 'return=representation' } : _hdrsUser(),
    }, 0);
    if (!r.ok) throw new Error(`DELETE ${table}: ${r.status} ${await r.text()}`);
    if (!_ret) return;
    const _txt = await _rqText(r);
    return _txt ? JSON.parse(_txt) : [];
  }

  async function _patch(table, filter, data) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const _body = JSON.stringify(data);
    const r = await _rqFetch('PATCH ' + table, `${BASE}/${table}?${filter}`, {
      method:  'PATCH',
      headers: { ..._hdrsUser(), 'Prefer': 'return=minimal' },
      body:    _body,
    }, _body.length);
    if (!r.ok) throw new Error(`PATCH ${table}: ${r.status}`);
  }

  // ── STORAGE: GIFs en bucket 'gifs' ────────────────────────────────────────
  // Mini IDB propio para leer GIFs — mismo DB que editor.js (cxGifs)
  function _sbGifIdbLoad(key) {
    // Usar la función cacheada del editor si está disponible (evita doble conexión a cxGifs)
    if (window._gifIdbLoad) return window._gifIdbLoad(key).catch(() => null);
    return new Promise((res) => {
      const req = indexedDB.open('cxGifs', 1);
      req.onsuccess = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('gifs')) { res(null); return; }
        const r = db.transaction('gifs').objectStore('gifs').get(key);
        r.onsuccess = e2 => res(e2.target.result || null);
        r.onerror   = () => res(null);
      };
      req.onerror = () => res(null);
    });
  }

  // ── STORAGE: APNGs animados en bucket 'anims' — patrón idéntico al de GIFs ──
  // IDB cacheado (misma conexión para toda la sesión — evita conflictos de apertura múltiple)
  let _animDb = null;
  function _animIdbOpen() {
    if (_animDb) {
      if (_animDb.objectStoreNames.contains('anims')) return Promise.resolve(_animDb);
      try { _animDb.close(); } catch(_) {}
      _animDb = null;
    }
    return new Promise((res, rej) => {
      const req = indexedDB.open('cxAnims', 1);
      req.onupgradeneeded = e => e.target.result.createObjectStore('anims');
      req.onsuccess = e => {
        _animDb = e.target.result;
        _animDb.onversionchange = () => { _animDb.close(); _animDb = null; };
        _animDb.onclose        = () => { _animDb = null; };
        res(_animDb);
      };
      req.onerror = e => rej(e.target.error);
    });
  }
  // Guarda dataUrl PNG (APNG completo) en IDB por animKey
  function _sbAnimIdbSave(key, dataUrl) {
    return _animIdbOpen().then(db => new Promise((res, rej) => {
      const tx = db.transaction('anims', 'readwrite');
      tx.objectStore('anims').put(dataUrl, key);
      tx.oncomplete = () => res();
      tx.onerror    = e => rej(e.target.error);
    }));
  }
  // Lee dataUrl PNG (APNG completo) de IDB por animKey
  function _sbAnimIdbLoad(key) {
    return _animIdbOpen().then(db => new Promise((res, rej) => {
      const r = db.transaction('anims').objectStore('anims').get(key);
      r.onsuccess = e => res(e.target.result || null);
      r.onerror   = e => rej(e.target.error);
    }));
  }
  // Exponer para que editor.js pueda guardar el APNG completo en IDB al importar
  window._sbAnimIdbSave = _sbAnimIdbSave;
  window._sbAnimIdbLoad = _sbAnimIdbLoad;

  // Reconstruye un APNG desde array de PNG dataUrls individuales usando UPNG.
  // holds (opcional): array de pausas por frame en ms (window._gcpFrameHolds /
  // la._gcpFrameHolds) — si existe un valor para un índice, se usa en vez del
  // delay uniforme. Mismo criterio que _gcpDownloadApng en editor.js.
  async function _buildApngFromFrames(frameUrls, delayMs, holds) {
    if (typeof UPNG === 'undefined' || !window.ApngDecoder || !frameUrls || !frameUrls.length) return null;
    try {
      const result = await window.ApngDecoder.decodeFrameArray(frameUrls, delayMs || 100);
      const dels = (holds && holds.length)
        ? Array.from({length: result.frames.length}, (_, fi) => holds[fi] || delayMs || 100)
        : new Array(result.frames.length).fill(delayMs || 100);
      const bufs = result.frames.map(f => f.imageData.data.buffer);
      const apngBuf = UPNG.encode(bufs, result.width, result.height, 0, dels, true);
      const blob = new Blob([apngBuf], {type: 'image/png'});
      return new Promise(res => {
        const fr = new FileReader();
        fr.onload = e => res(e.target.result);
        fr.onerror = () => res(null);
        fr.readAsDataURL(blob);
      });
    } catch(e) { return null; }
  }

  // v42.85 — CUOTA DE ALMACENAMIENTO ONLINE POR CUENTA (ver js/quota.js). Cuando una subida no cabe, el Worker responde 507 con
  // {error:'quota_exceeded', reason:'storage'|'daily', used, quota}. Aquí se convierte en un error marcado (cxQuota) que NO se reintenta,
  // NO cuenta para el cortacircuitos de R2 y NO se traga: los sitios que antes hacían «si la subida falla, sigo sin el archivo» o «guardo
  // el texto en la base como siempre» lo relanzan, porque eso saltaría la cuota por la puerta de atrás. El guardado se para y el editor
  // enseña la ventana de aviso (Quota.showExceeded).
  async function _sbQuotaFrom(r) {
    let info = {};
    try { info = JSON.parse(await r.text()) || {}; } catch (_) {}
    return Object.assign(new Error('Cuota de almacenamiento online superada'), { cxQuota: true, reason: info.reason || 'storage', used: info.used, quota: info.quota });
  }

  // Sube un dataUrl APNG al Worker de Storage (bucket R2 'comxow-storage', prefijo 'anims/')
  async function _animUpload(animKey, dataUrl) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const u8  = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const blob = new Blob([u8], { type: 'image/png' });
    const path = animKey + '.png';
    const r = await _rqFetch('PUT anim', `${WORKER}/anims/${path}`, {
      method:  'PUT',
      headers: { ..._hdrsWorker(), 'Content-Type': 'image/png' },
      body:    blob,
    }, blob.size);
    if (r.status === 507) throw await _sbQuotaFrom(r);
    if (!r.ok) throw new Error(`animUpload: ${r.status} ${await r.text()}`);
    return `${WORKER}/anims/${path}`;
  }
  // _animDownload definida más abajo
  // Borra un APNG por su URL pública. Soporta tanto URLs nuevas (Worker/R2)
  // como antiguas (Supabase Storage) mientras quede contenido sin migrar
  // — ver Etapa 4 del plan de migración a R2.
  async function _animDelete(animUrl) {
    if (!animUrl) return;
    if (animUrl.startsWith(STORAGE)) {
      const path = animUrl.replace(`${STORAGE}/object/public/anims/`, '');
      await _deleteWithRetry(animUrl, () => _rqFetch('DEL anim', `${STORAGE}/object/anims/${path}`, {
        method: 'DELETE', headers: _hdrsUser(),
      }, 0));
      return;
    }
    const path = animUrl.replace(`${WORKER}/anims/`, '');
    await _deleteWithRetry(animUrl, () => _rqFetch('DEL anim', `${WORKER}/anims/${path}`, {
      method: 'DELETE', headers: _hdrsWorker(),
    }, 0));
  }

  // Sube un dataUrl GIF al Worker de Storage (bucket R2, prefijo 'gifs/') y devuelve la URL pública
  async function _gifUpload(gifKey, dataUrl) {
    if (window._authTryRefresh) await window._authTryRefresh();
    // dataUrl → Blob binario (sin fetch, compatible con todos los navegadores)
    const b64  = dataUrl.split(',')[1];
    const bin  = atob(b64);
    const u8   = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const blob = new Blob([u8], { type: 'image/gif' });
    const path = gifKey + '.gif';
    const r = await _rqFetch('PUT gif', `${WORKER}/gifs/${path}`, {
      method:  'PUT',
      headers: { ..._hdrsWorker(), 'Content-Type': 'image/gif' },
      body:    blob,
    }, blob.size);
    if (r.status === 507) throw await _sbQuotaFrom(r);
    if (!r.ok) throw new Error(`GIF upload: ${r.status} ${await r.text()}`);
    return `${WORKER}/gifs/${path}`;
  }

  // Sube el thumbnail de la primera hoja al Worker de Storage (bucket R2, prefijo 'covers/') como JPEG
  // Devuelve la URL pública o null si falla
  async function _thumbUpload(supabaseId, dataUrl) {
    if (!dataUrl || !supabaseId) return null;
    try {
      if (window._authTryRefresh) await window._authTryRefresh();
      // Convertir dataUrl a JPEG si no lo es ya
      let jpegUrl = dataUrl;
      if (!dataUrl.startsWith('data:image/jpeg')) {
        const _cvs = document.createElement('canvas');
        const _img = await new Promise((res, rej) => {
          const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl;
        });
        _cvs.width = _img.naturalWidth; _cvs.height = _img.naturalHeight;
        _cvs.getContext('2d').drawImage(_img, 0, 0);
        jpegUrl = _cvs.toDataURL('image/jpeg', 0.82);
      }
      const b64  = jpegUrl.split(',')[1];
      const bin  = atob(b64);
      const u8   = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const blob = new Blob([u8], { type: 'image/jpeg' });
      const path = 'thumb_' + supabaseId + '.jpg';
      const r = await _rqFetch('PUT cover', `${WORKER}/covers/${path}`, {
        method:  'PUT',
        headers: { ..._hdrsWorker(), 'Content-Type': 'image/jpeg' },
        body:    blob,
      }, blob.size);
      if (!r.ok) return null;
      return `${WORKER}/covers/${path}`;
    } catch(_e) { return null; }
  }

  // Borra la miniatura de portada de una obra por su URL pública. No hay ruta
  // antigua de Supabase que soportar aquí: works.cover_url nunca llegó a
  // apuntar a Supabase (se comprobó explícitamente antes de borrar sus
  // buckets). Sirve tanto para portadas nuevas (prefijo 'covers/') como para
  // las creadas antes de separar el prefijo (aún bajo 'gifs/thumb_*').
  async function _coverDelete(coverUrl) {
    if (!coverUrl || !coverUrl.startsWith(`${WORKER}/`)) return;
    const key = coverUrl.replace(`${WORKER}/`, '');
    await _deleteWithRetry(coverUrl, () => fetch(`${WORKER}/${key}`, {
      method: 'DELETE', headers: _hdrsWorker(),
    }));
  }

  // Borra un GIF por su URL pública. Soporta tanto URLs nuevas (Worker/R2)
  // como antiguas (Supabase Storage) mientras quede contenido sin migrar.
  async function _gifDelete(gifUrl) {
    if (!gifUrl) return;
    if (gifUrl.startsWith(STORAGE)) {
      const path = gifUrl.replace(`${STORAGE}/object/public/gifs/`, '');
      await _deleteWithRetry(gifUrl, () => _rqFetch('DEL gif', `${STORAGE}/object/gifs/${path}`, {
        method:  'DELETE',
        headers: _hdrsUser(),
      }, 0));
      return;
    }
    const path = gifUrl.replace(`${WORKER}/gifs/`, '');
    await _deleteWithRetry(gifUrl, () => _rqFetch('DEL gif', `${WORKER}/gifs/${path}`, {
      method:  'DELETE',
      headers: _hdrsWorker(),
    }, 0));
  }

  // v42.83 — Dos capas pueden compartir el MISMO archivo GIF: pegar, duplicar un objeto o duplicar una hoja conservan la clave del GIF,
  // y esa clave es el nombre del archivo en la nube (gifs/<clave>.gif). Antes, al quitar UNA de las dos (o borrar una de las obras) se
  // borraba el archivo y la otra se quedaba sin GIF en la nube —y en el lector— sin ningún aviso. Ahora el archivo solo se borra
  // cuando nadie más lo usa. Se comparte el archivo a propósito (copiar un GIF no debe multiplicar los archivos del almacén).
  //   · keepUrls: direcciones que el contenido ACTUAL de esta misma obra sigue citando (sale del propio editor, no de la base: así
  //     da igual en qué punto esté cada hoja de un guardado por hojas, que van de tres en tres: la fila de una hoja que se está
  //     rehaciendo puede no existir un instante).
  //   · la base: capas de OTRAS obras, y hojas de esta que no se están tocando. ownPanelIds = las hojas de esta obra que están a
  //     punto de desaparecer o rehacerse entera (borrar la obra, ruta completa): sus filas no cuentan como «otra capa».
  //   · si no se puede preguntar a la base, el archivo se queda: uno de más solo ocupa sitio, uno de menos deja una obra rota.
  async function _gifInUse(gifUrl, keepUrls, ownPanelIds) {
    if (keepUrls && keepUrls.has(gifUrl)) return true;
    try {
      const rows = await _get(`panel_layers?gif_url=eq.${encodeURIComponent(gifUrl)}&select=panel_id&limit=200`);
      if (!Array.isArray(rows)) return true;
      const own = new Set(ownPanelIds || []);
      return rows.length >= 200 || rows.some(r => r && !own.has(r.panel_id));
    } catch (e) {
      console.warn('[storage] no se pudo comprobar si otra capa usa el GIF; no se borra:', gifUrl, e && e.message);
      return true;
    }
  }
  async function _gifDeleteIfUnused(gifUrl, keepUrls, ownPanelIds) {
    if (!gifUrl) return;
    if (await _gifInUse(gifUrl, keepUrls, ownPanelIds)) return;
    await _gifDelete(gifUrl);
  }
  // Direcciones (las mismas que devuelve _gifUpload) de los GIF que citan las capas de estas hojas del editor.
  function _gifUrlsOf(edPages) {
    const urls = new Set();
    (edPages || []).forEach(pg => ((pg && pg.layers) || []).forEach(l => {
      if (l && l.type === 'gif' && l.gifKey) urls.add(`${WORKER}/gifs/${l.gifKey}.gif`);
    }));
    return urls;
  }

  // _animUpload antigua eliminada — usar la nueva (blob PNG con .png)

  // Descarga APNG del bucket 'anims' y devuelve dataUrl PNG — patrón idéntico al GIF
  async function _animDownload(animUrl) {
    if (!animUrl) return null;
    // cache:'no-store' — el binario de una animación editada puede subirse
    // con una URL previamente vista por el navegador (p.ej. reintentos o
    // biblioteca); no arriesgarse a servir una copia antigua desde caché.
    const r = await fetch(animUrl, { cache: 'no-store' });
    if (!r.ok) return null;
    const blob = await _sbResBlob(r); // v41.69: ver _sbResBlob (progreso para el contador de carga)
    return new Promise(res => {
      const reader = new FileReader();
      reader.onload = e => res(e.target.result);
      reader.onerror = () => res(null);
      reader.readAsDataURL(blob);
    });
  }


  // v41.46 — Semáforo global para las operaciones PESADAS con binarios (cargar el GIF/APNG de IndexedDB,
  // construir un APNG con UPNG y subirlo): como mucho 3 a la vez en TODA la subida, sumando todas las
  // hojas en curso. La subida de hojas ya va de 3 en 3 (_sbPoolMap) y ahora además las capas de cada
  // hoja se preparan en paralelo; sin este tope, 3 hojas × varias animaciones cada una podían acabar
  // con decenas de APNG en memoria a la vez en un móvil (el mismo motivo por el que el pool de
  // hojas se limitó a 3). Antes las animaciones de una hoja se subían de una en una.
  let _binActive = 0;
  const _binWait = [];
  function _binRun(fn) {
    return new Promise((resolve, reject) => {
      const go = () => {
        _binActive++;
        Promise.resolve().then(fn).then(resolve, reject).finally(() => {
          _binActive--;
          const next = _binWait.shift();
          if (next) next();
        });
      };
      if (_binActive < 3) go(); else _binWait.push(go);
    });
  }

  // ══════════════════════════════════════════════════════════════════════════════════════════════════════════
  // CAPAS PESADAS EN R2, POR CONTENIDO (v42.45)
  //
  // Por qué: una capa con imagen (tinta HD, dibujos, pegados) es un layer_data de megas en base64 dentro de Supabase. Eso gasta
  // egress cada vez que alguien lee la obra o la abre para editar, y obliga a escribir megas en la base al guardar (el error 57014
  // de la v42.44). R2 no cobra la salida de datos.
  // Cómo (técnica estándar de almacenamiento por contenido: Git LFS, Docker, Figma): el texto de la capa se guarda en R2 con el
  // nombre = su SHA-256 (ruta /blobs/<sha> del Worker comxow-storage-worker de Cloudflare) y en layer_data queda SOLO la referencia
  // «r2:<sha>:<bytes>» (~75 caracteres). Un archivo así NUNCA cambia: se cachea un año, subirlo dos veces es inocuo y para saber si
  // ya está basta preguntar por el hash. La columna layer_sha de la base (SHA-256 de layer_data) sigue valiendo para la subida
  // diferencial: una capa idéntica produce la misma referencia.
  //   · LEER (siempre activo): «Editar» y el lector resuelven la referencia bajando el archivo de R2. Si no se puede bajar, la
  //     descarga FALLA: jamás se omite la capa en silencio (un guardado posterior la habría borrado de la nube).
  //   · ESCRIBIR (ACTIVADO DE SERIE en todos los dispositivos desde la v42.49; el panel de administración puede apagarlo en uno):
  //     _buildLayerRow marca la fila con la referencia y _xrFlushRows sube el archivo ANTES de escribir la fila. Si R2 no responde,
  //     esa capa se guarda en la base como hasta ahora: guardar nunca falla por culpa de R2. Y si R2 se cae, el CORTACIRCUITOS
  //     (_xrBrk, más abajo) pausa la escritura en R2 unos minutos para que guardar no se quede esperando capa tras capa.
  // ══════════════════════════════════════════════════════════════════════════════════════════════════════════
  const _XR_MIN   = 32 * 1024;       // desde cuántos caracteres de layer_data una capa va a R2 (con la escritura activada)
  const _XR_FLAG  = 'cx_xr_write';   // localStorage: '0' = ESTE dispositivo NO guarda las capas pesadas en R2; ausente (o '1' de la v42.45-48) = SÍ (leerlas va siempre)
  const _XR_RE    = /^r2:([0-9a-f]{64}):(\d+)$/;
  const _XR_PAR   = 2;               // subidas a R2 a la vez, entre todas las hojas
  const _XR_TRIES = 4;
  const _xrUrl    = sha => `${WORKER}/blobs/${sha}`;
  let _xrActive = 0;
  const _xrWait  = [];
  // v42.88: lo que esta sesión sabe que hay en R2 caduca (1 hora). La limpieza de huérfanos (panel de administración) borra de R2 los archivos que llevan
  // 7 días sin citar ninguna obra; una pestaña abierta durante días no puede seguir creyendo que un archivo está en R2 y citarlo sin preguntar.
  const _XR_KNOWN_MS = 3600000;
  const _xrKnown = new Map();        // huella → cuándo se vio en R2 (esta sesión): dentro de la hora no se vuelve a preguntar por ella
  function _xrIsKnown(sha) {
    const t = _xrKnown.get(sha);
    if (t === undefined) return false;
    if (Date.now() - t > _XR_KNOWN_MS) { _xrKnown.delete(sha); return false; }
    return true;
  }
  const _xrMeta  = new WeakMap();    // fila → { text, sha, len, done }: la fila lleva la referencia; aquí queda el texto hasta subirlo
  let _xrSt = null;                  // contadores de la subida en curso (los enseña el 🩺 del editor)

  function _xrIsRef(s) { return typeof s === 'string' && s.length < 100 && s.charCodeAt(0) === 114 && _XR_RE.test(s); }
  // Tamaño REAL (caracteres de texto) de la capa de una fila, aunque su layer_data sea ahora solo la referencia (para el 🩺 y los recuentos).
  function _xrRowLen(r) { const m = _xrMeta.get(r); return m ? m.len : ((r && typeof r.layer_data === 'string') ? r.layer_data.length : 0); }
  // ¿Está el interruptor de ESTE dispositivo en «guardar en R2»? De serie sí (v42.49). Solo se apaga a mano, desde la pestaña «R2» del panel de
  // administración, y eso queda en localStorage como '0'. Si localStorage no se puede leer (navegador con el almacenamiento bloqueado) vale lo de serie.
  function _xrSwitchOn() {
    try {
      if (window._sbXrForce === true) return true;   // _sbXrForce: solo para las pruebas automáticas
      if (window._sbXrForce === false) return false;
      return localStorage.getItem(_XR_FLAG) !== '0';
    } catch (_) { return true; }
  }
  function _xrSetWrite(on) { try { if (on) localStorage.removeItem(_XR_FLAG); else localStorage.setItem(_XR_FLAG, '0'); } catch (_) {} }

  // ── CORTACIRCUITOS (v42.49) ──────────────────────────────────────────────────────────────────────────────────
  // Con la escritura en R2 activada de serie en todos los dispositivos, una caída de R2 o del Worker no puede hacer que cada guardado espere capa
  // tras capa a que se agoten los reintentos (hasta ~2 min por capa). Es el patrón estándar «circuit breaker»: tras _XR_BRK_N intentos de subida
  // fallidos SEGUIDOS (de cualquier capa; un PUT correcto lo pone a cero) se PAUSA la escritura en R2: las capas pesadas se guardan en la base como
  // antes de existir R2 (_layerDelta reconoce las que ya son referencia y no las toca). Pasada la pausa se prueba otra vez («semiabierto»): un
  // fallo la vuelve a abrir al instante, un éxito la cierra. Un rechazo del Worker que repetir no arregla (403, 404, 405…) abre la pausa larga de
  // golpe; los que son culpa de UNA sola capa (400 hash, 411, 413 demasiado grande) no cuentan. El estado vive en memoria (recargar la página lo
  // reinicia) y lo enseñan la pestaña «R2» del panel de administración y el 🩺 del editor. Leer capas de R2 NO pasa por aquí.
  const _XR_BRK_N    = 3;                // intentos fallidos seguidos que abren la pausa
  const _XR_BRK_SOFT = 3 * 60 * 1000;    // pausa por fallos de red o de servidor (5xx, tiempo agotado, 429, sesión…)
  const _XR_BRK_HARD = 10 * 60 * 1000;   // pausa por un rechazo del Worker que repetir no arregla
  const _xrBrk = { fails: 0, until: 0, kind: '', why: '', opened: 0, lastAt: 0 };
  function _xrBrkOpen() { return _xrBrk.until > Date.now(); }
  function _xrBrkFail(err, hard) {
    _xrBrk.fails++; _xrBrk.lastAt = Date.now();
    _xrBrk.why = String((err && err.message) || err || 'error').slice(0, 120);
    if (hard || _xrBrk.fails >= _XR_BRK_N) {
      const was = _xrBrkOpen();
      _xrBrk.until = Date.now() + (hard ? _XR_BRK_HARD : _XR_BRK_SOFT);
      _xrBrk.kind = hard ? 'hard' : 'soft';
      if (!was) { _xrBrk.opened++; console.warn('[R2] cortacircuitos ABIERTO (' + _xrBrk.kind + '): las capas pesadas se guardan en la base unos minutos —', _xrBrk.why); }
    }
  }
  function _xrBrkOk() { _xrBrk.fails = 0; _xrBrk.until = 0; _xrBrk.kind = ''; }
  function _xrPaused() { return Object.assign(new Error('R2 en pausa tras fallos seguidos' + (_xrBrk.why ? ' (' + _xrBrk.why + ')' : '')), { _xrBrk: true }); }
  // Estado para la pestaña «R2» y el 🩺 (open = la escritura está en pausa AHORA; until = ms epoch en que se vuelve a probar).
  function _xrState() {
    const open = _xrBrkOpen();
    return { switchOn: _xrSwitchOn(), open, until: open ? _xrBrk.until : 0, kind: open ? _xrBrk.kind : '', fails: _xrBrk.fails,
      why: (open || _xrBrk.fails) ? _xrBrk.why : '', opened: _xrBrk.opened, lastAt: _xrBrk.lastAt };
  }
  function _xrBreakerReset() { _xrBrkOk(); _xrBrk.why = ''; }
  // ¿Se guardan AHORA las capas pesadas en R2 desde este dispositivo? Interruptor encendido (de serie) y cortacircuitos cerrado.
  function _xrWriteOn() { return _xrSwitchOn() && !_xrBrkOpen(); }

  function _xrBegin() {
    _xrSt = { on: _xrWriteOn(), sw: _xrSwitchOn(), brk: _xrBrkOpen(), min: _XR_MIN, n: 0, put: 0, have: 0, fail: 0, paused: 0, putKB: 0, ms: 0, errs: [] };
    if (_rec) _rec.xr = _xrSt;
  }
  function _xrAcquire() { if (_xrActive < _XR_PAR) { _xrActive++; return Promise.resolve(); } return new Promise(r => _xrWait.push(r)); }
  function _xrRelease() { const n = _xrWait.shift(); if (n) n(); else _xrActive--; }
  async function _sha256HexBytes(u8) {
    try {
      if (!_shaCapable()) return null;
      const b = new Uint8Array(await crypto.subtle.digest('SHA-256', u8));
      let h = '';
      for (let i = 0; i < b.length; i++) h += (b[i] < 16 ? '0' : '') + b[i].toString(16);
      return h;
    } catch (_) { return null; }
  }
  // fetch con tope de tiempo (una subida de megas por una red móvil mala no debe quedarse colgada para siempre)
  async function _xrFetch(tag, url, init, up, ms) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), ms);
    try { return await _rqFetch(tag, url, Object.assign({ signal: ctl.signal }, init), up); }
    finally { clearTimeout(tm); }
  }
  const _xrBackoff = n => Math.min(6000, 800 * Math.pow(2, n - 1)) + Math.floor(Math.random() * 300);

  // Marca la fila de una capa pesada: layer_data pasa a ser la referencia y el texto original queda aparte hasta subirlo.
  async function _xrMark(row) {
    const ld = row && row.layer_data;
    if (typeof ld !== 'string' || ld.length < _XR_MIN || !_xrWriteOn()) return row;
    try {
      const u8 = new TextEncoder().encode(ld);
      const sha = await _sha256HexBytes(u8);
      if (!sha) return row;                                  // sin crypto.subtle (http): modo de siempre
      _xrMeta.set(row, { text: ld, sha, len: u8.length, done: false });
      row.layer_data = 'r2:' + sha + ':' + u8.length;
    } catch (_) {}
    return row;
  }
  // Se asegura de que el archivo esté en R2: 'known' (ya visto en esta sesión), 'have' (R2 ya lo tenía) o 'put' (subido ahora).
  // v42.49: con el cortacircuitos abierto lanza al instante (_xrBrk) y cada intento fallido lo acerca a abrirse (ver «CORTACIRCUITOS»).
  async function _xrEnsure(sha, text, fresh) {
    if (!fresh && _xrIsKnown(sha)) return 'known';       // fresh (v42.50, restaurar): sin fiarse de la memoria de esta sesión; se pregunta a R2
    if (_xrBrkOpen()) throw _xrPaused();
    await _xrAcquire();
    try {
      if (_xrBrkOpen()) throw _xrPaused();                   // se abrió la pausa mientras esperaba su turno
      const u8 = new TextEncoder().encode(text);
      const putMs = 30000 + Math.round(u8.length / 1048576) * 10000;
      let lastErr = null;
      for (let n = 1; n <= _XR_TRIES; n++) {
        if (n > 1) { await _lySleep(_xrBackoff(n - 1)); if (_xrBrkOpen()) throw _xrPaused(); }
        try {
          if (window._authTryRefresh) await window._authTryRefresh();
          if (n === 1) {                                     // ¿ya está? (los archivos son inmutables: si existe, es ese contenido)
            const h = await _xrFetch('HEAD blob', _xrUrl(sha), { method: 'HEAD' }, 0, 20000);
            if (h.status === 200) { _xrKnown.set(sha, Date.now()); return 'have'; }
          }                                                  // 404 o cualquier otra cosa: se intenta subir
          const r = await _xrFetch('PUT blob', _xrUrl(sha), {
            method: 'PUT', headers: { ..._hdrsWorker(), 'Content-Type': 'text/plain; charset=utf-8' }, body: u8,
          }, u8.length, putMs);
          if (r.status === 201 || r.status === 200) { _xrKnown.set(sha, Date.now()); _xrBrkOk(); return r.status === 201 ? 'put' : 'have'; }
          if (r.status === 507) throw Object.assign(await _sbQuotaFrom(r), { _xrFatal: true });   // v42.85: cuota superada — no se reintenta, no cuenta para el cortacircuitos y NO cae a la base (ver _xrFlushRows)
          let why = ''; try { why = (await r.text()).slice(0, 120); } catch (_) {}
          lastErr = new Error('R2 ' + r.status + (why ? ' ' + why : ''));
          const s = r.status;
          // 4xx (salvo tiempo agotado/demasiadas peticiones/sesión caducada) no mejora repitiendo: hash que no cuadra, tamaño…
          if (s >= 400 && s < 500 && s !== 408 && s !== 429 && s !== 401) {
            if (s !== 400 && s !== 411 && s !== 413) _xrBrkFail(lastErr, true);   // el Worker no admite subidas (403, 404, 405…): pausa larga para todas las capas
            throw Object.assign(lastErr, { _xrFatal: true });                      // 400 / 411 / 413: culpa de ESTA capa; las demás siguen
          }
          _xrBrkFail(lastErr, false);                          // 5xx, 408, 429, 401: cuenta para el cortacircuitos y se reintenta
        } catch (e) {
          lastErr = e;
          if (e && e._xrFatal) throw e;
          _xrBrkFail(e, false);                                // red caída o tiempo agotado
        }
        if (_xrBrkOpen()) throw _xrPaused();
      }
      throw lastErr || new Error('R2 sin respuesta');
    } finally { _xrRelease(); }
  }
  // Sube a R2 las capas pesadas de `rows` (las que llevan referencia) ANTES de que se escriban sus filas. La que no se pueda subir
  // vuelve a llevar su texto en la fila, como hasta ahora: guardar nunca falla por R2.
  async function _xrFlushRows(rows) {
    const jobs = rows.filter(r => { const m = _xrMeta.get(r); return m && !m.done; });
    if (!jobs.length) return;
    const st = _xrSt;
    let quotaErr = null;                                     // v42.85: cuota superada → se para el guardado (ver abajo)
    await Promise.all(jobs.map(async r => {
      if (quotaErr) return;                                  // v42.85: ya se sabe que no cabe: no se suben más capas
      const m = _xrMeta.get(r), t0 = performance.now();
      try {
        const how = await _xrEnsure(m.sha, m.text);
        m.done = true;
        if (st) { st.n++; if (how === 'put') { st.put++; st.putKB += Math.round(m.len / 1024); } else st.have++; st.ms += Math.round(performance.now() - t0); }
      } catch (e) {
        // v42.85: la cuota NO es un fallo de R2: guardar el texto en la base («como siempre») dejaría a la cuenta saltarse el límite con
        // megas que la base no está pensada para guardar. Se anota y, cuando terminen las subidas que ya estaban en marcha, se lanza.
        if (e && e.cxQuota) { quotaErr = quotaErr || e; if (st) st.fail++; return; }
        r.layer_data = m.text; _xrMeta.delete(r);            // vuelta atrás: esta capa va en la base como siempre
        const paused = !!(e && e._xrBrk);                    // v42.49: no se intentó (cortacircuitos abierto) frente a «se intentó y falló»
        if (st) {
          st.fail++; if (paused) st.paused++;
          const msg = String((e && e.message) || e).slice(0, 120);
          if (st.errs.length < 3 && st.errs.indexOf(msg) < 0) st.errs.push(msg);
        }
        if (!paused) console.warn('[R2] capa pesada guardada en la base (R2 no respondió):', e);
      }
    }));
    if (st) st.brkNow = _xrBrkOpen();                        // ¿quedó el cortacircuitos abierto al terminar de subir?
    if (quotaErr) throw quotaErr;                            // v42.85: nada se ha tocado en la base todavía (los archivos de R2 se suben ANTES de borrar nada)
  }
  // LEER: devuelve el texto original de una capa a partir de su referencia. Reintenta; si no se consigue, LANZA.
  async function _xrFetchText(ref) {
    const m = _XR_RE.exec(ref);
    if (!m) throw new Error('Referencia de capa no válida');
    const sha = m[1], want = +m[2], url = _xrUrl(sha);
    let lastErr = null;
    for (let n = 1; n <= _XR_TRIES; n++) {
      if (n > 1) await _lySleep(_xrBackoff(n - 1));
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 30000 + Math.round(want / 1048576) * 8000);
      try {
        if (typeof _cxLoadOverlayPoke === 'function') _cxLoadOverlayPoke();
        const res = await fetch(url, { signal: ctl.signal });   // caché normal del navegador: el archivo es inmutable
        if (!res.ok) throw new Error('R2 ' + res.status);
        const buf = _sbDlWatched(res) ? await new Blob(await _sbDlChunks(res)).arrayBuffer() : await res.arrayBuffer();
        clearTimeout(tm);
        if (want && buf.byteLength !== want) throw new Error('capa incompleta (' + buf.byteLength + ' de ' + want + ' bytes)');
        EgressLedger.note(url, buf.byteLength, 'app');
        return new TextDecoder('utf-8').decode(buf);
      } catch (e) { clearTimeout(tm); lastErr = e; }
    }
    throw new Error('No se pudo bajar una capa pesada de R2 (' + sha.slice(0, 10) + '…): ' + String((lastErr && lastErr.message) || lastErr));
  }
  // Prueba completa de extremo a extremo contra el Worker REAL (la usa el panel de administración): sesión, subida, existencia, lectura,
  // repetición y rechazo de un hash que no corresponde al contenido. Deja en R2 un archivo de prueba de ~48 KB.
  async function xrSelfTest() {
    const lines = []; let ok = true; const t0 = performance.now();
    const step = (name, pass, extra) => { lines.push((pass ? '✓ ' : '✗ ') + name + (extra ? ' — ' + extra : '')); if (!pass) ok = false; return pass; };
    try {
      if (!step('Este navegador puede calcular hashes (crypto.subtle)', _shaCapable())) return { ok, lines, ms: 0 };
      if (window._authTryRefresh) await window._authTryRefresh();
      const hasSession = /^Bearer\s+eyJ/.test(_hdrsWorker().Authorization || '');
      if (!step('Hay sesión iniciada (el Worker pide el JWT para subir)', hasSession)) return { ok, lines, ms: 0 };
      const rnd = new Uint8Array(36 * 1024); crypto.getRandomValues(rnd);
      let b64 = ''; for (let i = 0; i < rnd.length; i += 3072) b64 += btoa(String.fromCharCode.apply(null, rnd.subarray(i, i + 3072)));
      const text = JSON.stringify({ cxTest: 'r2', at: new Date().toISOString(), pad: b64 });
      const u8 = new TextEncoder().encode(text), sha = await _sha256HexBytes(u8), url = _xrUrl(sha);
      step('Hash de la capa de prueba', !!sha, u8.length + ' bytes · ' + String(sha).slice(0, 12) + '…');
      let t = performance.now(), r = await fetch(url, { method: 'HEAD' });
      step('El Worker responde y el archivo aún no existe (HEAD → 404)', r.status === 404, 'estado ' + r.status + ' · ' + Math.round(performance.now() - t) + ' ms');
      t = performance.now();
      r = await fetch(url, { method: 'PUT', headers: { ..._hdrsWorker(), 'Content-Type': 'text/plain; charset=utf-8' }, body: u8 });
      let j = null; try { j = await r.json(); } catch (_) {}
      step('Subida (PUT → 201)', r.status === 201, 'estado ' + r.status + ' · ' + Math.round(performance.now() - t) + ' ms' + (j && j.error ? ' · ' + j.error : ''));
      r = await fetch(url, { method: 'HEAD' });
      // El tamaño solo se enseña: un borde de red puede quitar o recalcular Content-Length en un HEAD si comprime la respuesta. El contenido exacto lo comprueba la lectura de abajo.
      step('Existe (HEAD → 200)', r.status === 200, 'estado ' + r.status + ' · tamaño ' + (r.headers.get('content-length') || 'no indicado'));
      t = performance.now();
      r = await fetch(url, { cache: 'no-store' });
      const back = new Uint8Array(await r.arrayBuffer());
      const same = back.length === u8.length && (await _sha256HexBytes(back)) === sha;
      step('Se lee idéntico (GET)', r.status === 200 && same, 'estado ' + r.status + ' · ' + Math.round(performance.now() - t) + ' ms');
      const cc = r.headers.get('cache-control') || '';
      // Aviso, no condición: sin esa caché R2 funciona igual (cada lectura repetida volvería a pedirse al Worker).
      lines.push((/immutable/.test(cc) && /max-age=31536000/.test(cc) ? '✓ ' : '⚠ ') + 'Caché de un año, inmutable — ' + (cc || 'sin Cache-Control'));
      r = await fetch(url, { method: 'PUT', headers: { ..._hdrsWorker(), 'Content-Type': 'text/plain; charset=utf-8' }, body: u8 });
      step('Subir otra vez no duplica (PUT → 200 «ya existía»)', r.status === 200, 'estado ' + r.status);
      const badSha = await _sha256HexBytes(new TextEncoder().encode('cx-prueba-hash-' + sha));
      r = await fetch(_xrUrl(badSha), { method: 'PUT', headers: { ..._hdrsWorker(), 'Content-Type': 'text/plain; charset=utf-8' }, body: u8 });
      step('R2 rechaza un contenido que no corresponde a su hash (PUT → 400)', r.status === 400, 'estado ' + r.status);
      if (r.status === 201) lines.push('⚠ el Worker NO verifica el hash: vuelve a desplegar el Worker de los documentos del Proyecto');
      r = await fetch(_xrUrl(badSha), { method: 'HEAD' });
      step('…y ese hash no queda guardado (HEAD → 404)', r.status === 404, 'estado ' + r.status);
    } catch (e) {
      step('La prueba terminó sin errores de red', false, String((e && e.message) || e));
    }
    if (ok) _xrBreakerReset();                               // v42.49: una prueba correcta demuestra que R2 responde: se cierra el cortacircuitos
    return { ok, lines, ms: Math.round(performance.now() - t0) };
  }

  // Prepara la fila panel_layers de UNA capa (y sube sus binarios al bucket si los tiene). Es el cuerpo
  // del bucle que antes vivía dentro de _uploadOnePanel, sin cambios de lógica: solo se ha sacado a una
  // función para poder preparar varias capas a la vez (ver _uploadOnePanel).
  // local (v42.82): fila para LEER la obra en este dispositivo (ver buildLocalReading) — no se sube nada: los
  // GIF/APNG quedan incrustados (data:) donde iría su dirección del almacén, sin comprimir y sin R2.
  async function _buildLayerRow(l, j, panelId, local) {
    const _putGif  = local ? async (_k, dataUrl) => dataUrl : _gifUpload;
    const _putAnim = local ? async (_k, dataUrl) => dataUrl : _animUpload;
    let gifUrl = null;
    // GIF: subir binario a Storage; layer_data solo guarda metadatos (sin dataUrl)
    if (l.type === 'gif' && l.gifKey) {
      try {
        gifUrl = await _binRun(async () => {
          const dataUrl = await _sbGifIdbLoad(l.gifKey);
          return dataUrl ? await _putGif(l.gifKey, dataUrl) : null;
        });
      } catch(e) { if (e && e.cxQuota) throw e; console.warn('GIF upload error:', e.message); }
    }
    // FillLayer, PencilLayer, WatercolorLayer: instancias de clase con canvas
    // Serializar mediante toDataUrl() para obtener el dataUrl correcto
    if (l.type === 'fill' || l.type === 'pencil' || l.type === 'watercolor'||l.type==='oil') {
      const _groupData = {
        type: l.type,
        dataUrl: (typeof l.toDataUrl === 'function') ? l.toDataUrl() : (l.dataUrl || null),
        _drawLayerId: l._drawLayerId || null,
        _uid: l._uid || null,
        hidden: l.hidden || false,
        opacity: l.opacity,
        // v42.51 — desenfoque (0-100), como la opacidad; esta lista es CERRADA: sin esta línea el desenfoque del relleno / lápiz /
        // acuarela de un dibujo a mano se perdería al subirlo (el resto de capas se copian enteras en _lClean)
        ...(l.defocus > 0 ? { defocus: Math.min(100, +l.defocus) } : {}),
        // Propiedades de posición/tamaño/rotación
        x:        l.x        != null ? l.x        : 0.5,
        y:        l.y        != null ? l.y        : 0.5,
        width:    l.width    != null ? l.width    : 1.0,
        height:   l.height   != null ? l.height   : 1.0,
        rotation: l.rotation != null ? l.rotation : 0,
        // _isFull:true para que edDeserLayer lo reconozca como nuevo formato
        _isFull: true,
      };
      // BUG CORREGIDO — Alberto: un botón "ir a hoja..." puesto sobre un
      // dibujo (fill/pencil/watercolor) nunca llegaba a funcionar en el
      // lector, por mucho que se recreara. Esta lista de campos es
      // CERRADA (a diferencia de _lClean más abajo, que parte de una
      // copia de toda la capa) — cualquier campo no listado aquí
      // explícitamente se pierde al guardar en la nube. _buttonAction
      // no estaba en la lista, así que un botón sobre un dibujo se
      // guardaba bien en local (edSerLayer sí lo incluye, ver su
      // envoltorio) pero desaparecía en cuanto se subía a Supabase —
      // el lector externo nunca podía verlo, porque el dato ni
      // siquiera llegaba a la base de datos.
      if (l._buttonAction) _groupData._buttonAction = Object.assign({}, l._buttonAction);
      // No comprimir: el dataUrl PNG ya es binario comprimido internamente
      const _ld = JSON.stringify(_groupData);
      const _row = { panel_id: panelId, layer_order: j, layer_type: l.type, layer_data: _ld, gif_url: null, anim_url: null };
      return local ? _row : await _xrMark(_row); // v42.45: capa pesada → referencia a R2 (si el interruptor está activado)
    }

    // Serializar la capa — excluir campos de re-edición que el reader no necesita
    const _lClean = {...l};
    // _gcpLayersData/_gcpFramesData/_gcpLayerNames son datos vectoriales (no imágenes)
    // Se mantienen en layer_data para que el editor GCP funcione en dispositivo B
    delete _lClean._pngFrames;     // nunca en layer_data — van al bucket
    delete _lClean._pngFramesKey;  // clave IDB local — no tiene sentido en Supabase
    delete _lClean._animFrames;    // datos en memoria — no serializar
    delete _lClean._animReady;
    delete _lClean._oc;
    delete _lClean._apngSrc;     // dataUrl enorme — ya está en bucket por animKey

    // APNG animado → bucket 'anims'
    // Fuentes de datos en orden de prioridad:
    // 1. IDB (caso normal), 2. _apngSrc en memoria (modo incógnito), 3. _pngFrames en memoria
    let animUrl = null;
    if (l.type === 'image' && (l._pngFramesKey || l.animKey || l._apngSrc || (l._pngFrames && l._pngFrames.length))) {
      const _bucketKey = 'anim_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8);
      try {
        animUrl = await _binRun(async () => {
          let _apngDataUrl = null;
          // 1. Intentar IDB si hay clave
          if (l._pngFramesKey || l.animKey) {
            const _idbKey = l._pngFramesKey || l.animKey;
            const _animData = await _sbAnimIdbLoad(_idbKey).catch(() => null);
            if (_animData) {
              if (typeof _animData === 'string') _apngDataUrl = _animData;
              else if (Array.isArray(_animData) && _animData.length)
                _apngDataUrl = await _buildApngFromFrames(_animData, l._gcpFrameDelay || 100, l._gcpFrameHolds);
            }
          }
          // 2. Fallback: _apngSrc en memoria (modo incógnito o descarga reciente)
          if (!_apngDataUrl && l._apngSrc) _apngDataUrl = l._apngSrc;
          // 3. Fallback: _pngFrames en memoria
          if (!_apngDataUrl && l._pngFrames && l._pngFrames.length)
            _apngDataUrl = await _buildApngFromFrames(l._pngFrames, l._gcpFrameDelay || 100, l._gcpFrameHolds);
          return _apngDataUrl ? await _putAnim(_bucketKey, _apngDataUrl) : null;
        });
      } catch(e) { if (e && e.cxQuota) throw e; console.warn('APNG upload error:', e.message); }
    }

    // Animaciones insertadas DENTRO de un flujo de texto (ver
    // _tdInsertGif/_tdInsertFromBib en editor-textdoc.js) — viven en la
    // IDB local (cxGifs para GIF, cxAnims para APNG/GCP) bajo su propia
    // clave, igual que una capa suelta de ese mismo tipo, pero anidadas
    // dentro de richLines en vez de ser una capa de nivel superior. Sin
    // subir también su binario aquí, la clave queda colgando en cuanto
    // se abre la obra en OTRO dispositivo (su IDB local no tiene esa
    // clave) y la animación se pierde en silencio — exactamente el
    // mismo problema que ya se resuelve arriba para el caso normal
    // (capas 'gif'/'image' de nivel superior), aplicado ahora a cada
    // línea que lo necesite. No se muta l.richLines (el array en
    // memoria que sigue usando el editor) — solo la copia que se
    // serializa a Supabase.
    if (l.type === 'text' && Array.isArray(l.richLines) && l.richLines.some(rl => rl && (rl.gifKey || rl.animKey))) {
      const _newRichLines = [];
      for (const rl of l.richLines) {
        if (rl && rl.gifKey) {
          try {
            const _rlGifUrl = await _binRun(async () => {
              const _rlGifData = await _sbGifIdbLoad(rl.gifKey);
              return _rlGifData ? await _putGif(rl.gifKey, _rlGifData) : null;
            });
            if (_rlGifUrl) {
              _newRichLines.push({ ...rl, gifUrl: _rlGifUrl });
              continue;
            }
          } catch(e) { if (e && e.cxQuota) throw e; console.warn('GIF (flujo de texto) upload error:', e.message); }
        } else if (rl && rl.animKey) {
          try {
            const _rlAnimUrl = await _binRun(async () => {
              const _rlAnimData = await _sbAnimIdbLoad(rl.animKey);
              if (!_rlAnimData) return null;
              // Igual que la subida de una capa 'image' APNG de nivel
              // superior (ver arriba): si lo guardado es un array de
              // frames sueltos (animación GCP aún no empaquetada como
              // APNG real), construir primero el APNG único.
              const _rlApngDataUrl = (typeof _rlAnimData === 'string')
                ? _rlAnimData
                : await _buildApngFromFrames(_rlAnimData, rl._gcpFrameDelay || 100, rl._gcpFrameHolds);
              return _rlApngDataUrl ? await _putAnim(rl.animKey, _rlApngDataUrl) : null;
            });
            if (_rlAnimUrl) {
              _newRichLines.push({ ...rl, animUrl: _rlAnimUrl });
              continue;
            }
          } catch(e) { if (e && e.cxQuota) throw e; console.warn('APNG (flujo de texto) upload error:', e.message); }
        }
        _newRichLines.push(rl);
      }
      _lClean.richLines = _newRichLines;
    }

    // Solo comprimir layers APNG animados (tienen gcpLayersData grandes)
    // El resto: JSON directo como v16.42 — sin riesgo de fallo de descompresión
    // Comprimir cualquier layer cuyo JSON supere el umbral (fill ya comprimido arriba)
    const _lRaw = JSON.stringify(_lClean);
    const _ld = !local && _lRaw.length >= _CZ_MIN ? await _czCompress(_lRaw) : _lRaw;
    const _row = {
      panel_id:    panelId,
      layer_order: j,
      layer_type:  l.type,
      layer_data:  _ld,
      gif_url:     gifUrl,
      anim_url:    animUrl,
    };
    return local ? _row : await _xrMark(_row); // v42.45: capa pesada → referencia a R2 (si el interruptor está activado)
  }

  // Fila panel_texts de un texto de la hoja (el lector la usa para la aparición secuencial).
  function _panelTextRow(t, j, panelId) {
    return {
      panel_id:     panelId,
      text_order:   t.order              ?? j,
      type:         t.type              || 'bubble',
      style:        t.style             || 'conventional',
      has_tail:     t.hasTail           ?? true,
      tail_starts:  JSON.stringify(t.tailStarts || [{x:-0.4,y:0.4}]),
      tail_ends:    JSON.stringify(t.tailEnds   || [{x:-0.4,y:0.6}]),
      voice_count:  t.voiceCount        ?? 1,
      x:            t.x                 ?? 0,
      y:            t.y                 ?? 0,
      w:            t.w                 ?? t.width  ?? 0.3,
      h:            t.h                 ?? t.height ?? 0.15,
      text:         t.text              || '',
      font_family:  t.fontFamily        || 'Patrick Hand',
      font_size:    t.fontSize          ?? 30,
      font_bold:    t.fontBold          ?? false,
      font_italic:  t.fontItalic        ?? false,
      color:        t.color             || '#000000',
      bg:           t.bg || t.backgroundColor || '#ffffff',
      bg_opacity:   t.bgOpacity         ?? 1,
      border:       t.border            ?? t.borderWidth ?? 2,
      border_color: t.borderColor       || '#000000',
      rotation:     t.rotation          ?? 0,
      padding:      t.padding           ?? 15,
    };
  }

  // ── OBRA DEL DISPOSITIVO PARA EL LECTOR (v42.82) ─────────────────────────────────────────────
  // Las mismas filas que recibiría la nube al guardar (misma lista de campos por capa, mismos textos y mismo
  // resumen de navegación), pero sin subir nada: las lee el lector desde este dispositivo (js/local-reading.js).
  // → { work, panels: [fila de hoja], rows: { id de hoja: { layers, texts, dataUrl } } }
  async function buildLocalReading(comic, onProgress) {
    const edPages = (comic.editorData && comic.editorData.pages) || [];
    const panels = _panelsOfComic(comic, edPages);
    const out = {
      work: {
        id: comic.id, title: comic.title || '', author_name: comic.author || comic.username || '',
        social: comic.social || '', nav_mode: comic.navMode || 'fixed',
      },
      panels: [], rows: {},
    };
    for (let i = 0; i < panels.length; i++) {
      if (onProgress) onProgress(i + 1, panels.length);
      const p = panels[i], edPage = edPages[i], layers = (edPage && edPage.layers) || [], id = 'p' + i;
      const layerRows = await _sbPoolMap(layers.map((_, j) => j), 3, j => _buildLayerRow(layers[j], j, id, true));
      out.panels.push({ id, panel_order: i, orientation: p.orientation || 'v', text_mode: p.textMode || 'sequential', nav: _navOfEdLayers(layers) });
      out.rows[id] = {
        layers: layerRows,
        texts: CxRead.visibleTexts(p.texts, edPage && edPage.layers).map((t, j) => _panelTextRow(t, j, id)),
        dataUrl: layerRows.length ? null : (p.dataUrl || null), // hoja sin capas: se ve su imagen
      };
    }
    return out;
  }

  // ── SUBIDA POR CAPAS (v41.46) ─────────────────────────────────────────────────────────────────
  // Una hoja con UNA capa modificada volvía a subir TODAS sus capas (las imágenes pegadas, los dibujos…
  // son megas de base64 en layer_data) y solo la modificada era distinta. Técnica estándar de
  // sincronización (rsync, Git, Dropbox): comparar contenido por HASH y enviar solo lo que difiere.
  //   · La base de datos calcula el SHA-256 de cada layer_data con la columna calculada «layer_sha»
  //     (función SQL de una línea, ver la carta de entrega); PostgREST la sirve como una columna más.
  //   · Aquí se calcula el SHA-256 de lo que se iba a subir. Una capa con el mismo orden, el mismo tipo y
  //     el mismo hash YA ESTÁ en la nube tal cual: no se borra ni se vuelve a subir.
  //   · Todo lo demás (capas cambiadas, nuevas, sobrantes, duplicadas, con binarios GIF/APNG en el
  //     bucket) se borra por id y se vuelve a insertar, como siempre. Al terminar, las filas de la hoja en
  //     la nube son EXACTAMENTE las que se habrían subido en el modo de siempre.
  // No se guarda ninguna «huella» local que pudiera quedar obsoleta: se compara con lo que HAY en la nube
  // en ese momento, así que es a prueba de otro dispositivo, de ediciones a mano en Supabase o de una
  // subida anterior interrumpida. Ante cualquier duda (función SQL ausente, error, sin crypto.subtle)
  // se usa el modo de siempre: borrar todas las capas de la hoja y subirlas.
  let _layerShaOk = null; // null = aún sin probar en esta sesión · true = la nube sirve layer_sha · false = no la sirve
  // crypto.subtle solo existe en contextos seguros (https / localhost): sin él no se puede hashear → modo de siempre.
  function _shaCapable() { return !!(window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined'); }
  async function _sha256Hex(str) {
    try {
      if (!_shaCapable()) return null;
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      const b = new Uint8Array(buf);
      let h = '';
      for (let i = 0; i < b.length; i++) h += (b[i] < 16 ? '0' : '') + b[i].toString(16);
      return h;
    } catch (_) { return null; }
  }
  // cloudRows: [{id, layer_order, layer_type, layer_sha, gif_url, anim_url}] de la hoja en la nube.
  // Devuelve qué capas nuevas (por layer_order) ya están en la nube idénticas y qué ids hay que borrar.
  async function _layerDelta(layerRows, cloudRows) {
    const newSha = new Map();
    await Promise.all(layerRows.map(async r => {
      // Las capas con archivo en el bucket (GIF/APNG) llevan URL nueva en cada subida: siempre se reemplazan.
      if (r.gif_url || r.anim_url || typeof r.layer_data !== 'string') return;
      const h = await _sha256Hex(r.layer_data);
      if (h) newSha.set(r.layer_order, h);
    }));
    const byOrder = new Map();
    cloudRows.forEach(c => { const a = byOrder.get(c.layer_order); if (a) a.push(c); else byOrder.set(c.layer_order, [c]); });
    // v42.48 — Una capa pesada que en este dispositivo va EN LÍNEA (interruptor de R2 apagado, o recién bajada de R2 con «Editar») pero que en
    // la nube ya es una referencia a R2 con ESE mismo contenido no se debe volver a subir en línea: sería deshacer la migración (y gastar
    // lo que se ahorró). Se acepta también la huella de su forma «referencia» (r2:<huella>:<bytes>), que es la que tiene layer_sha si la
    // capa está en R2. Solo se calcula cuando la huella en línea NO coincide (una capa sin tocar y sin migrar no cuesta nada más).
    const altSha = new Map();
    await Promise.all(layerRows.map(async r => {
      const h = newSha.get(r.layer_order), cands = byOrder.get(r.layer_order);
      if (!h || !cands || cands.length !== 1 || cands[0].layer_sha === h) return;
      const ld = r.layer_data;
      if (typeof ld !== 'string' || ld.length < _XR_MIN || _xrIsRef(ld)) return;
      const a = await _sha256Hex('r2:' + h + ':' + new TextEncoder().encode(ld).length);
      if (a) altSha.set(r.layer_order, a);
    }));
    const keepOrders = new Set(), keepIds = new Set();
    layerRows.forEach(r => {
      const h = newSha.get(r.layer_order);
      if (!h) return;
      const cands = byOrder.get(r.layer_order);
      if (!cands || cands.length !== 1) return; // ausente o DUPLICADA en la nube: se rehace
      const c = cands[0];
      if ((c.layer_sha === h || c.layer_sha === altSha.get(r.layer_order)) && c.layer_type === r.layer_type && !c.gif_url && !c.anim_url) {
        keepOrders.add(r.layer_order); keepIds.add(c.id);
      }
    });
    return { keepOrders, delIds: cloudRows.filter(c => !keepIds.has(c.id)).map(c => c.id) };
  }

  // ── CAPAS EN TROZOS ACOTADOS POR PESO, CON REINTENTOS (v42.44) ────────────────────────────────────────────────
  // Alberto (4-nov-2026), al subir a la nube una obra que la propia app mide en 37 MB:
  //   «UPSERT panel_layers: 500 {"code":"57014",…,"message":"canceling statement due to statement timeout"}»
  // Qué pasaba: todas las capas a subir de UNA hoja iban en UNA sola petición (un INSERT con todas sus filas) y la ruta completa
  // sube 3 hojas a la vez. Cada capa es un layer_data de megas (PNG en base64: la tinta HD de las uniones pesa varias veces lo de
  // antes). El rol de la API (`authenticated`) tiene un tope de 8 s POR SENTENCIA —está en la documentación de Supabase y no se
  // puede cambiar por petición— y esta base escribe despacio (en la copia admin se midió ≈ 3 MB/s): un INSERT de varios MB, con
  // otros dos a la vez, no cabe en 8 s y la base lo CANCELA entero (por eso el 500 con código 57014).
  // Técnica estándar (la misma que ya usa bibSync con sus trozos de 4 MB y la copia admin con su tamaño de página adaptable):
  //   · trocear por PESO, no por número de filas: ninguna sentencia pasa de _LY_CAP_MAX (1 MB de layer_data); una capa más pesada
  //     que eso va sola (no se puede partir);
  //   · UNA petición de capas a la vez ENTRE TODAS las hojas (_LY_PAR = 1): el cuello de botella es la escritura de la base, y más
  //     peticiones simultáneas solo la reparten y alargan cada una (dos capas pesadas a la vez, que por separado caben en 8 s,
  //     juntas pueden no caber); la CPU de preparar las capas de las otras hojas sí sigue en paralelo, y no hay más viajes de red de
  //     los que ya había porque los trozos son de ~1 MB;
  //   · reintento con espera creciente y algo aleatoria (backoff exponencial con jitter). Si un trozo agota el tiempo se PARTE por la
  //     mitad y el tope de los siguientes baja a ¼ (se recupera ×2 por cada trozo bueno, como el control de congestión de TCP, pero
  //     no hasta pasado un minuto: cada intento fallido gasta 8 s), así las hojas que quedan ya salen pequeñas sin descubrirlo otra vez;
  //   · reintentar no duplica: un 57014 deshace la sentencia (no se escribió nada). Ante un fallo AMBIGUO (se cayó la conexión, o
  //     contestó una pasarela sin cuerpo de PostgREST) se borran antes las filas de esas capas (hoja + orden) y luego se reenvían;
  //   · con demasiados fallos SEGUIDOS (_LY_STREAK: sin red, base caída) la subida se da por perdida de golpe: el resto de envíos
  //     pendientes lanza el mismo error en vez de seguir martilleando la base.
  // Una subida interrumpida no deja nada «a medias» que arreglar: la siguiente compara por hash con lo que HAY en la nube
  // (_layerDelta) y solo reenvía lo que falte o haya cambiado, así que un fallo tras enviar la mitad se reanuda sin repetirla.
  const _LY_CAP_MAX = 1024 * 1024;  // bytes de layer_data por petición mientras todo va bien
  const _LY_CAP_MIN = 128 * 1024;   // …y el mínimo al que baja tras un tiempo agotado
  const _LY_PAR     = 1;            // peticiones de capas en vuelo a la vez, entre TODAS las hojas (una: ver abajo)
  const _LY_TRIES   = 4;            // intentos de una petición que ya no se puede partir (una sola capa)
  const _LY_STREAK  = 5;            // fallos seguidos (de cualquier petición) tras los que se da la subida por perdida
  const _LY_HOLD_MS = 60000;        // tras un tiempo agotado el tope NO vuelve a subir en este plazo (cada intento fallido cuesta 8 s)
  const _LY_DEL_IDS = 4;            // ids por DELETE al sustituir capas (borrar también son megas de TOAST)
  let _lyCap = _LY_CAP_MAX;         // tope vigente de bytes por petición (sobrevive entre subidas: lo aprendido sobre la base no se olvida)
  let _lyStreak = 0, _lyGen = 0, _lyDead = null, _lyActive = 0, _lyNoteCb = null, _lyNoteOn = false, _lyHoldUntil = 0;
  const _lyWait = [];
  const _lySleep = ms => new Promise(r => setTimeout(r, ms * (window._sbLySleepScale > 0 ? window._sbLySleepScale : 1))); // _sbLySleepScale: solo para las pruebas automáticas
  const _lyBackoff = n => Math.min(6000, 1200 * Math.pow(2, n - 1)) + Math.floor(Math.random() * 400);
  // Empieza una subida: lo que quedara en vuelo de una subida anterior fallida ya no sigue, y se cuenta desde cero.
  function _lyBegin() { _lyGen++; _lyStreak = 0; _lyDead = null; _lyNoteOn = false; }
  function _lyAcquire() { if (_lyActive < _LY_PAR) { _lyActive++; return Promise.resolve(); } return new Promise(r => _lyWait.push(r)); }
  function _lyRelease() { const n = _lyWait.shift(); if (n) n(); else _lyActive--; } // la plaza pasa directa al siguiente en la cola
  function _lyWeight(r) { return (r && typeof r.layer_data === 'string' ? r.layer_data.length : 0) + 400; }
  // Cuántas filas del principio caben en `cap` bytes (siempre al menos una: una capa más pesada que el tope va sola).
  function _lyFit(rows, cap) { let n = 0, w = 0; for (; n < rows.length; n++) { const x = _lyWeight(rows[n]); if (n > 0 && w + x > cap) break; w += x; } return n; }
  function _lyCancelled() { const e = new Error('UPSERT panel_layers: subida cancelada (ha empezado otra)'); e._lyFatal = true; return e; }
  // Aviso a la pantalla de bloqueo del editor («la nube va lenta, reintentando…»); true al fallar un trozo, false al recuperarse.
  function _lyNote(slow) { if (_lyNoteCb) { try { _lyNoteCb(!!slow); } catch (_) {} } }
  // Qué pasó con una petición: 'timeout' (la base la canceló por tiempo: no se escribió nada) · 'server' (PostgREST contestó 5xx/408/429
  // con su cuerpo JSON: la sentencia falló y se deshizo) · 'unsure' (sin respuesta, o contestó una pasarela sin cuerpo de PostgREST:
  // puede haberse escrito) · 'fatal' (4xx, cancelada, o algo que reintentar no arregla).
  function _lyKind(e) {
    if (e && e._lyFatal) return 'fatal';
    const m = String((e && e.message) || e || '');
    if (/\b57014\b|canceling statement due to statement timeout/i.test(m)) return 'timeout';
    const st = /^(?:UPSERT|DELETE|PATCH|GET)\s+\S+:\s*(\d{3})\b/.exec(m);
    if (st) {
      const c = +st[1];
      if (c === 408 || c === 429 || c >= 500) return /"code"\s*:\s*"[^"]+"/.test(m) ? 'server' : 'unsure';
      return 'fatal';
    }
    return /failed to fetch|networkerror|load failed|network|connection|abort|econn|err_|timed? ?out|socket/i.test(m) ? 'unsure' : 'fatal';
  }
  // Resumen para el 🩺 (solo mide): peticiones de capas, fallos y divisiones de esta subida.
  function _lyLog(rows, ms, kind, err, split) {
    const rc = _rec; if (!rc) return;
    const y = rc.ly || (rc.ly = { posts: 0, ok: 0, fail: 0, splits: 0, capMin: _lyCap, maxKB: 0, errs: [] });
    if (split) { y.splits++; return; }
    y.posts++;
    const kb = Math.round(rows.reduce((n, r) => n + _lyWeight(r), 0) / 1024);
    if (kb > y.maxKB) y.maxKB = kb;
    if (_lyCap < y.capMin) y.capMin = _lyCap;
    if (kind === 'ok') { y.ok++; return; }
    y.fail++;
    if (y.errs.length < 12) y.errs.push({ t: Math.round(performance.now() - rc.t0), ms, kind, rows: rows.length, kb, msg: String((err && err.message) || err).slice(0, 160) });
  }
  // Una petición de capas. Toma una plaza de la puerta, pide las filas YA con ella en la mano (así el tope vigente es el de ese
  // instante, no el de cuando se puso en cola) y la suelta al terminar. → { rows, err, ms }; rows vacío = la cola se vació esperando.
  async function _lySendOne(take, gen) {
    await _lyAcquire();
    let rows = [], err = null, t0 = performance.now();
    try {
      if (gen !== _lyGen) throw _lyCancelled();
      if (_lyDead) throw _lyDead;
      rows = take();
      if (rows.length) { t0 = performance.now(); await _upsert('panel_layers', rows, { ret: 'min' }); }
    } catch (e) { err = e; }
    // Si la base cortó por tiempo, el tope baja ANTES de soltar la plaza: la hoja que espera en la puerta pide sus filas justo al
    // soltarla, y si ve todavía el tope antiguo manda un trozo del tamaño que acaba de fallar.
    if (err && err !== _lyDead && !err._lyFatal && _lyKind(err) === 'timeout') { _lyCap = Math.max(_LY_CAP_MIN, Math.floor(_lyCap / 4)); _lyHoldUntil = Date.now() + _LY_HOLD_MS; }
    _lyRelease();
    if (err && (err === _lyDead || err._lyFatal)) throw err;
    return { rows, err, ms: Math.round(performance.now() - t0) };
  }
  function _lyOk(r) {
    _lyStreak = 0;
    if (Date.now() >= _lyHoldUntil) _lyCap = Math.min(_LY_CAP_MAX, _lyCap * 2); // se recupera ×2 por trozo bueno, pero no justo después de un tiempo agotado
    _lyLog(r.rows, r.ms, 'ok');
    if (_lyNoteOn) { _lyNoteOn = false; _lyNote(false); }
  }
  function _lyGiveUp(err, rows, why) {
    const r = rows[0] || {};
    const kb = Math.round(rows.reduce((n, x) => n + _lyWeight(x), 0) / 1024);
    const e = new Error(String((err && err.message) || err) + ' [' + (why || 'capa ' + r.layer_type + '@' + r.layer_order + ', ' + kb + ' KB, ' + _LY_TRIES + ' intentos') + ']');
    e.cause = err;
    _lyDead = e; // el resto de envíos pendientes (otras hojas) lanzan este mismo error sin tocar la red
    return e;
  }
  // Una petición de capas ha fallado: decide qué hacer. Vuelve cuando esas filas YA están en la nube; lanza si no hay forma.
  async function _lyFail(rows, err, ms, gen, tries) {
    const kind = _lyKind(err);
    _lyLog(rows, ms, kind, err);
    if (kind === 'fatal') throw err;                    // 4xx (permisos, columna, JSON): reintentar no lo arregla
    if (++_lyStreak > _LY_STREAK) throw _lyGiveUp(err, rows, 'demasiados fallos seguidos');
    if (kind === 'unsure') await _lyClear(rows);        // puede que ya se hubiera escrito: fuera antes de reenviar (no duplicar)
    _lyNoteOn = true; _lyNote(true);
    await _lySleep(_lyBackoff(Math.min(_lyStreak, 4)));
    if (rows.length > 1 && _lyFit(rows, _lyCap) < rows.length) {   // no cabe en el tope vigente (tras un 57014, ¼ del anterior): se vuelve a trocear con él
      _lyLog(rows, 0, 'split', null, true);
      for (let a = 0; a < rows.length;) { const n = _lyFit(rows.slice(a), _lyCap); await _lyRetryRows(rows.slice(a, a + n), gen, 1); a += n; }
      return;
    }
    if (rows.length > 1) {                              // ya cabía y falló igual (no por tiempo, o con el tope al mínimo): por la mitad
      _lyLog(rows, 0, 'split', null, true);
      const h = Math.ceil(rows.length / 2);
      await _lyRetryRows(rows.slice(0, h), gen, 1);
      await _lyRetryRows(rows.slice(h), gen, 1);
      return;
    }
    if (tries >= _LY_TRIES) throw _lyGiveUp(err, rows);
    await _lyRetryRows(rows, gen, tries + 1);
  }
  async function _lyRetryRows(rows, gen, tries) {
    const r = await _lySendOne(() => rows, gen);
    if (!r.err) { _lyOk(r); return; }
    await _lyFail(rows, r.err, r.ms, gen, tries);
  }
  // Borra las filas de estas capas (misma hoja, mismos órdenes): antes de reenviarlas tras un fallo ambiguo. Mejor esfuerzo.
  async function _lyClear(rows) {
    try {
      const pid = rows[0] && rows[0].panel_id;
      const orders = rows.map(r => r.layer_order).filter(n => Number.isInteger(n));
      if (pid && orders.length) await _delete('panel_layers', `panel_id=eq.${pid}&layer_order=in.(${orders.join(',')})`);
    } catch (_) { /* si tampoco se puede borrar, el reintento sigue; la siguiente subida rehace lo duplicado (ver _layerDelta) */ }
  }
  // Sube las filas de capas de UNA hoja, en trozos por peso, y no vuelve hasta que TODAS están en la nube (o lanza).
  // Los trozos de una hoja van uno tras otro; el paralelismo (y su tope) lo pone la puerta _lyAcquire entre TODAS las hojas.
  async function _upsertLayerRows(rows) {
    const gen = _lyGen, q = rows.slice();
    const take = () => q.splice(0, _lyFit(q, _lyCap));  // tantas filas como quepan en el tope vigente (una sola si ya lo pasa)
    while (q.length) {
      const r = await _lySendOne(take, gen);
      if (!r.rows.length) break;
      if (!r.err) _lyOk(r); else await _lyFail(r.rows, r.err, r.ms, gen, 1);
    }
  }
  // Borrado idempotente (repetirlo da el mismo resultado): reintenta ante tiempo agotado, 5xx o sin respuesta.
  async function _lyRetryIdem(fn) {
    for (let t = 1; ; t++) {
      try { return await fn(); }
      catch (e) {
        if (_lyKind(e) === 'fatal' || t >= _LY_TRIES) throw e;
        await _lySleep(_lyBackoff(t));
      }
    }
  }
  // Borra capas por id en grupos pequeños y devuelve de paso los archivos de bucket que usaban (gif_url, anim_url).
  async function _lyDeleteLayerIds(ids) {
    const out = [];
    for (let a = 0; a < ids.length; a += _LY_DEL_IDS) {
      const part = ids.slice(a, a + _LY_DEL_IDS);
      const rows = await _lyRetryIdem(() => _delete('panel_layers', `id=in.(${part.join(',')})`, { returning: 'gif_url,anim_url' }));
      if (rows && rows.length) out.push(...rows);
    }
    return out;
  }

  // Sube/actualiza UNA página: fila panels + sus panel_layers/panel_texts.
  // Compartida entre la ruta completa (existingPanelId=null, siempre inserta
  // fila nueva) y la ruta incremental (existingPanelId= la fila que ya existía
  // en esa posición, para actualizarla en el sitio en vez de duplicarla).
  //
  // v41.46 — LOS PASOS DE RED DE UNA HOJA YA NO VAN EN FILA. Antes, para una sola hoja sucia:
  //   GET capas antiguas → (borrar sus archivos) → POST panels → DELETE capas ‖ DELETE textos
  //   → [preparar capas] → POST panel_layers → POST panel_texts          (≈ 6 viajes seguidos)
  // y cada POST pedía a Supabase que devolviera lo escrito (los MB de las capas, otra vez).
  // Ahora, en la ruta incremental (el id de la hoja ya se conoce):
  //   POST panels ‖ DELETE capas (devuelve de paso los archivos que dejan de usarse) ‖ DELETE textos
  //   ‖ [preparar capas]  →  POST panel_layers ‖ POST panel_texts ‖ borrar archivos huérfanos
  //   (≈ 2 viajes seguidos, y el primero queda tapado por la CPU de preparar las capas)
  // Orden de seguridad respetado: las CAPAS antiguas de una hoja que se actualiza en el sitio se borran siempre antes de insertar las
  // nuevas (igual que antes), y los archivos del bucket solo se borran DESPUÉS de saber qué URL usan las
  // filas nuevas — una URL que vuelve a usarse (el GIF conserva su clave) no se borra. Antes se
  // borraban todos los archivos antiguos primero y luego se volvían a subir.
  // v43.22: lo anterior vale para UNA hoja que se actualiza en su fila. En la ruta completa las hojas viejas ya no se borran antes de subir
  // las nuevas: se borran al final (ver «RUTA COMPLETA» en _uploadPanels), y esta función solo inserta filas nuevas.
  // v43.21 — opts.order (opcional): orden con el que se escribe la fila en la nube. Sin él, i (la posición de la hoja, como siempre).
  // La subida por identificadores (ver _uploadStructural) lo usa para NO tocar el orden de una hoja que ya existía (el reordenado se
  // hace después, de una vez) y para dar a una hoja nueva un orden provisional que no choque con ninguna otra.
  async function _uploadOnePanel(comic, edPages, p, i, existingPanelId, opts) {
    const _rc = _rec;
    const _pg = _rc ? { i, t0: Math.round(performance.now() - _rc.t0) } : null;
    const _pm = k => { if (_pg) _pg[k] = Math.round(performance.now() - _rc.t0) - _pg.t0; };
    if (_pg) _rc.pages.push(_pg);

    const _panelRow = {
      ...(existingPanelId ? { id: existingPanelId } : {}),
      work_id:     comic.supabaseId,
      panel_order: (opts && Number.isInteger(opts.order)) ? opts.order : i,
      orientation: p.orientation || 'v',
      text_mode:   p.textMode    || 'sequential',
      data_url:    p.dataUrl     || null,
    };
    let panelId = existingPanelId || null;
    let _panelWriteP = null, _delLayersP = null, _delTextsP = null, _rowsP = null;
    if (existingPanelId) {
      // Ruta incremental: el id ya se conoce → la fila de la hoja y los dos borrados se lanzan a la vez,
      // sin esperar unos a otros ni a la preparación de las capas (que no depende de ellos).
      _panelWriteP = _upsert('panels', _panelRow, { ret: 'min' }).then(v => { _pm('panelMs'); return v; });
      // Borrar capas y textos anteriores por si el CASCADE no actuó. Cada uno se espera justo antes de
      // su INSERT. El de capas devuelve de paso gif_url/anim_url de las filas borradas: es lo que antes
      // se pedía con un GET aparte (_cleanupPanelFiles) y una ronda de red propia.
      // Con la subida por capas disponible (ver _layerDelta) no se borra todo de entrada: se pide la
      // lista de capas de la nube con su hash (pequeña: ids y hashes) para decidir qué hace falta tocar.
      if (_layerShaOk !== false && _shaCapable()) {
        _rowsP = _get(`panel_layers?panel_id=eq.${panelId}&select=id,layer_order,layer_type,layer_sha,gif_url,anim_url`)
          .then(v => ({ ok: true, v }), e => ({ ok: false, e }));
      } else {
        _delLayersP = _lyRetryIdem(() => _delete('panel_layers', `panel_id=eq.${panelId}`, { returning: 'gif_url,anim_url' })); // v42.44: con reintentos (ver _lyRetryIdem)
      }
      _delTextsP  = _delete('panel_texts',  `panel_id=eq.${panelId}`);
      // Si otro paso falla antes de llegar a esperarlos, que no queden como «unhandled rejection»;
      // el error real se relanza más abajo al esperarlos.
      _panelWriteP.catch(() => {}); if (_delLayersP) _delLayersP.catch(() => {}); _delTextsP.catch(() => {});
    } else {
      // Ruta completa: la fila es nueva y su id lo genera la base de datos; hace falta ya para las
      // capas. Solo se pide de vuelta el id (antes volvía la fila entera, incluido data_url).
      // No hay nada que borrar: una hoja nueva no puede tener capas ni textos propios todavía (los de
      // las hojas antiguas se fueron con el DELETE general de panels, con CASCADE).
      const ins = await _upsert('panels', _panelRow, { select: 'id' });
      panelId = ins[0]?.id;
      _pm('panelMs');
      if (!panelId) return;
    }

    // Capas del editor: image, draw, stroke, bubble, text, gif — formato edSerLayer.
    // Se preparan hasta 3 a la vez: las que llevan binarios (GIF/APNG) esperan a su subida, y esa
    // espera se solapa con la preparación de las demás; el orden de las filas es el de layer_order.
    const edPage = edPages[i];
    let layerRows = [];
    if (edPage && edPage.layers && edPage.layers.length > 0) {
      layerRows = await _sbPoolMap(edPage.layers.map((_, j) => j), 3, j => _buildLayerRow(edPage.layers[j], j, panelId));
    }
    _pm('layersBuiltMs');

    // Filas antiguas fuera (siempre antes de insertar las nuevas) y, con la respuesta del borrado, qué
    // archivos del bucket ya no los usa nadie.
    let _oldRows = [];
    let _toInsert = layerRows;  // filas que de verdad hay que enviar
    let _kept = 0, _keptKB = 0; // capas que ya estaban en la nube idénticas (no se tocan)
    let _cloudOrders = null;    // v41.48 (solo diagnóstico): órdenes de capa que ya existían en la nube
    if (_rowsP) {
      const _rr = await _rowsP;
      _pm('listLayersMs');
      if (_rr.ok && Array.isArray(_rr.v)) _cloudOrders = new Set(_rr.v.map(c => c && c.layer_order));
      let _delta = null;
      if (_rr.ok && Array.isArray(_rr.v) && _rr.v.every(c => c && c.id != null && typeof c.layer_sha === 'string')) {
        _layerShaOk = true;
        _delta = await _layerDelta(layerRows, _rr.v);
        _pm('deltaMs');
      } else if (!_rr.ok && /:\s*4\d\d\b/.test(String((_rr.e && _rr.e.message) || ''))) {
        // La nube responde 4xx a layer_sha: la función SQL no está creada (o no se puede usar). Modo de
        // siempre durante el resto de la sesión. Un error de red/5xx no marca nada: se reintentará.
        _layerShaOk = false;
      }
      if (_delta && _delta.delIds.length <= 60) { // 60 ids caben de sobra en la URL del DELETE
        _toInsert = layerRows.filter(r => !_delta.keepOrders.has(r.layer_order));
        _kept = _delta.keepOrders.size;
        _keptKB = Math.round(layerRows.reduce((n, r) => n + (_delta.keepOrders.has(r.layer_order) ? _xrRowLen(r) : 0), 0) / 1024);
        await _xrFlushRows(_toInsert); // v42.45: los archivos de R2 ANTES de borrar nada en la base (si algo falla, aún no se ha tocado)
        if (_delta.delIds.length) {
          _oldRows = await _lyDeleteLayerIds(_delta.delIds); // v42.44: en grupos pequeños y con reintentos (borrar megas de TOAST también tarda)
        }
      } else {
        // Modo de siempre: fuera TODAS las capas de la hoja y se suben todas.
        await _xrFlushRows(_toInsert); // v42.45: ídem
        _oldRows = (await _lyRetryIdem(() => _delete('panel_layers', `panel_id=eq.${panelId}`, { returning: 'gif_url,anim_url' }))) || [];
      }
    } else if (_delLayersP) {
      _oldRows = (await _delLayersP) || [];
    }
    await _xrFlushRows(_toInsert); // v42.45: (si ya se subieron arriba, no hace nada) cubre la ruta en que el borrado de las capas antiguas salió antes
    _pm('delLayersMs');
    if (_delTextsP) await _delTextsP;

    const _tasks = [];
    // v42.44: en trozos acotados por peso y con reintentos (ver «CAPAS EN TROZOS» arriba): antes, UN solo INSERT con todas las capas
    // de la hoja, que en una obra con tinta HD pasaba de los 8 s que la base da a cada sentencia (error 57014).
    if (_toInsert.length > 0) _tasks.push(_upsertLayerRows(_toInsert).then(v => { _pm('layersPostMs'); return v; }));
    // v42.81: una hoja guardada en el dispositivo antes de v42.81 puede traer textos de capas ocultas: no se suben.
    const _readTexts = CxRead.visibleTexts(p.texts, edPage && edPage.layers);
    if (_readTexts.length > 0) {
      // Textos para el reader (panel_texts sin cambios)
      _tasks.push(_upsert('panel_texts', _readTexts.map((t, j) => _panelTextRow(t, j, panelId)), { ret: 'min' }));
    }
    // Archivos del bucket que usaban las filas antiguas y las nuevas ya no referencian (un GIF que
    // conserva su clave vuelve a tener la misma URL: esa NO se borra). Mejor esfuerzo, como siempre.
    // v42.83: un GIF que ya no cita esta hoja tampoco se borra si lo sigue usando otra capa (ver _gifInUse).
    if (_oldRows.length) {
      const _keep = new Set();
      layerRows.forEach(r => { if (r.gif_url) _keep.add(r.gif_url); if (r.anim_url) _keep.add(r.anim_url); });
      let _wantedGif = null; // los GIF que cita el contenido actual de la obra entera (solo se calcula si hace falta)
      const _wanted = () => _wantedGif || (_wantedGif = _gifUrlsOf(edPages));
      _tasks.push(Promise.all(_oldRows.flatMap(o => [
        (o && o.gif_url  && !_keep.has(o.gif_url))  ? _gifDeleteIfUnused(o.gif_url, _wanted()).catch(() => {})   : null,
        (o && o.anim_url && !_keep.has(o.anim_url)) ? _animDelete(o.anim_url).catch(() => {}) : null,
      ]).filter(Boolean)));
    }
    if (_panelWriteP) _tasks.push(_panelWriteP);
    await Promise.all(_tasks);
    _pm('doneMs');
    if (_pg) {
      _pg.layers = layerRows.length;
      _pg.sent = _toInsert.length; _pg.kept = _kept; _pg.keptKB = _keptKB; _pg.mode = _rowsP ? (_kept || _layerShaOk ? 'capas' : 'completo') : 'completo';
      _pg.kb = Math.round(_toInsert.reduce((n, r) => n + (r.layer_data ? r.layer_data.length : 0), 0) / 1024);
      // v42.45: de esas capas, cuántas fueron a R2 (y cuántos KB de texto) — lo que ya no viaja por la base
      let _xn = 0, _xkb = 0; _toInsert.forEach(r => { const m = _xrMeta.get(r); if (m && m.done) { _xn++; _xkb += m.len / 1024; } });
      _pg.xrN = _xn; _pg.xrKB = Math.round(_xkb);
      // v41.48 — (solo diagnóstico, no cambia lo que se envía) QUÉ capas se reenvían y por qué, de mayor a menor:
      // tipo@orden:KB y una marca — C = cambiada (en la nube había otra capa en ese orden con distinto contenido),
      // N = nueva (no había ninguna), B = lleva archivo del bucket (GIF/APNG: se reemplaza siempre). Sin marca = modo de siempre.
      _pg.sentList = _toInsert.slice().sort((a, b) => (_xrRowLen(b) - _xrRowLen(a))).slice(0, 10)
        .map(r => r.layer_type + '@' + r.layer_order + ':' + Math.round(_xrRowLen(r) / 1024) + 'KB' +
          ((r.gif_url || r.anim_url) ? ':B' : (_cloudOrders ? (_cloudOrders.has(r.layer_order) ? ':C' : ':N') : '')) +
          ((_xrMeta.get(r) || {}).done ? ':R2' : ''));   // R2 = va a R2 (v42.45)
    }
    return panelId; // v42.27: para anotar el resumen de navegación de la hoja (ver _syncNav)
  }

  // ── RESUMEN DE NAVEGACIÓN PRECALCULADO (v42.27) ───────────────────────────────────────────────
  // El lector necesita saber de TODAS las hojas cuáles tienen botones «ir a hoja» y a dónde saltan (las reglas de navegación
  // dirigida). Hasta ahora lo averiguaba bajando el layer_data de cada hoja lejana: en el plan Free de Supabase eso es egress
  // (medio mundo de megas solo para mirar si hay un botón). Ahora cada hoja que se sube lleva en la columna panels.nav
  // (jsonb) ese resumen, { btn, targets } con la misma forma que calcula el lector (_plNavOf), y el lector, si lo encuentra,
  // no escanea esa hoja. Se anota DESPUÉS de escribir las capas de la hoja:
  //   · un disparador de la base pone panels.nav a NULL cuando se escribe cualquier capa de la hoja (así un cliente antiguo
  //     que no sepa de esto no deja un resumen obsoleto) y aquí se vuelve a poner el resumen bueno;
  //   · si falla (red) o la columna aún no existe, la hoja se queda con nav = NULL y el lector la escanea como siempre: nunca
  //     puede romper un guardado. Un 4xx marca _navColOk = false y no se vuelve a intentar en esta sesión.
  // Agrupa por valor: casi todas las hojas son «sin botones» → UNA petición PATCH para todas (id=in.(…)).
  // Función pura sobre las capas del editor (las mismas que _buildLayerRow serializa): nada que ver con la red.
  function _navOfEdLayers(layers) {
    let btn = false; const targets = [];
    for (const l of (layers || [])) {
      const a = l && l._buttonAction;
      if (a && a.type === 'page' && !CxRead.buttonOff(l, layers)) { // v42.81: sin los botones de capas ocultas
        if (!Number.isInteger(a.pageIdx)) return null; // dato raro: sin resumen, el lector escanea la hoja
        btn = true; if (targets.indexOf(a.pageIdx) < 0) targets.push(a.pageIdx);
      }
    }
    return { btn, targets, v: 2 }; // v: 2 (v42.81) = calculado sin las capas ocultas (ver _plNavFromRow en el lector)
  }
  let _navColOk = null; // null = aún sin probar · true = la columna existe · false = no existe (no se vuelve a intentar)
  async function _syncNav(items) {
    if (_navColOk === false || !items || !items.length) return;
    try {
      const groups = new Map();
      for (const it of items) {
        if (!it || !it.id || !it.nav) continue;
        const k = JSON.stringify(it.nav);
        let g = groups.get(k); if (!g) { g = { nav: it.nav, ids: [] }; groups.set(k, g); }
        g.ids.push(it.id);
      }
      const jobs = [];
      for (const g of groups.values()) {
        for (let a = 0; a < g.ids.length; a += 40) jobs.push(_patch('panels', `id=in.(${g.ids.slice(a, a + 40).join(',')})`, { nav: g.nav }));
      }
      if (!jobs.length) return;
      _recMark('nav:' + jobs.length);
      await Promise.all(jobs);
      _navColOk = true;
    } catch (e) {
      if (/PATCH panels: 4\d\d/.test(String((e && e.message) || ''))) _navColOk = false;
      console.warn('[nube] resumen de navegación no guardado:', (e && e.message) || e);
    }
  }


  // Hojas de una obra: los renders guardados con sus textos (comic.panels) o, si no los hay (obras solo en la
  // nube), se deducen de editorData.
  function _panelsOfComic(comic, edPages) {
    return comic.panels && comic.panels.length ? comic.panels : edPages.map(p => ({
      dataUrl:     null,
      orientation: p.orientation === 'horizontal' ? 'h' : 'v',
      textMode:    p.textMode || 'sequential',
      texts:       p.texts || [],
    }));
  }

  // ══════════════════════════════════════════════════════════════════════════════════════════════════════════
  // SUBIDA POR IDENTIFICADORES (v43.21) — insertar, borrar o reordenar hojas SIN volver a subir las que no han cambiado
  //
  // Hasta ahora cualquier cambio de estructura (añadir, borrar, duplicar o mover una hoja) obligaba a la ruta completa: borrar TODAS las
  // hojas de la nube y subirlas otra vez, aunque solo una hubiera cambiado. Era lento (megas por hoja) y arriesgado (si algo fallaba a
  // medias, la nube se quedaba con la obra a trozos hasta el siguiente guardado completo).
  // Ahora cada hoja del editor recuerda qué fila de la nube es la suya (page._cloudPanelId) y el editor guarda la lista ORDENADA de filas
  // que dejó el último guardado CONFIRMADO (el «manifiesto», window._edCloudPanelIds). Con eso, un cambio de estructura son solo:
  //   1. subir el contenido de las hojas NUEVAS y de las marcadas sucias (cada una en su fila, con el reparto por capas de siempre);
  //   2. UNA operación que pone el panel_order definitivo de las que han cambiado de sitio (reordenar no mueve ni una capa);
  //   3. borrar al FINAL las filas de las hojas que ya no están (y los archivos GIF/APNG que solo ellas usaban).
  // Seguridad (no se pierde nada):
  //   · solo se usa si la lista de filas que hay AHORA en la nube es EXACTAMENTE el manifiesto (mismos ids, en el mismo orden). Si otro
  //     dispositivo, un guardado a medias o lo que sea la ha cambiado → ruta completa (que sube todo primero y quita lo viejo al final). Es el sustituto del
  //     antiguo «el número de hojas de la nube debe coincidir», más estricto: no mira cuántas hay, sino cuáles.
  //   · lo nuevo se escribe ANTES de tocar lo viejo, y lo viejo (hojas borradas) se borra lo último: un fallo en cualquier punto deja en la
  //     nube la obra anterior más lo nuevo, nunca menos. Las filas que ya existían no cambian de orden hasta el paso 2.
  //   · antes del paso 2 se vuelve a leer la lista de la nube y debe ser exactamente la esperada (si otro dispositivo ha tocado algo
  //     mientras tanto, se para sin cambiar ningún orden), y al terminar se COMPRUEBA que la lista final es la esperada.
  //   · el manifiesto solo lo actualiza el editor cuando todo esto ha terminado bien; cualquier fallo lo deja como estaba y el siguiente
  //     guardado, al ver que la nube ya no coincide con él, hace la ruta completa (se arregla solo, con el coste de siempre).
  //   · una hoja cuyo id no consta en el manifiesto, o está repetido, se trata como NUEVA: nunca se reutiliza un id dudoso.
  // ══════════════════════════════════════════════════════════════════════════════════════════════════════════
  const _ST_PARK = 1000000;   // órdenes provisionales (hojas borradas hasta que se quitan; reparto en dos tiempos): lejos de cualquier orden real
  const _ST_MAXORD = 100000;  // una nube con órdenes mayores no es la de siempre: ruta completa

  // Función pura (sin red). plan = { ids: [id|null por cada hoja local], manifest: [ids del último guardado confirmado, en orden] };
  // cloud = [{id, panel_order}…] lo que hay AHORA en la nube. Devuelve null si algo no cuadra (→ ruta completa) o el reparto:
  // { ids (id de cada hoja local; null = hoja nueva), orphans (filas del manifiesto que ninguna hoja local usa), orderOf (id → orden en la nube), maxOrder }.
  function _structPlanCheck(plan, cloud, nPages) {
    if (!plan || !Array.isArray(plan.ids) || !Array.isArray(plan.manifest)) return null;
    if (!plan.manifest.length || plan.ids.length !== nPages || !Array.isArray(cloud) || cloud.length !== plan.manifest.length) return null;
    if (!cloud.every(r => r && typeof r.id === 'string' && Number.isInteger(r.panel_order) && r.panel_order >= 0 && r.panel_order < _ST_MAXORD)) return null;
    const rows = cloud.slice().sort((a, b) => a.panel_order - b.panel_order);
    const orderOf = {};
    for (let k = 0; k < rows.length; k++) {
      if (k && rows[k].panel_order === rows[k - 1].panel_order) return null; // órdenes repetidos: no es lo que dejó el último guardado
      if (rows[k].id !== plan.manifest[k]) return null;                      // ni mismas filas ni mismo orden
      orderOf[rows[k].id] = rows[k].panel_order;
    }
    const inMan = new Set(plan.manifest), used = new Set(), ids = [];
    for (let i = 0; i < nPages; i++) {
      const id = plan.ids[i];
      if (typeof id === 'string' && inMan.has(id) && !used.has(id)) { used.add(id); ids.push(id); } else ids.push(null);
    }
    if (!used.size) return null; // ninguna hoja conserva su fila: nada que aprovechar → ruta completa
    return { ids, orphans: plan.manifest.filter(id => !used.has(id)), orderOf, maxOrder: rows[rows.length - 1].panel_order };
  }

  // v43.22 — Plan de la ruta COMPLETA («subir primero, borrar al final»). Función pura (sin red). rows = [{id, panel_order}…] lo que hay AHORA en
  // la nube para esta obra (nada si es la primera subida). Todas las hojas del editor se tratan como NUEVAS (ids null) y todas las filas que ya
  // había son las que se quitan al final. maxOrder = el mayor orden razonable de lo que hay (las hojas nuevas se escriben por encima, sin chocar
  // con ninguna fila existente); un orden absurdo (> 2 × _ST_PARK) no cuenta. orderOf conserva el orden tal cual está, aunque no sea un entero.
  function _structFullPlan(rows, nPages) {
    const list = Array.isArray(rows) ? rows.filter(r => r && typeof r.id === 'string' && r.id) : [];
    const orderOf = {}; let maxOrder = -1;
    list.forEach(r => {
      orderOf[r.id] = r.panel_order;
      if (Number.isInteger(r.panel_order) && r.panel_order > maxOrder && r.panel_order <= 2 * _ST_PARK) maxOrder = r.panel_order;
    });
    return { ids: new Array(nPages).fill(null), orphans: Array.from(new Set(list.map(r => r.id))), orderOf, maxOrder, full: true };
  }

  // ¿Es la lista de la nube EXACTAMENTE el manifiesto (mismas filas, mismo orden)? Función pura. La usa la subida por posición (sin cambios
  // de estructura) para no fiarse de posiciones cuando la nube ha cambiado por su cuenta (otro dispositivo, una edición a mano…).
  function _structManifestEq(manifest, cloud) {
    if (!Array.isArray(manifest) || !manifest.length || !Array.isArray(cloud) || cloud.length !== manifest.length) return false;
    if (!cloud.every(r => r && typeof r.id === 'string' && Number.isInteger(r.panel_order))) return false;
    const rows = cloud.slice().sort((a, b) => a.panel_order - b.panel_order);
    return rows.every((r, k) => r.id === manifest[k] && (k === 0 || r.panel_order !== rows[k - 1].panel_order));
  }

  // ¿Coincide la lista de la nube con lo esperado ({id → orden})? Mismas filas y cada una en su orden.
  function _structSameList(list, expect) {
    if (!Array.isArray(list) || list.length !== expect.size) return false;
    return list.every(r => r && expect.has(r.id) && expect.get(r.id) === r.panel_order);
  }

  // Si la nube tiene EXACTAMENTE n filas con órdenes 0…n-1 (una cada uno) devuelve sus ids por posición; si no, null.
  function _idsByOrder(rows, n) {
    if (!Array.isArray(rows) || rows.length !== n) return null;
    const out = new Array(n).fill(null);
    for (const r of rows) {
      if (!r || typeof r.id !== 'string' || !Number.isInteger(r.panel_order) || r.panel_order < 0 || r.panel_order >= n || out[r.panel_order] !== null) return null;
      out[r.panel_order] = r.id;
    }
    return out.every(Boolean) ? out : null;
  }

  async function _uploadStructural(comic, edPages, panels, sp, dirtyPageIndices, onProgress) {
    const sid = comic.supabaseId, n = panels.length;
    const ids = sp.ids.slice();                 // fila de la nube de cada hoja local (null = hoja nueva; se completa al subirla)
    const dirty = new Set(dirtyPageIndices);
    const full = !!sp.full;                     // v43.22: ruta completa (todas las hojas nuevas; todo lo que hay en la nube se quita al final)
    const jobs = [];
    for (let i = 0; i < n; i++) if (ids[i] === null || dirty.has(i)) jobs.push(i);
    const stats = { nuevas: 0, subidas: 0, movidas: 0, borradas: sp.orphans.length };
    // Las hojas nuevas se escriben con un orden provisional por encima de todos los que hay: así no choca con ninguna fila existente.
    let tmp = sp.maxOrder; const tmpOrder = {};
    jobs.forEach(i => { if (ids[i] === null) tmpOrder[i] = ++tmp; });

    // ── 1. contenido de las hojas nuevas y de las sucias ──
    const navItems = []; let done = 0;
    await _sbPoolMap(jobs, 3, async (i) => {
      const old = ids[i];
      const pid = await _uploadOnePanel(comic, edPages, panels[i], i, old, { order: old ? sp.orderOf[old] : tmpOrder[i] });
      if (!pid) throw new Error('STRUCT: la nube no devolvió el id de la hoja ' + (i + 1));
      if (old) stats.subidas++; else { ids[i] = pid; stats.nuevas++; }
      navItems.push({ id: pid, nav: _navOfEdLayers(edPages[i] && edPages[i].layers) });
      done++;
      if (typeof onProgress === 'function') { try { onProgress(done, jobs.length); } catch (_) {} }
    });
    await _syncNav(navItems);
    if (new Set(ids).size !== n || ids.some(x => !x)) throw new Error('STRUCT: ids de hoja repetidos o ausentes');

    // ── 2. el orden definitivo, de una vez ──
    // Lo que debe haber ahora mismo en la nube: las filas del manifiesto en su orden de siempre + las nuevas en su orden provisional.
    const expect = new Map(Object.entries(sp.orderOf));
    for (const i of jobs) if (tmpOrder[i] !== undefined) expect.set(ids[i], tmpOrder[i]);
    const before = await _lyRetryIdem(() => _get(`panels?work_id=eq.${sid}&select=id,panel_order`));
    let orphans = sp.orphans;                   // filas que se quitan al final
    if (full) {
      // v43.22 — Ruta completa: lo único que importa es que cada hoja que se acaba de subir esté en la nube con su orden provisional. TODO lo
      // demás que haya AHORA (las filas de siempre, y cualquiera que apareciera mientras se subía) es lo que se aparta y se borra al final: se
      // parte de esta lectura reciente, no de la del principio (reordenar una fila que otro dispositivo acaba de borrar la recrearía vacía).
      const seen = new Map();
      (Array.isArray(before) ? before : []).forEach(r => { if (r && typeof r.id === 'string') seen.set(r.id, r.panel_order); });
      for (const i of jobs) if (seen.get(ids[i]) !== tmpOrder[i]) throw new Error('STRUCT: una hoja recién subida no está en la nube con el orden esperado; no se borra nada');
      const mine = new Set(ids);
      orphans = Array.from(seen.keys()).filter(id => !mine.has(id));
      stats.borradas = orphans.length;
    } else if (!_structSameList(before, expect)) throw new Error('STRUCT: la lista de hojas de la nube ha cambiado durante la subida; no se reordena nada');
    const rows = [];
    for (let i = 0; i < n; i++) if (expect.get(ids[i]) !== i) rows.push({ id: ids[i], work_id: sid, panel_order: i });
    stats.movidas = rows.length;
    // Las hojas que ya no están se apartan a órdenes altos (hasta que se borren): ninguna fila queda con el orden de otra.
    orphans.forEach((id, k) => rows.push({ id, work_id: sid, panel_order: _ST_PARK + k }));
    if (rows.length) {
      try {
        // Una sola sentencia (atómica: la nube pasa del orden viejo al nuevo sin estados a medias). Solo lleva id, obra y orden: no toca
        // ninguna otra columna, y es el mismo tipo de escritura (insertar-o-actualizar por id) que ya hace cada hoja sucia.
        await _lyRetryIdem(() => _upsert('panels', rows, { ret: 'min' }));
      } catch (e) {
        // Si la base tuviera un índice único (obra, orden), una sola sentencia que intercambia órdenes chocaría a mitad: se hace en dos
        // tiempos (primero las que se mueven pasan a órdenes libres, luego a su sitio). Cualquier otro error se propaga.
        if (!/UPSERT panels:\s*409\b|"23505"/.test(String((e && e.message) || ''))) throw e;
        const moving = rows.filter(r => r.panel_order < _ST_PARK);
        const parked = rows.filter(r => r.panel_order >= _ST_PARK).concat(moving.map(r => ({ ...r, panel_order: 2 * _ST_PARK + r.panel_order })));
        await _lyRetryIdem(() => _upsert('panels', parked, { ret: 'min' }));
        if (moving.length) await _lyRetryIdem(() => _upsert('panels', moving, { ret: 'min' }));
        _recMark('struct:2 tiempos');
      }
    }

    // ── 2b. las hojas que NO se han vuelto a subir deben seguir con sus capas en la nube ──
    // La orden de reordenar es «insertar o actualizar por id»: si justo entre la lectura de arriba y esta escritura otro dispositivo hubiera
    // borrado una de esas filas, la orden la recrearía VACÍA (solo con id, obra y orden) y la lista parecería correcta. Una hoja que tiene
    // capas en el editor tiene siempre una con layer_order 0 en la nube: si falta, se para ANTES de borrar nada y el siguiente guardado, al
    // ver que la nube ya no es el manifiesto, hace la ruta completa (que sube todo).
    const reuploaded = new Set(jobs), keptIds = [];
    for (let i = 0; i < n; i++) if (!reuploaded.has(i) && edPages[i] && edPages[i].layers && edPages[i].layers.length) keptIds.push(ids[i]);
    for (let a = 0; a < keptIds.length; a += 40) {
      const part = keptIds.slice(a, a + 40);
      const have = await _lyRetryIdem(() => _get(`panel_layers?panel_id=in.(${part.join(',')})&layer_order=eq.0&select=panel_id`));
      const hv = new Set((Array.isArray(have) ? have : []).map(r => r && r.panel_id));
      if (part.some(id => !hv.has(id))) throw new Error('STRUCT: una hoja que no se ha vuelto a subir no tiene sus capas en la nube; no se borra nada');
    }

    // ── 3. lo viejo se borra lo último ──
    if (orphans.length) {
      const wanted = _gifUrlsOf(edPages);     // GIF que el contenido actual de la obra sigue citando (no se borran)
      for (const oid of orphans) {            // de una en una: cada cascada son megas de TOAST (también en la ruta completa, que usa este mismo paso)
        let files = [];
        try { files = (await _get(`panel_layers?panel_id=eq.${oid}&select=gif_url,anim_url`)) || []; } catch (_) { files = []; } // solo sirve para limpiar archivos
        await _lyRetryIdem(() => _delete('panels', `id=eq.${oid}`));
        const seen = new Set(), clean = [];
        for (const f of files) {
          if (f && f.gif_url && !seen.has(f.gif_url)) { seen.add(f.gif_url); clean.push(_gifDeleteIfUnused(f.gif_url, wanted, orphans).catch(() => {})); }
          if (f && f.anim_url && !seen.has(f.anim_url)) { seen.add(f.anim_url); clean.push(_animDelete(f.anim_url).catch(() => {})); }
        }
        await Promise.all(clean);
      }
    }

    // ── 4. comprobación final: la nube tiene exactamente las hojas del editor, cada una en su posición ──
    const fin = await _lyRetryIdem(() => _get(`panels?work_id=eq.${sid}&select=id,panel_order`));
    const fixed = _idsByOrder(fin, n);
    if (!fixed || fixed.some((id, k) => id !== ids[k])) throw new Error('STRUCT: la lista final de hojas de la nube no es la esperada');
    _recMark((full ? 'full:' : 'struct:') + stats.nuevas + 'n/' + stats.subidas + 's/' + stats.movidas + 'm/' + stats.borradas + 'b');
    return { route: full ? 'full' : 'structural', panelIds: ids, stats };
  }

  // prefetched (opcional, v41.46): promesa con el resultado ya pedido de la lista de hojas existentes en
  // la nube — {ok:true, v:[{id,panel_order}…]} o {ok:false, e:error} — que saveDraft lanza EN PARALELO
  // con la escritura de la fila works (antes iba detrás, un viaje de red más en fila).
  // plan (opcional, v43.21): { ids, manifest } — ver «SUBIDA POR IDENTIFICADORES». Con { guard:true, manifest } (sin cambios de estructura) solo se
  // comprueba que la nube sea el manifiesto antes de subir por posición. Con plan completo, dirtyPageIndices son las hojas locales cuyo
  // contenido hay que enviar (las nuevas y las sucias). Devuelve { route, panelIds, stats } (panelIds: la fila de cada hoja si se sabe con certeza).
  async function _uploadPanels(comic, dirtyPageIndices, onProgress, prefetched, plan) {
    _lyBegin(); // v42.44: subida nueva (ver «CAPAS EN TROZOS»): lo que quedara en vuelo de una fallida anterior ya no sigue
    _xrBegin(); // v42.45: contadores de las capas pesadas que van a R2 en esta subida (ver «CAPAS PESADAS EN R2»)
    // comic.panels[] son renders planos (pueden estar vacíos para obras cloudOnly)
    // Usar editorData.pages como fuente de verdad para las capas
    const edPages = (comic.editorData && comic.editorData.pages) ? comic.editorData.pages : [];
    const panels  = _panelsOfComic(comic, edPages);

    if (!panels.length) return null;

    // ── ¿Podemos subir SOLO las páginas marcadas sucias? ──────────────────
    // dirtyPageIndices lo calcula edCloudSave a partir de _dirtyCloud por
    // página — viene como array cuando NO ha habido cambios estructurales
    // (añadir/eliminar/reordenar hojas) desde el último guardado en la nube.
    // Aun así, antes de fiarnos, comprobamos que el número de panels ya
    // existentes en Supabase coincide EXACTAMENTE con panels.length — si no
    // coincide (obra nunca subida, o cualquier inconsistencia), caemos a la
    // ruta completa en vez de arriesgar índices que no signifiquen
    // lo mismo que la última vez.
    //
    // Se calcula ANTES de la portada (justo abajo) porque la portada necesita
    // saber si esto va a acabar siendo una subida incremental de verdad, y
    // cuáles páginas están sucias exactamente — ver el porqué en su comentario.
    let _incrementalOk = Array.isArray(dirtyPageIndices);
    let _panelIdByOrder = null;
    let _existingPanels = null;
    let _sp = null; // v43.21: reparto de la subida por identificadores (null = no aplica)
    if (_incrementalOk) {
      if (prefetched) {
        const _pf = await prefetched;
        if (!_pf.ok) throw _pf.e; // mismo fallo que si se hubiera pedido aquí
        _existingPanels = _pf.v || [];
      } else {
        _existingPanels = await _get(`panels?work_id=eq.${comic.supabaseId}&select=id,panel_order`) || [];
      }
      if (plan && !plan.guard) {
        // v43.21: con cambios de estructura las posiciones ya no valen como identidad: solo se sigue si la nube es exactamente el manifiesto.
        _sp = _structPlanCheck(plan, _existingPanels, panels.length);
        _incrementalOk = !!_sp; // si no cuadra → ruta completa
      } else if (_existingPanels.length !== panels.length) {
        _incrementalOk = false; // no coincide el recuento — mejor subir todo
      } else if (plan && plan.guard && !_structManifestEq(plan.manifest, _existingPanels)) {
        // v43.21: sin cambios de estructura, subir por posición solo es seguro si la nube es la lista que dejó el último guardado confirmado
        // (mismas filas y mismo orden). Si otro dispositivo o una edición a mano la ha cambiado, la posición ya no identifica la hoja: ruta completa.
        _incrementalOk = false;
      } else {
        _panelIdByOrder = {};
        _existingPanels.forEach(row => { _panelIdByOrder[row.panel_order] = row.id; });
        // Verificar que TODOS los índices sucios tienen panel existente —
        // si falta alguno, algo no cuadra: caer a la ruta completa.
        for (const i of dirtyPageIndices) {
          if (_panelIdByOrder[i] == null) { _incrementalOk = false; break; }
        }
      }
    }

    // Subir thumbnail de la primera hoja (best-effort, no bloquea el guardado)
    // coverDataUrl (con el texto horneado, ver edRenderPage(page,withText) y
    // edSaveProject en editor.js) si existe — obras guardadas antes de este
    // cambio no lo tienen, panels[0].dataUrl sigue de respaldo.
    //
    // BUG CORREGIDO — Alberto: medición propia (navegar a la hoja 23 con la
    // barra "ir a hoja", mover solo una imagen ahí, guardar en nube: 20s para
    // una única hoja realmente sucia). Antes de este cambio, la portada se
    // resubía SIEMPRE en toda subida a la nube — reescalarla a JPEG y
    // volver a subirla — aunque la hoja 1 (de la que sale) no hubiera
    // cambiado desde el último guardado. Ahora se salta cuando ya sabemos
    // con certeza (_incrementalOk, arriba) que esto es una subida
    // incremental de verdad y la hoja 1 no está entre las sucias. Si
    // _incrementalOk es false (subida completa, o la obra nunca se subió a
    // la nube) se sigue subiendo siempre, exactamente igual que antes.
    // v43.21: por identificadores, la portada solo se conserva si la hoja que ahora es la primera ES la que ya era la primera y no está sucia.
    const _skipCoverUpload = _sp ? (!!_sp.ids[0] && _sp.orderOf[_sp.ids[0]] === Math.min(...Object.values(_sp.orderOf)) && !dirtyPageIndices.includes(0))
                                 : (_incrementalOk && !dirtyPageIndices.includes(0));
    const _firstDataUrl = comic.coverDataUrl || panels[0]?.dataUrl || null;
    // v41.46: la portada (subida del JPEG + PATCH de works.cover_url) ya no va ANTES de las hojas: se
    // lanza a la vez que ellas y se espera al final. Es independiente (mejor esfuerzo, sus errores se
    // tragan igual que antes) y antes sumaba dos viajes de red en fila a cada guardado con la hoja 1
    // sucia o en cualquier subida completa.
    let _coverP = null;
    if (_firstDataUrl && !_skipCoverUpload) {
      _coverP = (async () => {
        try {
          const _coverUrlResult = await _thumbUpload(comic.supabaseId, _firstDataUrl).catch(() => null);
          if (_coverUrlResult) {
            await _patch('works', `id=eq.${comic.supabaseId}`, { cover_url: _coverUrlResult }).catch(() => {});
          }
        } catch(_) { /* la portada es mejor esfuerzo */ }
      })();
    }

    if (_sp) {
      // ── RUTA POR IDENTIFICADORES (v43.21): cambios de estructura sin resubir lo que no ha cambiado ──
      const _stRes = await _uploadStructural(comic, edPages, panels, _sp, dirtyPageIndices, onProgress);
      if (_coverP) await _coverP;
      return _stRes;
    }

    if (_incrementalOk) {
      // ── RUTA INCREMENTAL: solo tocar páginas realmente sucias ──────────
      // v43.21: las filas de la nube de cada hoja (si son exactamente 0…n-1) se devuelven para que el editor las anote.
      const _incIds = _idsByOrder(_existingPanels, panels.length);
      if (dirtyPageIndices.length === 0) return { route: 'incremental', panelIds: _incIds }; // nada cambió desde el último guardado en la nube
      // v40.78 — petición de Alberto: mostrar en la pantalla de bloqueo
      // cuántas hojas se están subiendo. _done se incrementa DESPUÉS de cada
      // hoja (no antes): con concurrencia 3, varias pueden estar en vuelo a
      // la vez, así que "iniciada" no es lo mismo que "terminada" — contar
      // solo lo ya terminado evita que el número salte hacia atrás o se
      // adelante a lo que de verdad ha llegado a Supabase.
      const _totalPages = dirtyPageIndices.length;
      let _donePages = 0;
      const _navItems = []; // v42.27: resumen de navegación de las hojas subidas (ver _syncNav)
      await _sbPoolMap(dirtyPageIndices, 3, async (i) => {
        const existingId = _panelIdByOrder[i];
        // v41.46: ya no hay un GET previo de las capas antiguas (_cleanupPanelFiles): _uploadOnePanel
        // las recibe en la respuesta del DELETE y borra del bucket solo lo que las filas nuevas no usan.
        const _pid = await _uploadOnePanel(comic, edPages, panels[i], i, existingId);
        if (_pid) _navItems.push({ id: _pid, nav: _navOfEdLayers(edPages[i] && edPages[i].layers) });
        _donePages++;
        if (typeof onProgress === 'function') { try { onProgress(_donePages, _totalPages); } catch(_) {} }
      });
      await _syncNav(_navItems);
      if (_coverP) await _coverP;
      return { route: 'incremental', panelIds: _incIds };
    }

    // ── RUTA COMPLETA (v43.22): «subir primero, borrar al final» ──
    // Hasta la v43.21 esta ruta borraba TODAS las hojas de la obra en la nube (hoja a hoja y, al final, por obra) y DESPUÉS subía todas las del
    // editor: una conexión cortada, un cierre de la app o un fallo a mitad dejaban la nube con la obra incompleta (o vacía) hasta el siguiente
    // guardado. Petición de Alberto (28-dic-2026): «mejor que suba primero y borre al final». Ahora es la misma mecánica que la subida por
    // identificadores (_uploadStructural) con un plan en el que TODAS las hojas del editor son nuevas y TODAS las filas que hay en la nube son
    // las que se quitan (_structFullPlan): 1) se suben las hojas nuevas con un orden provisional por encima de todo lo que existe; 2) se lee
    // la lista de la nube, y UNA sola orden pone a las nuevas su orden definitivo y aparta las viejas; 3) las viejas se borran lo último (y los
    // archivos GIF/APNG que solo ellas usaban); 4) se comprueba que la nube tiene exactamente las hojas del editor. Un fallo en cualquier punto
    // deja en la nube la obra anterior más lo ya subido, nunca menos, y el siguiente guardado lo arregla (vuelve a hacer esta misma ruta y quita
    // todo lo que no sea suyo). En la primera subida (nada que quitar) los órdenes provisionales ya son los definitivos.
    const _oldRowsFull = (await _lyRetryIdem(() => _get(`panels?work_id=eq.${comic.supabaseId}&select=id,panel_order`))) || [];
    const _fullRes = await _uploadStructural(comic, edPages, panels, _structFullPlan(_oldRowsFull, panels.length), [], onProgress);
    if (_coverP) await _coverP;
    return _fullRes;
  }

  // ── BORRADOR EN NUBE ──────────────────────────────────────
  // Límite razonable: 50MB por obra (data_url de paneles son base64 JPEGs)
  // El campo published=false impide que aparezca en el reader público
  // onRevision (opcional, v40.49): se llama con el `updated_at` que ha quedado en la
  // fila `works` EN CUANTO se escribe, antes de subir las hojas. Así, aunque la
  // subida de hojas falle a medias o se cierre la app, este dispositivo sabe que
  // esa revisión de la nube es SUYA (ver WorkStore.setCloudRev) y no la toma por
  // un cambio hecho desde otro dispositivo.
  // onNote (opcional, v42.44): se llama con true cuando la base obliga a reintentar un trozo de capas («la nube va lenta») y con
  // false cuando se recupera, para que la pantalla de bloqueo del editor lo cuente en vez de parecer colgada.
  // plan (opcional, v43.21): { ids, manifest } de la subida por identificadores (ver _uploadStructural). Devuelve además { route, panelIds, stats }.
  async function saveDraft(comic, dirtyPageIndices, onRevision, onProgress, onNote, plan) {
    const sid = comic.supabaseId;
    if (!sid) throw new Error('Sin supabaseId para guardar borrador');

    const _recObj = _recBegin('saveDraft');
    _lyNoteCb = (typeof onNote === 'function') ? onNote : null;
    try {
    // v41.46: con subida incremental hace falta la lista de hojas que ya hay en la nube (id + orden).
    // Se pide AHORA, a la vez que se escribe la fila works, en vez de esperar a que esta termine
    // (eran dos viajes de red en fila; ninguno depende del otro). El resultado se recoge como
    // {ok}|{ok:false,e} para que, si la escritura de works falla antes de llegar a usarlo, no quede
    // una promesa rechazada sin atender.
    const _panelsP = Array.isArray(dirtyPageIndices)
      ? _get(`panels?work_id=eq.${sid}&select=id,panel_order`).then(v => ({ ok: true, v }), e => ({ ok: false, e }))
      : null;

    const _sentUpdatedAt = new Date().toISOString();
    const _rows = await _upsert('works', {
      id:             sid,
      title:          comic.title      || '',
      author_name:    comic.author     || comic.username || '',
      author_id:      comic.userId     || null,
      genre:          comic.genre      || '',
      nav_mode:       comic.navMode    || 'fixed',
      social:         comic.social     || '',
      panel_count:    comic.panels?.length || 0,
      rules:          JSON.stringify(comic.editorData?._rules || []),
      // v40.46: muestras de color de la obra (columna palette: text con JSON, igual
      // que rules). Solo se envía si la obra tiene paleta: _upsert usa
      // resolution=merge-duplicates, que NO toca las columnas ausentes del envío,
      // así que una obra sin paleta — p.ej. guardada desde una versión anterior de
      // la app — no pisa con NULL la que ya hubiera en la nube.
      ...(Array.isArray(comic.editorData?._palette) ? { palette: JSON.stringify(comic.editorData._palette) } : {}),
      // Guardar en nube siempre vuelve la obra a borrador.
      // El admin deberá aprobarla de nuevo si se vuelve a publicar.
      published:      false,
      pending_review: false,
      updated_at:     _sentUpdatedAt,
    }, { select: 'updated_at' }); // v41.46: solo se necesita de vuelta esa columna (antes, la fila entera)
    // _upsert devuelve la fila tal como quedó en la base (return=representation):
    // se usa ese valor (el que verán los demás dispositivos), no el enviado.
    const _rev = (Array.isArray(_rows) && _rows[0] && _rows[0].updated_at) || _sentUpdatedAt;
    _recMark('works');
    if (typeof onRevision === 'function') { try { onRevision(_rev); } catch(_) {} }
    const _upRes = await _uploadPanels(comic, dirtyPageIndices, onProgress, _panelsP, plan);
    _recMark('panels');
    return { sizeKB: 0, updatedAt: _rev, route: (_upRes && _upRes.route) || null, panelIds: (_upRes && _upRes.panelIds) || null, stats: (_upRes && _upRes.stats) || null }; // tamaño calculado por Supabase al rechazar si excede límite
    } catch (_e) {
      _recMark('ERROR ' + String((_e && _e.message) || _e).slice(0, 100));
      throw _e;
    } finally { _lyNoteCb = null; _recEnd(_recObj); }
  }

  async function submitForReview(comic) {
    await _upsert('works', {
      id:             comic.supabaseId,
      title:          comic.title   || '',
      author_name:    comic.author  || comic.username || '',
      author_id:      comic.userId  || null,
      genre:          comic.genre   || '',
      nav_mode:       comic.navMode || 'fixed',
      social:         comic.social  || '',
      panel_count:    comic.panels?.length || 0,
      published:      false,
      pending_review: true,
    });
    // Si los panels llegan sin dataUrl (p.ej. publicando desde datos de la nube),
    // recuperar los data_url existentes en Supabase para no perder los thumbnails.
    const _panelsNeedThumb = comic.panels && comic.panels.every(p => !p.dataUrl);
    if (_panelsNeedThumb && comic.supabaseId) {
      try {
        const _existing = await _get(
          `panels?work_id=eq.${comic.supabaseId}&order=panel_order.asc&select=panel_order,data_url`
        );
        if (_existing && _existing.length) {
          const _thumbByOrder = {};
          _existing.forEach(p => { _thumbByOrder[p.panel_order] = p.data_url; });
          comic = {
            ...comic,
            panels: comic.panels.map((p, i) => ({
              ...p,
              dataUrl: _thumbByOrder[i] || null,
            })),
          };
        }
      } catch(_e) { /* preservar thumbnails es best-effort */ }
    }
    await _uploadPanels(comic);
  }

  // Marca la obra como "en revisión" SIN re-subir paneles ni editorData.
  // Usar cuando el contenido ya está en Supabase y solo hay que cambiar el estado.
  async function submitForReviewOnly(supabaseId) {
    await _patch('works', `id=eq.${supabaseId}`, { published: false, pending_review: true });
  }

  async function approveWork(comic) {
    const sid = comic.supabaseId;
    if (!sid) throw new Error('Sin supabaseId');
    await _patch('works', `id=eq.${sid}`, { published: true, pending_review: false });
  }

  // v41.86 — cambia SOLO el título de una obra en la nube (renombrado automático de un «Sin título» repetido,
  // ver my-works.js _mcResolveUntitledConflicts). No toca ninguna otra columna ni sube contenido.
  async function renameWork(supabaseId, title) {
    if (!supabaseId) return;
    await _patch('works', `id=eq.${supabaseId}`, { title: title || '' });
  }

  async function unpublishWork(workId, supabaseId) {
    const sid = supabaseId || workId;
    await _patch('works', `id=eq.${sid}`, { published: false, pending_review: false });
  }

  async function deleteWork(supabaseId) {
    // Borrar la portada del bucket antes que nada — huérfano detectado y
    // corregido: hasta ahora nunca se limpiaba este archivo al borrar la obra.
    try {
      const _workRow = await _get(`works?id=eq.${supabaseId}&select=cover_url`);
      const _coverUrl = _workRow && _workRow[0] && _workRow[0].cover_url;
      if (_coverUrl) await _coverDelete(_coverUrl);
    } catch(_e) {}
    // Borrar en orden FK: panel_layers → panel_texts → panels → works
    const panels = await _get(`panels?work_id=eq.${supabaseId}&select=id`);
    const _ownPanelIds = (panels || []).map(p => p.id); // v42.83: sus hojas no cuentan como «otra capa» al decidir si un GIF sigue en uso
    for (const p of (panels || [])) {
      // Borrar GIFs y APNGs del bucket antes de borrar las capas
      try {
        const gifLayers = await _get(`panel_layers?panel_id=eq.${p.id}&layer_type=eq.gif&select=gif_url`);
        // v42.83: un GIF que usa otra obra (copia de la misma capa) se queda; el último que lo use lo borra (ver _gifInUse)
        for (const gl of (gifLayers || [])) { await _gifDeleteIfUnused(gl.gif_url, null, _ownPanelIds); }
        const animLayers = await _get(`panel_layers?panel_id=eq.${p.id}&select=anim_url`);
        for (const al of (animLayers || [])) { await _animDelete(al.anim_url); }
      } catch(e) {}
      await _delete('panel_layers', `panel_id=eq.${p.id}`);
      await _delete('panel_texts',  `panel_id=eq.${p.id}`);
    }
    await _delete('panels', `work_id=eq.${supabaseId}`);
    await _delete('works',  `id=eq.${supabaseId}`);
    // Borrar biblioteca de esta obra: archivos del bucket y filas en tabla biblioteca
    try {
      const _bibRows = await _get(`biblioteca?folder_id=like.${supabaseId}::*&select=anim_url`);
      for (const _br of (_bibRows || [])) { await _animDelete(_br.anim_url).catch(() => {}); }
      await _delete('biblioteca', `folder_id=like.${supabaseId}::*`);
    } catch(_e) {}
  }

  // Borrar todas las obras de un autor y su perfil de authors
  // ── GESTIÓN DE USUARIOS (panel de admin) ────────────────────────────────
  // Usa _get/_patch (token real de sesión vía _hdrsUser) — NO la clave anon
  // sola: desde que authors_select_public se restringió a "tu propia fila o
  // admin" (auditoría RLS), una petición sin el token de quien de verdad es
  // admin no vería ninguna fila.
  async function fetchAllUsers() {
    return _get('authors?select=id,username,email,role&order=role.asc,username.asc');
  }

  // Da o quita el rol de admin a un usuario. El trigger prevent_role_self_change
  // (ver auditoría RLS) exige que quien haga la petición YA sea admin — si no,
  // la revierte en silencio. No hace falta comprobarlo aquí: si quien llama a
  // esta función no es admin, la fila no cambia y ya está.
  async function setUserRole(userId, role) {
    return _patch('authors', `id=eq.${userId}`, { role });
  }

  async function deleteAuthorData(authorId) {
    const works = await _get(`works?author_id=eq.${authorId}&select=id`).catch(() => []);
    for (const w of (works || [])) {
      await deleteWork(w.id).catch(() => {});
    }
    // Borrar archivos de biblioteca del bucket anims
    try {
      const _bibRows = await _get(`biblioteca?author_id=eq.${authorId}&select=anim_url`);
      for (const _br of (_bibRows || [])) { await _animDelete(_br.anim_url).catch(()=>{}); }
    } catch(_e) {}
    await _delete('biblioteca', `author_id=eq.${authorId}`).catch(()=>{});
    await _delete('authors', `id=eq.${authorId}`);
  }

  // ── DESCARGAR BORRADOR PARA EDITAR ──────────────────────────────────────────────────────────────────
  // Descarga panel_layers (capas del editor, formato edSerLayer) y las devuelve
  // como editorData listo para edLoadProject(). El editor las pasa por edDeserLayer
  // sin ninguna conversion — es el mismo formato que guardo edSaveProject.
  async function downloadDraftAsEditorData(supabaseId) {
    // v40.49: mismo motivo que en fetchWorksByIds — token fresco antes de leer.
    if (window._authTryRefresh) await window._authTryRefresh();
    const works = await _get(`works?id=eq.${supabaseId}&limit=1&select=*`);
    if (!works || !works.length) throw new Error('Obra no encontrada en la nube');
    const work = works[0];
    let _projectRules = [];
    try { _projectRules = work.rules ? JSON.parse(work.rules) : []; } catch(e) { _projectRules = []; }
    // v40.46: muestras de color de la obra (columna palette, text con JSON). NULL o
    // ilegible = la obra no tiene paleta en la nube: no se devuelve _palette y el
    // editor conserva la local o usa la de por defecto (ver my-works.js y
    // edLoadProject, que además la valida con _edPaletteNormalize).
    let _projectPalette = null;
    try { const _pp = work.palette ? JSON.parse(work.palette) : null; if (Array.isArray(_pp)) _projectPalette = _pp; } catch(e) { _projectPalette = null; }

    // v42.27: la lista de hojas YA NO trae la miniatura (data_url, 20-200 KB por hoja): solo sirve de reserva para una hoja sin capas
    // legibles, y esas se piden aparte más abajo (una consulta para todas). «Editar» bajaba la miniatura de CADA hoja para nada.
    const _panelsRaw = await _get(
      `panels?work_id=eq.${supabaseId}&order=panel_order.asc&select=id,panel_order,orientation,text_mode`
    ) || [];

    // Defensa contra páginas duplicadas: si por cualquier motivo hay más de
    // una fila con el mismo panel_order (p.ej. datos ya corruptos de antes
    // de un guardado en nube sin protección de reentrada, ya corregido),
    // quedarse con una sola en vez de mostrar la página repetida. No arregla
    // el dato en Supabase (ver diagnóstico), pero evita que el síntoma se
    // repita en cada descarga mientras tanto.
    const _seenOrders = new Set();
    const panels = [];
    for (const _p of _panelsRaw) {
      if (_seenOrders.has(_p.panel_order)) {
        console.warn('downloadDraftAsEditorData: panel_order duplicado detectado y descartado', _p.panel_order, 'obra', supabaseId);
        continue;
      }
      _seenOrders.add(_p.panel_order);
      panels.push(_p);
    }

    // Metadatos de capas (JSON ligero) de TODAS las páginas en paralelo.
    // Antes era una petición secuencial por página — en obras con muchas hojas
    // eso multiplicaba directamente la latencia de red por el número de hojas.
    // limit=6: margen prudente para no disparar peticiones simultáneas de más.
    // v40.49: antes cada fallo de esta lectura se tragaba con .catch(() => []) y la
    // hoja acababa con solo su miniatura (ver el «Fallback» de más abajo) sin avisar:
    // una descarga degradada que además se daba por buena y sustituía a la copia
    // local. Ahora se reintenta UNA vez y, si sigue fallando, la descarga entera
    // FALLA (quien llama muestra el error y no abre nada).
    const _layerRowsByPanel = await _sbPoolMap(panels, 6, async panel => {
      const _q = `panel_layers?panel_id=eq.${panel.id}&order=layer_order.asc`;
      try { return await _get(_q); }
      catch (_e1) {
        await new Promise(r => setTimeout(r, 400));
        return await _get(_q);
      }
    });

    // Procesar (descomprimir + descargar GIF/APNG) cada capa de cada página.
    // Concurrencia acotada a 3: son binarios potencialmente pesados — lanzar
    // TODAS las capas animadas de una obra a la vez arriesgaría picos de
    // memoria en Android. Aun así, 3 en paralelo ya evita la cascada
    // estrictamente secuencial que había antes (capa a capa, página a página).
    const _flatLayers = [];
    const _xrDl = { n: 0, kb: 0 }; // v42.45: capas pesadas bajadas de R2 en esta descarga (para el 🩺)
    panels.forEach((panel, pi) => {
      (_layerRowsByPanel[pi] || []).forEach((row, li) => _flatLayers.push({ pi, li, row }));
    });
    const _flatResults = await _sbPoolMap(_flatLayers, 3, async ({ pi, li, row }) => {
      let layerObj = null;
      if (typeof _cxLoadOverlayPoke === 'function') _cxLoadOverlayPoke(); // v41.69: capa en marcha = hay progreso
      // v42.45: capa pesada guardada en R2 (layer_data = «r2:<hash>:<bytes>»). FUERA del try de abajo, a propósito: si no se puede
      // bajar, la descarga entera FALLA (como las filas de capas, v40.49). Si se descartara como una capa ilegible, el siguiente
      // guardado la borraría de la nube.
      let _txt = row.layer_data;
      if (_xrIsRef(_txt)) { _txt = await _xrFetchText(_txt); _xrDl.n++; _xrDl.kb += _txt.length / 1024; }
      try {
        const _raw = await _czDecompress(_txt);
        layerObj = JSON.parse(_raw);
      } catch(e) {
        console.warn('downloadDraftAsEditorData: capa descartada (no se pudo decodificar)', 'panel', pi, 'layer_order', li, e);
      }
      if (!layerObj) return null;
      // APNG animado — patrón idéntico al GIF:
      // APNG: descargar si hay anim_url — sin depender de animKey
      if (layerObj.type === 'image' && row.anim_url) {
        try {
          const _apngDataUrl = await _animDownload(row.anim_url);
          if (_apngDataUrl) {
            layerObj._apngSrc = _apngDataUrl;
            // Guardar en IDB con clave prefijada por userId para que el visor la encuentre
            try {
              const _s = JSON.parse(localStorage.getItem('cs_session') || 'null');
              const _uid2 = (_s && _s.id) ? String(_s.id).replace(/[^a-zA-Z0-9_-]/g, '_') : '_anon_';
              // Usar clave con supabaseId embebido para que el detector de huérfanos
              // la reconozca correctamente. Formato: {uid}__{supabaseId}_{pi}_{li}
              // idéntico al que usa edSaveProject, así son intercambiables.
              const _idbKey2 = _uid2 + '__' + supabaseId + '_' + pi + '_' + li;
              await _sbAnimIdbSave(_idbKey2, _apngDataUrl);
              layerObj._pngFramesKey = _idbKey2;
            } catch(_idbErr) {
              // IDB no disponible (modo incógnito) — datos en _apngSrc solamente
              // El visor usará _apngSrc directamente si _pngFramesKey no existe
              window._edIdbUnavailable = true;
            }
          }
        } catch(e) { console.warn('APNG cloud download:', e); }
      }
      // GIF: descargar de Storage y meter en IndexedDB local
      if (layerObj.type === 'gif' && row.gif_url) {
        try {
          // cache:'no-store' — mismo motivo que _animDownload: garantizar
          // que el visor interno del editor siempre reciba el GIF más
          // reciente, no una copia obsoleta servida desde caché.
          const gifResp = await fetch(row.gif_url, { cache: 'no-store' });
          if (gifResp.ok) {
            const blob   = await _sbResBlob(gifResp); // v41.69: progreso para el contador de carga
            const reader = new FileReader();
            const dataUrl = await new Promise(res => {
              reader.onload = e => res(e.target.result);
              reader.readAsDataURL(blob);
            });
            if (window._gifIdbSave && layerObj.gifKey) {
              await window._gifIdbSave(layerObj.gifKey, dataUrl).catch(() => {});
            }
          }
        } catch(e) { console.warn('GIF cloud download:', e); }
      }
      // Animaciones insertadas DENTRO de un flujo de texto (ver
      // _tdInsertGif/_tdInsertFromBib en editor-textdoc.js) — mismo
      // re-materializado que el caso de arriba (capas 'gif'/'image' de
      // nivel superior), pero recorriendo cada línea de richLines que se
      // subió con gifUrl o animUrl (ver la subida, unas líneas más arriba
      // en este archivo). Se reutiliza la MISMA clave (no una nueva) —
      // igual que el caso de arriba, ya es un id único por sí mismo
      // (timestamp+random del dispositivo de origen).
      if (layerObj.type === 'text' && Array.isArray(layerObj.richLines)) {
        for (const rl of layerObj.richLines) {
          if (rl && rl.gifUrl && rl.gifKey) {
            try {
              const _rlResp = await fetch(rl.gifUrl, { cache: 'no-store' });
              if (_rlResp.ok) {
                const _rlBlob = await _sbResBlob(_rlResp); // v41.69: progreso para el contador de carga
                const _rlReader = new FileReader();
                const _rlDataUrl = await new Promise(res => {
                  _rlReader.onload = e => res(e.target.result);
                  _rlReader.readAsDataURL(_rlBlob);
                });
                if (window._gifIdbSave) await window._gifIdbSave(rl.gifKey, _rlDataUrl).catch(() => {});
              }
            } catch(e) { console.warn('GIF (flujo de texto) cloud download:', e); }
          } else if (rl && rl.animUrl && rl.animKey) {
            try {
              const _rlApngDl = await _animDownload(rl.animUrl);
              if (_rlApngDl && window._sbAnimIdbSave) await window._sbAnimIdbSave(rl.animKey, _rlApngDl).catch(() => {});
            } catch(e) { console.warn('APNG (flujo de texto) cloud download:', e); }
          }
        }
      }
      if (typeof _cxLoadOverlayPoke === 'function') _cxLoadOverlayPoke(); // v41.69: capa terminada
      return layerObj;
    });

    // Reagrupar los resultados aplanados de vuelta en páginas, preservando el
    // orden original de panel_order/layer_order.
    let _cursor = 0;
    // v41.77 — traza de esta descarga para el 🩺 «Calidad de dibujos» del editor (window._sbLastDownloadTrace):
    // por hoja, filas leídas / capas legibles / descartadas y si se usó la miniatura de reserva (una hoja sin
    // capas legibles se reconstruye con su miniatura JPEG como imagen — y un dibujo así sale difuso).
    const _dlTrace = { at: new Date().toISOString(), supabaseId: supabaseId, pages: [] };
    const _layersByPage = panels.map((panel, pi) => {
      const _n = (_layerRowsByPanel[pi] || []).length;
      const _ls = _flatResults.slice(_cursor, _cursor + _n).filter(Boolean);
      _cursor += _n;
      return _ls;
    });
    // v42.27: miniatura de reserva SOLO de las hojas que se han quedado sin capas legibles (obras antiguas o filas dañadas). Si esa
    // consulta falla se reintenta una vez y, si sigue fallando, la descarga FALLA (como la de las capas): nunca se abre una obra
    // con una hoja en blanco que antes habría salido con su miniatura.
    const _needThumbs = panels.filter((p, pi) => _layersByPage[pi].length === 0);
    if (_needThumbs.length) {
      const _tq = `panels?id=in.(${_needThumbs.map(p => p.id).join(',')})&select=id,data_url`;
      let _th;
      try { _th = await _get(_tq); }
      catch (_e1) { await new Promise(r => setTimeout(r, 400)); _th = await _get(_tq); }
      const _thMap = {};
      (_th || []).forEach(r => { _thMap[r.id] = r.data_url; });
      _needThumbs.forEach(p => { p.data_url = _thMap[p.id]; });
    }
    // v43.21: solo se anotan las filas si la lista de la nube se ha leído ENTERA y limpia: sin órdenes repetidos descartados y con todas las hojas.
    // Si hubo algo raro, no se anota ninguna (la próxima subida con cambios de estructura será la completa de siempre, que lo deja limpio).
    const _idsOk = panels.length > 0 && _panelsRaw.length === panels.length && panels.every(p => p && typeof p.id === 'string' && p.id);
    const pages = panels.map((panel, pi) => {
      const _rowCount = (_layerRowsByPanel[pi] || []).length;
      const layers = _layersByPage[pi];
      const _parsed = layers.length;

      // Fallback: si no hay panel_layers (obra antigua), usar data_url como ImageLayer
      if (layers.length === 0 && panel.data_url) {
        layers.push({ type: 'image', src: panel.data_url, x: 0.5, y: 0.5, width: 1.0, height: 1.0, _keepSize: true });
      }
      try {
        const _types = {}; layers.forEach(l => { _types[l.type] = (_types[l.type] || 0) + 1; });
        let _maxLen = 0, _nRef = 0; (_layerRowsByPanel[pi] || []).forEach(r => {
          let n = (r && r.layer_data) ? r.layer_data.length : 0;
          if (r && _xrIsRef(r.layer_data)) { _nRef++; n = +_XR_RE.exec(r.layer_data)[2] || n; } // v42.45: capa en R2 → su tamaño real viene en la referencia
          if (n > _maxLen) _maxLen = n;
        });
        _dlTrace.pages.push({ order: panel.panel_order, rows: _rowCount, parsed: _parsed, dropped: _rowCount - _parsed,
          thumbFallback: _parsed === 0 && !!panel.data_url, hasThumb: !!panel.data_url, types: _types, maxKb: Math.round(_maxLen / 1024), r2: _nRef });
        if (_parsed === 0 && _rowCount > 0 && panel.data_url) {
          console.warn('downloadDraftAsEditorData: hoja ' + panel.panel_order + ' sin capas legibles (' + _rowCount + ' fila(s) descartadas) — se usa su miniatura como imagen');
        }
      } catch (_te) {}

      const orient = panel.orientation === 'h' ? 'horizontal' : 'vertical';
      return {
        orientation:      orient,
        textMode:         panel.text_mode || 'sequential',
        textLayerOpacity: 1,
        layers,
        // v43.21: fila de la nube de esta hoja (el editor la anota para poder subir después solo lo que cambie; ver _uploadStructural)
        ...(_idsOk && typeof panel.id === 'string' ? { _cloudPanelId: panel.id } : {}),
      };
    });

    _dlTrace.r2 = { capas: _xrDl.n, kb: Math.round(_xrDl.kb) }; // v42.45: lo que se bajó de R2 en vez de la base
    try { window._sbLastDownloadTrace = _dlTrace; } catch (_te2) {}
    return {
      work,
      editorData: {
        orientation: pages[0]?.orientation || 'vertical',
        _rules: _projectRules,
        ...(_projectPalette ? { _palette: _projectPalette } : {}),
        pages,
        ...(_idsOk ? { _cloudPanelIds: panels.map(p => p.id) } : {}), // v43.21: lista ordenada de filas de la nube (manifiesto)
      },
    };
  }

  // ── MINIATURAS DE RESERVA (v42.27) ───────────────────────────────────────────────────────────────
  // Una obra sin cover_url (guardada antes de que existiera la portada con el texto horneado) enseña la miniatura de su hoja 1
  // (panels.data_url, de 20 a 200 KB). Cada recarga de la lista —la portada se renueva sola, «Mis obras» al entrar, el
  // administrador— volvía a pedir esas miniaturas a Supabase aunque la obra no hubiera cambiado. Ahora se recuerdan en memoria
  // (no en disco) por (obra, revisión updated_at): una obra editada cambia de revisión y se vuelve a pedir; la misma, no.
  // Acotada a 12 miniaturas (unos pocos MB como mucho) y la más antigua sale primero: seguro para un móvil de gama baja.
  const _thumbMem = new Map();   // 'id|updated_at' → data URL
  const _THUMB_MEM_MAX = 12;
  async function _fallbackThumbs(works) {
    const out = {}, need = [];
    for (const w of works) {
      const k = w.id + '|' + (w.updated_at || '');
      if (_thumbMem.has(k)) { const v = _thumbMem.get(k); _thumbMem.delete(k); _thumbMem.set(k, v); out[w.id] = v; }
      else need.push(w);
    }
    if (need.length) {
      const panels = await _get(`panels?work_id=in.(${need.map(w => w.id).join(',')})&panel_order=eq.0&select=work_id,data_url`);
      const got = {};
      (panels || []).forEach(p => { got[p.work_id] = p.data_url; });
      for (const w of need) {
        const v = got[w.id];
        if (!v) continue;
        out[w.id] = v;
        _thumbMem.set(w.id + '|' + (w.updated_at || ''), v);
        while (_thumbMem.size > _THUMB_MEM_MAX) _thumbMem.delete(_thumbMem.keys().next().value);
      }
    }
    return out;
  }

  // ── ADMIN: LISTAR OBRAS DESDE SUPABASE ──────────────────────
  // Devuelven obras en formato compatible con buildAdminRow del admin.
  // Fetch genérico de obras + thumbnail del primer panel (dos queries, sin join).
  async function _fetchWorks(filter) {
    const works = await _get(
      `works?${filter}&order=updated_at.desc` +
      `&select=id,title,author_name,genre,nav_mode,social,published,pending_review,updated_at,cover_url`
    );
    if (!works || !works.length) return [];

    // cover_url (con el texto horneado, ver edRenderPage(page,withText) en
    // editor.js) si existe — obras guardadas antes de este cambio no lo
    // tienen, el panel_order=0 (sin texto) sigue de respaldo para esas.
    const _needFallback = works.filter(w => !w.cover_url);
    let thumbMap = {};
    if (_needFallback.length) {
      try { thumbMap = await _fallbackThumbs(_needFallback); } catch(e) { /* sin thumbnails */ }
    }

    return works.map(w => _workToComic(w, w.published, w.cover_url || thumbMap[w.id] || ''));
  }

  async function fetchPendingWorks() {
    return _fetchWorks('pending_review=eq.true&published=eq.false');
  }

  async function fetchPublishedWorks() {
    return _fetchWorks('published=eq.true');
  }

  // ── EXPOSITOR (home.js): LISTADO PAGINADO POR CURSOR ────────
  // A diferencia de fetchPublishedWorks (arriba, usada por el admin para
  // ver TODAS las obras de golpe), esta es la versión que usa el expositor
  // público — pensada para poder llegar a tener miles de obras publicadas
  // sin tener que cargarlas ni tenerlas todas en memoria de golpe.
  //
  // Paginación por CURSOR ("keyset"/"seek"), no por OFFSET: con OFFSET,
  // Postgres tiene que recorrer y descartar TODAS las filas anteriores en
  // cada página (página 1 con una tabla de miles de filas es instantánea,
  // pero la página 50 ya tiene que descartar cientos de filas antes de
  // devolver las 20 que tocan, y esto empeora linealmente cuantas más
  // obras haya) — con cursor, Postgres usa directamente el índice de
  // (published, updated_at, id) para saltar al punto exacto donde se
  // quedó la página anterior, con coste prácticamente constante sin
  // importar cuántas páginas lleve ya cargadas la persona. Es el mismo
  // patrón que usan Stripe, GitHub y Slack en sus APIs — el cursor es,
  // literalmente, el updated_at + id del último elemento de la página
  // anterior; "id" como desempate porque updated_at por sí solo podría
  // repetirse entre varias obras.
  //
  // Requiere un índice en Supabase para que el salto sea realmente O(1) —
  // ver el SQL que se le ha pasado a Alberto para crearlo.
  const WORKS_PAGE_SIZE = 20;

  function _worksCursorFilter(cursor) {
    if (!cursor) return '';
    const ts = encodeURIComponent(cursor.updatedAt);
    // or=(A,and(B,C)) en sintaxis PostgREST: "o bien es estrictamente más
    // antigua, o tiene la MISMA fecha pero un id menor" — el filtro
    // estándar de "seek method" para paginar por dos columnas a la vez.
    return `&or=(updated_at.lt.${ts},and(updated_at.eq.${ts},id.lt.${cursor.id}))`;
  }

  async function _fetchWorksPage(baseFilter, cursor, limit) {
    const pageSize = limit || WORKS_PAGE_SIZE;
    const works = await _get(
      `works?${baseFilter}${_worksCursorFilter(cursor)}` +
      `&order=updated_at.desc,id.desc&limit=${pageSize}` +
      `&select=id,title,author_name,genre,nav_mode,social,published,pending_review,updated_at,cover_url`
    );
    if (!works || !works.length) return { items: [], nextCursor: cursor, hasMore: false };

    const _needFallback = works.filter(w => !w.cover_url);
    let thumbMap = {};
    if (_needFallback.length) {
      try { thumbMap = await _fallbackThumbs(_needFallback); } catch(e) { /* sin thumbnails */ }
    }

    const items = works.map(w => _workToComic(w, w.published, w.cover_url || thumbMap[w.id] || ''));
    const last  = works[works.length - 1];
    return {
      items,
      nextCursor: { updatedAt: last.updated_at, id: last.id },
      // Heurística estándar de paginación por cursor: si ha vuelto una
      // página LLENA, es probable que haya más — si ha vuelto más corta,
      // es que ya no queda nada más. No hace falta (ni conviene, por coste)
      // una consulta de COUNT(*) aparte solo para saberlo con certeza.
      hasMore: works.length === pageSize,
    };
  }

  // Escapa los caracteres especiales de SQL LIKE (%, _, \) y del comodín
  // propio de PostgREST (*) para que un prefijo escrito por la persona que
  // por casualidad contenga alguno de ellos (p.ej. un título con un "%"
  // real) se compare como texto literal, no como comodín — ver
  // authorPrefix/titlePrefix más abajo.
  function _likeEscape(s) {
    return String(s).replace(/[\\%_*]/g, ch => '\\' + ch);
  }

  // opts: { genre, author, title } — valor EXACTO ya existente, filtra
  // igual que hacía antes el filtro en memoria de home.js, pero ahora en el
  // propio servidor (necesario para que, con miles de obras, un filtro siga
  // encontrando resultados que no estuvieran en las primeras páginas ya
  // cargadas). opts: { genreIn, authorPrefix, titlePrefix } — búsqueda por
  // PREFIJO (Intro/lupa en el buscador de Filtros, ver applyPrefixFilter en
  // home.js): puede coincidir con VARIAS obras a la vez.
  // authorPrefix/titlePrefix necesitan las columnas generadas
  // author_search/title_search (minúsculas + sin acentos vía unaccent) —
  // ver el SQL que se le ha pasado a Alberto para crearlas; sin ellas esta
  // llamada devuelve un error 400 de Supabase (columna inexistente), que
  // home.js ya trata igual que cualquier otro fallo de carga de página.
  // genreIn no necesita nada de eso: el universo de géneros es fijo y
  // pequeño (GENRES en genres.js), así que ya llega aquí resuelto a una
  // lista de ids exactos.
  async function fetchPublishedWorksPage(cursor, opts) {
    let filter = 'published=eq.true';
    if (opts && opts.genre)  filter += `&genre=eq.${encodeURIComponent(opts.genre)}`;
    if (opts && opts.author) filter += `&author_name=eq.${encodeURIComponent(opts.author)}`;
    if (opts && opts.title)  filter += `&title=eq.${encodeURIComponent(opts.title)}`;
    if (opts && opts.genreIn) {
      // Prefijo que no coincidió con ninguna etiqueta de género (ver
      // applyPrefixFilter): debe devolver CERO obras, no todas — "eq" a un
      // id imposible es el truco estándar para eso sin liar el resto de la
      // consulta con un "in.()" vacío (sintaxis inválida en PostgREST).
      filter += opts.genreIn.length
        ? `&genre=in.(${opts.genreIn.map(encodeURIComponent).join(',')})`
        : `&genre=eq.__sin_coincidencias__`;
    }
    if (opts && opts.authorPrefix) filter += `&author_search=like.${encodeURIComponent(_likeEscape(opts.authorPrefix) + '*')}`;
    if (opts && opts.titlePrefix)  filter += `&title_search=like.${encodeURIComponent(_likeEscape(opts.titlePrefix) + '*')}`;
    return _fetchWorksPage(filter, cursor, opts && opts.limit);
  }

  // Universo COMPLETO de géneros/autores/títulos publicados, para el menú de
  // Filtros — deliberadamente separada de fetchPublishedWorksPage: el menú
  // de filtros tiene que poder ofrecer un género/autor/título aunque sus
  // obras aún no se hayan cargado en pantalla (solo las primeras páginas
  // están cargadas en un momento dado). Trae solo genre/author_name/title
  // (sin miniaturas ni el resto de columnas) para que sea ligera incluso con
  // miles de filas — es la misma idea que las apps grandes llaman
  // "facets"/"filtros disponibles", resuelta aparte del listado principal.
  async function fetchPublishedFacets() {
    const rows = await _get(`works?published=eq.true&select=genre,author_name,title`);
    return (rows || []).map(r => ({ genre: r.genre || '', username: r.author_name || '', title: r.title || '' }));
  }

  // Convierte una fila de Supabase al formato compatible con home/admin/my-works
  function _workToComic(w, published, thumb) {
    return {
      id:            w.id,
      supabaseId:    w.id,
      title:         w.title        || '(sin título)',
      author:        w.author_name  || '',
      username:      w.author_name  || '',
      genre:         w.genre        || '',
      navMode:       w.nav_mode     || 'fixed',
      social:        w.social       || '',
      published:     published,
      approved:      published,
      // pending_review viene de Supabase — fuente de verdad definitiva
      pendingReview: published ? false : (w.pending_review || false),
      updatedAt:     w.updated_at,
      panels:        thumb ? [{ dataUrl: thumb }] : [],
    };
  }

  // Devuelve metadatos básicos de obras por array de supabaseIds (para sync multi-dispositivo)
  async function fetchWorksByIds(ids) {
    if (!ids || !ids.length) return [];
    // v40.49: refrescar el token ANTES de leer, como ya hacen _upsert/_patch/_delete.
    // Con el token caducado (PWA abierta más de una hora) la lectura daba 401 y quien
    // llamaba —el botón «Editar»— lo tragaba en silencio y abría la copia local sin
    // haber podido comprobar la nube.
    if (window._authTryRefresh) await window._authTryRefresh();
    const list = ids.join(',');
    const r = await _get(`works?id=in.(${list})&select=id,updated_at,title,genre,nav_mode,published,pending_review,cover_url`);
    return r || [];
  }

  // ── BIBLIOTECA ────────────────────────────────────────────────
  // v41.48 — bibFetch pide al SERVIDOR solo las filas de ESTA obra (dos consultas en paralelo, con los
  // mismos filtros que ya usan los DELETE de bibSync desde hace versiones: like.<obra>::* y
  // in.(__root__,__anim__)). Antes se descargaba SIEMPRE la tabla entera del autor —TODAS sus obras, con
  // layer_data y miniaturas— para quedarse en JavaScript con un puñado de filas: cada «Editar» y cada
  // sincronización de biblioteca bajaba megas que se tiraban nada más llegar. Si por cualquier motivo la
  // consulta filtrada falla, se repite con la consulta completa de siempre (comportamiento anterior).
  async function bibFetch(authorId, workId) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const _getRows = async (extra) => {
      const r = await fetch(`${BASE}/biblioteca?author_id=eq.${authorId}${extra}&order=created_at.asc`, {
        headers: _hdrsUser(),
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(`bibFetch: ${r.status} ${await r.text()}`);
      return JSON.parse(await _sbResText(r)); // v41.69: igual que r.json(), pero avisa de progreso al contador de carga
    };
    if (!workId) return _getRows('');
    // Incluir items con prefijo workId:: Y items legacy sin prefijo UUID
    // (solo __root__ y __anim__ exactos — no folder_ids de otras obras)
    const _legacyFolders = new Set(['__root__', '__anim__']);
    const _mine = row => !!row.folder_id && (row.folder_id.startsWith(workId + '::') || _legacyFolders.has(row.folder_id));
    let rows;
    try {
      const [own, legacy] = await Promise.all([
        _getRows(`&folder_id=like.${workId}::*`),
        _getRows('&folder_id=in.(__root__,__anim__)'),
      ]);
      const _seen = new Set();
      rows = own.concat(legacy).filter(r => { if (_seen.has(r.id)) return false; _seen.add(r.id); return true; });
      rows.sort((a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0));
    } catch (_e) {
      console.warn('bibFetch: consulta filtrada fallida, se usa la completa', _e);
      rows = await _getRows('');
    }
    // Red de seguridad: aunque el servidor devolviera de más, solo se entregan las de esta obra.
    return rows.filter(_mine);
  }

  // v42.27 — SONDEO LIGERO de la biblioteca de una obra en la nube: cuántas filas tiene y cuándo se tocó la más reciente (solo id y
  // created_at, unos 60 bytes por objeto; sin layer_data ni miniaturas). Las mismas dos consultas filtradas que bibFetch. Sirve a
  // «Editar» para decidir si hace falta bajar la biblioteca entera (ver _mcResolveBiblioteca en my-works.js): casi siempre no.
  // Devuelve { items, modifiedAt (ms) } o lanza si la nube no responde.
  async function bibProbe(authorId, workId) {
    if (!authorId || !workId) return null;
    if (window._authTryRefresh) await window._authTryRefresh();
    const _q = async (extra) => {
      const r = await fetch(`${BASE}/biblioteca?author_id=eq.${authorId}${extra}&select=id,created_at`, { headers: _hdrsUser(), cache: 'no-store' });
      if (!r.ok) throw new Error(`bibProbe: ${r.status}`);
      return JSON.parse(await _sbResText(r));
    };
    const [own, legacy] = await Promise.all([_q(`&folder_id=like.${workId}::*`), _q('&folder_id=in.(__root__,__anim__)')]);
    const seen = new Set(); let n = 0, m = 0;
    for (const r of own.concat(legacy)) {
      if (!r || seen.has(r.id)) continue;
      seen.add(r.id); n++;
      const t = Date.parse(r.created_at) || 0;
      if (t > m) m = t;
    }
    return { items: n, modifiedAt: m };
  }

  // v42.27 — SELLO de la biblioteca de la nube «tal como la dejó la última sincronización de ESTE dispositivo»: { m: fecha de la fila
  // más reciente, n: nº de filas } (lo que devuelve bibProbe). Se anota al espejar la nube (Editar) y tras subir la biblioteca
  // (guardar en la nube). Si al abrir una obra el sondeo da el MISMO sello, nadie ha tocado la biblioteca de la nube desde entonces y
  // la copia local ya es la buena: no se baja nada (antes, cada «Editar» tras guardar volvía a bajar y reescribir la biblioteca entera,
  // porque la subida cambia los created_at de la nube y parecía «más reciente»). Cualquier cambio en la nube —desde otro dispositivo,
  // una fila nueva, una borrada— cambia la fecha máxima o el recuento y el sello deja de coincidir: entonces se actúa como siempre.
  const _bibStampKey = (u, w) => 'cx_bib_cloud_stamp_' + u + '_' + w;
  function bibStampGet(authorId, workId) {
    try { const o = JSON.parse(localStorage.getItem(_bibStampKey(authorId, workId)) || 'null'); return (o && typeof o.m === 'number' && typeof o.n === 'number') ? o : null; }
    catch (_) { return null; }
  }
  function bibStampSet(authorId, workId, probe) {
    try { if (probe && authorId && workId) localStorage.setItem(_bibStampKey(authorId, workId), JSON.stringify({ m: probe.modifiedAt, n: probe.items })); } catch (_) {}
  }

  // Borra filas de la biblioteca DEVOLVIENDO (id, anim_url) de lo borrado, en la misma petición
  // (mismo mecanismo que ya usa _delete con opts.returning para panel_layers). Refresca el token y
  // reintenta una vez, como _deleteWithRetry. Devuelve el array de filas borradas, o null si no se pudo.
  async function _bibDeleteRows(label, filter) {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await _delete('biblioteca', filter, { returning: 'id,anim_url' });
      } catch (e) {
        if (intento === 0) { try { if (window._authTryRefresh) await window._authTryRefresh(); } catch(_) {} continue; }
        console.warn(`[storage] no se pudo borrar (devolviendo filas): ${label}`, e);
      }
    }
    // Último recurso: el DELETE de siempre, sin pedir las filas de vuelta (por si el servidor no admitiera
    // devolverlas). Sin esa lista no se sabe qué archivos quedan huérfanos ni cuáles conservar: se
    // devuelve vacío y bibSync lo anota en el 🩺 (noReturning).
    try {
      if (window._authTryRefresh) await window._authTryRefresh();
      const r = await fetch(`${BASE}/biblioteca?${filter}`, { method: 'DELETE', headers: _hdrsUser() });
      if (r.ok) { if (window._sbLastBib) window._sbLastBib.noReturning = true; return []; }
      console.warn(`[storage] no se pudo borrar: ${label} (HTTP ${r.status})`);
    } catch (e) { console.warn(`[storage] no se pudo borrar: ${label} (excepción)`, e); }
    return null;
  }

  // ── BIBLIOTECA POR DIFERENCIAS (v41.49) ─────────────────────────────────────────────────────────
  // Alberto: «la biblioteca debería funcionar como las hojas: guardar en la nube solo los nuevos objetos
  // incorporados y borrar los eliminados». Hasta v41.48 cada sincronización borraba TODAS las filas de la
  // obra y volvía a subir TODOS los objetos (7 objetos, 160 KB, para añadir uno). Misma técnica que la
  // subida por capas de las hojas (v41.46): comparar el CONTENIDO por huella SHA-256 y tocar solo lo que difiere.
  //   · Cada fila guarda una columna `content_sha` = SHA-256 del contenido SIN comprimir (el JSON del objeto
  //     + su miniatura). Se guarda ya calculada (no la calcula la base de datos) porque el gzip no sale idéntico
  //     entre dispositivos: la misma biblioteca comprimida en dos móviles da cadenas distintas, y una huella de
  //     lo comprimido marcaría «cambiado» en falso al cambiar de dispositivo.
  //   · Se pide a la nube la LISTA de filas de la obra (solo id, tipo, carpeta, archivo y huella: sin layer_data
  //     ni miniaturas) y se compara con los objetos locales:
  //        misma huella y misma carpeta → no se toca            · no está en la nube → se inserta
  //        huella distinta o cambio de carpeta → se borra y se vuelve a insertar (como siempre)
  //        ya no está en local → se borra                       · fila antigua sin prefijo (legacy) → se borra
  //   · Solo DELETE e INSERT — las mismas operaciones que ya usaba el modo completo: no depende de ningún
  //     permiso más (nada de UPDATE/upsert) y el orden de los objetos en la nube sigue siendo el local.
  //   · Un archivo del bucket (APNG) solo se sube si el objeto es nuevo o cambió; si solo cambió de carpeta se
  //     reutiliza el que ya tenía. Los archivos que dejan de usarse se borran al final, tras el INSERT.
  //   · Ante cualquier duda se usa el modo completo de siempre, y SIEMPRE antes de tocar nada en la nube:
  //     falta la columna (SQL sin ejecutar), el listado falla, ≥1000 filas (tope de PostgREST), ids raros o
  //     repetidos, sin crypto.subtle (contexto no seguro) o sin workId.
  let _bibShaOk = null; // null = sin probar en esta sesión · true = la columna content_sha existe · false = no existe
  // «No existe» se recuerda solo 60 s: así, al ejecutar el SQL con la app abierta, el siguiente guardado vuelve a
  // comprobarlo (2 consultas pequeñas) sin tener que recargar la app.
  let _bibShaFalseAt = 0;
  const _BIB_ID_OK = /^[A-Za-z0-9_:.\-]+$/;

  // Payload de un objeto de biblioteca, SIN comprimir (lo que se guarda en layer_data). Compartido por el modo
  // completo y el de diferencias: para GIF/APNG todo lo necesario para re-edición (pngFrames van al bucket,
  // gifDataUrl/thumb son pequeños, gcpLayersData/gcpFramesData son vectoriales); para el resto, layerData con
  // fillLayerData, orientation e isGroup embebidos en el payload (sin columnas extra).
  // noOrient (solo para calcular la huella «de antes»): omite la orientación de las animaciones que no son «por instrucciones».
  function _bibEntryPayloadStr(entry, noOrient) {
    const _payloadBase = entry.isGifAnim
      ? Object.assign({ isGifAnim:      true,
          gifDataUrl:     entry.gifDataUrl,
          gcpFrameDelay:  entry.gcpFrameDelay,
          gcpRepeatCount: entry.gcpRepeatCount,
          gcpStopAtEnd:   entry.gcpStopAtEnd,
          gcpLayersData:  entry.gcpLayersData  || null,
          gcpFramesData:  entry.gcpFramesData  || null,
          gcpLayerNames:  entry.gcpLayerNames  || null,
          normW:          entry.normW           || null,
          normH:          entry.normH           || null },
          // v41.64 — animación «por instrucciones» (ver AnimProc en editor.js): SIN fotogramas ni APNG; la entrada ES los
          // objetos (gcpLayersData) + las transformaciones (gcpFramesData), más lo necesario para pintarla igual en
          // otro dispositivo (geometría del recorte, pausas por fotograma, comportamiento y orientación de origen).
          // v41.72 — las demás animaciones (GIF y con fotogramas) también guardan su orientación de origen, pero SOLO si
          // la tienen (las de antes no: mismo payload, mismo content_sha). Sin ella, tras «Editar» (espejo de la nube) la
          // orientación se perdía y, al insertar la animación en una hoja de otra orientación, no se convertía su tamaño.
          entry.gcpProc ? {
            gcpProc:             true,
            gcpProcGeo:          entry.gcpProcGeo || null,
            gcpRasterW:          entry.gcpRasterW || null,
            gcpRasterH:          entry.gcpRasterH || null,
            gcpFrameHolds:       (entry.gcpFrameHolds && entry.gcpFrameHolds.length) ? entry.gcpFrameHolds : null,
            gcpRestartDelay:     entry.gcpRestartDelay || null,
            gcpStartDelay:       entry.gcpStartDelay || null,
            gcpInvisBeforeStart: entry.gcpInvisBeforeStart || null,
            gcpInvisAtEnd:       entry.gcpInvisAtEnd || null,
            gcpInvisGradual:     entry.gcpInvisGradual === false ? false : null,
            gcpCircularEnd:      entry.gcpCircularEnd || null,
            orientation:         entry.orientation || null,
          } : ((entry.orientation && !noOrient) ? { orientation: entry.orientation } : null))
      : entry.layerData;
    const _payload = entry.isGifAnim ? _payloadBase : {
      ..._payloadBase,
      ...(entry.fillLayerData ? { _fillLayerData: entry.fillLayerData } : {}),
      ...(entry.orientation   ? { _orientation:   entry.orientation   } : {}),
      ...(entry.isGroup       ? { _isGroup: true, _layers: entry.layers } : {}),
    };
    return JSON.stringify(_payload);
  }
  function _bibRowType(entry) {
    return entry.isGifAnim ? 'gif' : ((entry.layerData && entry.layerData.type) || 'unknown');
  }
  // ¿El objeto trae en memoria el binario de su animación (APNG ya montado o frames sueltos)?
  function _bibEntryHasLocalApng(entry) {
    return !!(entry.isGifAnim && (entry.apngSrc || (entry.pngFrames && entry.pngFrames.length > 1)));
  }
  // APNG animado de biblioteca: si el objeto lo trae en memoria, subirlo al bucket 'anims' y devolver su URL
  // (o null si no hay binario local o la subida falla).
  async function _bibEntryApngUpload(entry, st) {
    if (!entry.isGifAnim) return null;
    try {
      let _apngDataUrl = null;
      if (entry.apngSrc) {
        // Ya es un dataUrl APNG completo — subir directamente
        _apngDataUrl = entry.apngSrc;
      } else if (entry.pngFrames && entry.pngFrames.length > 1) {
        // Array de frames individuales — reconstruir APNG
        _apngDataUrl = await _buildApngFromFrames(entry.pngFrames, entry.gcpFrameDelay || 100, entry.gcpFrameHolds);
      }
      if (_apngDataUrl) {
        const _bucketKey = 'bib_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8);
        const _u = await _animUpload(_bucketKey, _apngDataUrl);
        st.apngUp++;
        return _u;
      }
    } catch(e) { if (e && e.cxQuota) throw e; console.warn('bibSync APNG upload:', e); }   // v42.85: la cuota no se traga
    return null;
  }
  // Animación sin binario local utilizable (la biblioteca «espejada» desde la nube solo trae _apngIdbKey):
  // conservar el archivo que esa fila ya tenía en la nube (prevUrl); si no tenía ninguno, último recurso:
  // leer el APNG de IndexedDB y subirlo. Devuelve la URL, o null si no hay forma de conseguir el archivo.
  async function _bibAnimReuseOrIdb(entry, prevUrl, st) {
    if (entry && entry.gcpProc) return null; // v41.64: por instrucciones no hay archivo en el bucket (un anim_url viejo queda huérfano y se limpia)
    if (prevUrl) { st.apngKept++; return prevUrl; }
    const _key = entry._apngIdbKey || entry.animKey;
    if (!_key || !window._sbAnimIdbLoad) return null;
    try {
      const _d = await window._sbAnimIdbLoad(_key);
      // _d puede ser string (APNG completo) o array (frames PNG sueltos)
      const _du = (typeof _d === 'string') ? _d
        : (Array.isArray(_d) && _d.length > 1 ? await _buildApngFromFrames(_d, entry.gcpFrameDelay || 100, entry.gcpFrameHolds) : null);
      if (_du) {
        const _u = await _animUpload('bib_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8), _du);
        st.apngIdb++;
        return _u;
      }
    } catch(e) { if (e && e.cxQuota) throw e; console.warn('bibSync APNG (IndexedDB):', e); }   // v42.85: la cuota no se traga
    return null;
  }

  // Borra filas de la biblioteca por id (trozos pequeños: los ids van en la URL). Refresca el token y
  // reintenta una vez; si sigue fallando LANZA (el modo por diferencias no sigue con un borrado a medias).
  async function _bibDeleteIds(authorId, ids) {
    // Los ids llevan «::» y PostgREST documenta «:» y «.» como caracteres reservados en los filtros: entre
    // comillas dobles (%22) valen siempre, sea cual sea la versión de PostgREST.
    const filter = `author_id=eq.${authorId}&id=in.(${ids.map(i => '"' + i + '"').join(',')})`;
    for (let intento = 0; ; intento++) {
      try { await _delete('biblioteca', filter); return; }
      catch (e) {
        if (intento === 0) { try { if (window._authTryRefresh) await window._authTryRefresh(); } catch(_) {} continue; }
        throw e;
      }
    }
  }
  // INSERT de filas (Prefer: return=minimal, igual que el modo completo) en trozos de ~4 MB como mucho.
  async function _bibPostRows(rows, st) {
    const chunks = []; let cur = [], curLen = 0;
    for (const r of rows) {
      const n = (r.layer_data ? r.layer_data.length : 0) + (r.thumb ? r.thumb.length : 0) + 600;
      if (cur.length && curLen + n > 4 * 1024 * 1024) { chunks.push(cur); cur = []; curLen = 0; }
      cur.push(r); curLen += n;
    }
    if (cur.length) chunks.push(cur);
    for (const ch of chunks) {
      // Refrescar el token justo antes: es la petición que de verdad puede lanzar (ver el modo completo).
      if (window._authTryRefresh) await window._authTryRefresh();
      const _body = JSON.stringify(ch);
      st.upKB += Math.round(_body.length / 1024);
      const r = await _rqFetch('POST biblioteca', `${BASE}/biblioteca`, {
        method:  'POST',
        headers: { ..._hdrsUser(), 'Prefer': 'return=minimal' },
        body:    _body,
      }, _body.length);
      if (!r.ok) {
        const _errBody = await r.text();
        // Detalle completo del fallo real — lo enseña el 🩺 ("Último error de bibSync"), ver edCloudSave.
        if (typeof window !== 'undefined') {
          window._edLastBibSyncError = { status: r.status, body: _errBody.slice(0, 2000), rows: ch.length, ts: new Date().toISOString() };
        }
        throw new Error(`bibSync: ${r.status} ${_errBody}`);
      }
    }
  }

  // Devuelve true si la sincronización por diferencias se completó, o false si hay que usar el modo
  // completo — y entonces NO se ha tocado nada en la nube (ni filas ni archivos). Lanza si falla ya en pleno
  // cambio (un DELETE/INSERT): quien llama lo trata como un fallo de sincronización, y como el siguiente intento
  // vuelve a comparar contra lo que HAY en la nube, converge solo (no queda nada «a medias» que arreglar).
  async function _bibSyncDelta(authorId, bibData, workId, _st) {
    const prefix = workId + '::';
    const folders = (bibData && bibData.folders) ? bibData.folders : [];
    const want = []; // objetos locales, en orden: { folder, entry, id (de fila), type, sha }
    const _seen = new Set();
    for (const folder of folders) for (const entry of (folder.items || [])) {
      const id = prefix + entry.id;
      if (!_BIB_ID_OK.test(id)) { _st.fallback = 'id con caracteres no admitidos'; return false; }
      if (_seen.has(id)) { _st.fallback = 'id repetido en la biblioteca local'; return false; }
      _seen.add(id);
      want.push({ folder, entry, id, type: _bibRowType(entry), sha: null });
    }
    _st.desired = want.length;

    // 1) Lista de la nube (sin layer_data ni miniaturas) ‖ huella SHA-256 de cada objeto local (CPU, en paralelo).
    const _tList = performance.now();
    const _q = `biblioteca?author_id=eq.${authorId}&select=id,layer_type,folder_id,folder_name,anim_url,content_sha`;
    const _listP = Promise.all([
      _get(`${_q}&folder_id=like.${workId}::*`),
      _get(`${_q}&folder_id=in.(__root__,__anim__)`),
    ]).then(v => ({ ok: true, v }), e => ({ ok: false, e }));
    const _tHash = performance.now();
    const _hashP = _sbPoolMap(want, 4, async w => {
      // El separador \u001f no puede aparecer sin escapar dentro del JSON: la unión es inequívoca.
      w.sha = await _sha256Hex(_bibEntryPayloadStr(w.entry) + '\u001f' + (w.entry.thumb || ''));
    }).then(() => null, e => e);
    const _lr = await _listP;
    _st.ms.list = Math.round(performance.now() - _tList);
    const _hashErr = await _hashP;
    _st.ms.hash = Math.round(performance.now() - _tHash);
    if (_hashErr) throw _hashErr;
    if (want.some(w => !w.sha)) { _st.fallback = 'no se pudo calcular la huella'; return false; }

    if (!_lr.ok) {
      const _msg = String((_lr.e && _lr.e.message) || _lr.e);
      // _get lanza «GET <ruta>: <estado> <cuerpo>». La ruta ya menciona content_sha, así que se mira SOLO el cuerpo:
      // 400/404 que habla de content_sha = la columna no existe (SQL sin ejecutar). Un error de red/5xx/401 no marca nada.
      const _m = _msg.match(/: (\d{3}) ([\s\S]*)$/);
      if (_m && (_m[1] === '400' || _m[1] === '404') && /content_sha/.test(_m[2])) {
        _bibShaOk = false; _bibShaFalseAt = Date.now(); _st.fallback = 'falta la columna content_sha en la tabla biblioteca';
      } else {
        _st.fallback = 'no se pudo listar la nube: ' + _msg.slice(0, 100);
      }
      return false;
    }
    const [_own, _leg] = _lr.v;
    if (!Array.isArray(_own) || !Array.isArray(_leg)) { _st.fallback = 'respuesta inesperada al listar'; return false; }
    if (_own.length >= 1000 || _leg.length >= 1000) { _st.fallback = 'demasiadas filas en la nube (≥1000)'; return false; }
    if (_own.concat(_leg).some(c => !c || typeof c.id !== 'string' || !_BIB_ID_OK.test(c.id))) { _st.fallback = 'la nube tiene ids con caracteres no admitidos'; return false; }
    _bibShaOk = true;

    // 2) Comparar. prevOwn = filas de ESTA obra (folder_id con prefijo); prevLegacy = filas antiguas sin prefijo.
    const prevOwn = new Map(_own.map(c => [c.id, c]));
    const prevLegacy = new Map(_leg.filter(c => !prevOwn.has(c.id)).map(c => [c.id, c]));
    // Cualquier fila de la nube por su id tal cual (con o sin prefijo): un objeto nuevo hereda el archivo de la
    // fila antigua que tenía su id SIN prefijo (igual que el modo completo con las filas que acababa de borrar).
    const prevAny = new Map([..._own, ...prevLegacy.values()].map(c => [c.id, c]));
    const _nz = v => (v == null ? '' : v);
    const toAdd = [], toReplace = [], keptRows = [];
    for (const w of want) {
      const c = prevOwn.get(w.id);
      if (!c) { toAdd.push({ w, c: null, why: 'new' }); continue; }
      const sameSha    = typeof c.content_sha === 'string' && c.content_sha === w.sha && c.layer_type === w.type;
      const sameFolder = c.folder_id === prefix + w.folder.id && _nz(c.folder_name) === _nz(w.folder.name);
      // Animación cuya fila en la nube NO tiene archivo pero el objeto sí puede darlo (en memoria o en IndexedDB):
      // se rehace para completarla, como hacía el modo completo en cada sincronización.
      const needBin = !!(w.entry.isGifAnim && !c.anim_url && (_bibEntryHasLocalApng(w.entry) || w.entry._apngIdbKey || w.entry.animKey));
      // v41.72 — la fila es la de siempre salvo que el objeto ahora lleva su orientación (ver _bibEntryPayloadStr): se reescribe la
      // fila (para que la nube la tenga) pero el archivo del bucket es el mismo ('meta'), igual que al cambiar de carpeta. La huella
      // «de antes» (payload sin orientación) solo se calcula aquí, para las filas que NO coinciden: el caso normal no paga nada.
      let metaOnly = false;
      if (!sameSha && !needBin && c.anim_url && c.layer_type === w.type && typeof c.content_sha === 'string' &&
          w.entry.isGifAnim && !w.entry.gcpProc && w.entry.orientation) {
        metaOnly = c.content_sha === await _sha256Hex(_bibEntryPayloadStr(w.entry, true) + '\u001f' + (w.entry.thumb || ''));
      }
      if (sameSha && sameFolder && !needBin) keptRows.push(c);
      else toReplace.push({ w, c, why: (sameSha && !needBin) ? 'folder' : (metaOnly ? 'meta' : 'content') });
    }
    const wantIds = new Set(want.map(w => w.id));
    const toRemove = _own.filter(c => !wantIds.has(c.id));
    const toLegacy = [...prevLegacy.values()];
    _st.cloud = _own.length + prevLegacy.size;
    _st.kept = keptRows.length; _st.added = toAdd.length;
    _st.replaced = toReplace.filter(x => x.why === 'content' || x.why === 'meta').length; _st.moved = toReplace.filter(x => x.why === 'folder').length;
    _st.removed = toRemove.length; _st.legacy = toLegacy.length;
    const delRows = [...toReplace.map(x => x.c), ...toRemove, ...toLegacy]; // filas de la nube que dejan de existir tal cual
    _st.mode = 'diferencias';
    if (!toAdd.length && !delRows.length) { _st.ok = true; return true; } // la nube ya es idéntica

    // 3) Preparar las filas a subir ANTES de tocar nada (si algo fallara aquí no se ha borrado nada).
    //    En el orden local (el orden de inserción es el que verá otro dispositivo) y de 3 en 3 (hay APNG pesados).
    const _up = new Map(); toAdd.forEach(x => _up.set(x.w.id, x)); toReplace.forEach(x => _up.set(x.w.id, x));
    const _tPrep = performance.now();
    const _built = await _sbPoolMap(want.filter(w => _up.has(w.id)).map(w => _up.get(w.id)), 3, async ({ w, c, why }) => {
      const entry = w.entry;
      let _animUrl = null;
      if (entry.isGifAnim) {
        if ((why === 'folder' || why === 'meta') && c && c.anim_url) {
          // Solo cambió de carpeta (o solo se añade la orientación a la fila): el archivo del bucket es el mismo, no se vuelve a subir.
          _animUrl = c.anim_url; _st.apngKept++;
        } else {
          _animUrl = await _bibEntryApngUpload(entry, _st);
          if (!_animUrl) {
            const _lg = prevAny.get(entry.id);
            _animUrl = await _bibAnimReuseOrIdb(entry, (c && c.anim_url) || (_lg && _lg.anim_url) || null, _st);
          }
        }
      }
      const _raw = _bibEntryPayloadStr(entry);
      const _ld = _raw.length >= _CZ_MIN ? await _czCompress(_raw) : _raw;
      return {
        id:          w.id,
        author_id:   authorId,
        layer_type:  w.type,
        layer_data:  _ld,
        anim_url:    _animUrl,
        thumb:       entry.thumb == null ? null : entry.thumb,
        folder_id:   prefix + w.folder.id,
        folder_name: w.folder.name == null ? null : w.folder.name,
        content_sha: w.sha,
      };
    });
    _st.ms.prep = Math.round(performance.now() - _tPrep);
    _st.rows = _built.length;

    // 4) Cambiar la nube. Una fila que se rehace (mismo id) exige DELETE antes que INSERT. Si no hay ninguna
    //    (solo objetos nuevos y/o eliminados) se inserta PRIMERO y se borra después: si el INSERT fallara no se
    //    ha borrado nada, y si fallara el borrado las filas sobrantes siguen listadas en el siguiente intento
    //    (con sus archivos, que así se limpian). Un fallo lanza; lo que ya se hizo es coherente: el siguiente
    //    intento vuelve a comparar contra lo que HAY en la nube y converge.
    const _delIds = delRows.map(c => c.id);
    const _runDelete = async () => {
      if (!_delIds.length) return;
      const _t = performance.now();
      for (let i = 0; i < _delIds.length; i += 40) await _bibDeleteIds(authorId, _delIds.slice(i, i + 40));
      _st.ms.del = Math.round(performance.now() - _t);
    };
    const _runPost = async () => {
      if (!_built.length) return;
      const _t = performance.now();
      await _bibPostRows(_built, _st);
      _st.ms.post = Math.round(performance.now() - _t);
    };
    if (toReplace.length) { await _runDelete(); await _runPost(); }
    else { await _runPost(); await _runDelete(); }
    _st.ok = true;

    // 5) Archivos del bucket que ya no cuelgan de ninguna fila (solo ahora que todo fue bien). Mejor esfuerzo.
    try {
      const _keepUrls = new Set([...keptRows.map(c => c.anim_url), ..._built.map(r => r.anim_url)].filter(Boolean));
      const _orphans = [...new Set(delRows.map(c => c.anim_url).filter(u => u && !_keepUrls.has(u)))];
      _st.orphans = _orphans.length;
      if (_orphans.length) {
        const _tOr = performance.now();
        await _sbPoolMap(_orphans, 4, u => _animDelete(u).catch(() => {}));
        _st.ms.orphans = Math.round(performance.now() - _tOr);
      }
    } catch(_e) { /* no bloquear si falla la limpieza */ }
    return true;
  }

  // Punto de entrada: sincroniza la biblioteca local de la obra con Supabase. Prefiere el modo por
  // diferencias; si no está disponible (o ante cualquier duda, antes de tocar nada) usa el modo completo.
  // Deja el desglose en window._sbLastBib (lo enseña el botón 🩺).
  async function bibSync(authorId, bibData, workId) {
    const _t0 = performance.now();
    const _st = window._sbLastBib = {
      ts: new Date().toISOString(), ok: false, mode: 'completo', fallback: null, rows: 0, upKB: 0, ms: {},
      apngUp: 0, apngKept: 0, apngIdb: 0, deleted: null, orphans: 0, error: null, contentSha: 'sin probar',
    };
    try {
      if (!workId) _st.fallback = 'sin id de obra';
      else if (_bibShaOk === false && Date.now() - _bibShaFalseAt < 60000) _st.fallback = 'falta la columna content_sha en la tabla biblioteca';
      else if (!_shaCapable()) _st.fallback = 'el navegador no ofrece crypto.subtle (contexto no seguro)';
      else if (await _bibSyncDelta(authorId, bibData, workId, _st)) return;
      await _bibSyncFull(authorId, bibData, workId, _st);
    } catch (e) {
      _st.error = String((e && e.message) || e).slice(0, 200);
      throw e;
    } finally {
      _st.contentSha = _bibShaOk === true ? 'activa' : (_bibShaOk === false ? 'no disponible (falta la columna content_sha)' : 'sin probar');
      _st.ms.total = Math.round(performance.now() - _t0);
    }
  }

  // Sincronización completa (modo de siempre): sube todos los items locales a Supabase.
  // folder_id se prefixa con workId:: para aislar por proyecto.
  //
  // v41.48 — misma semántica de siempre (borrar las filas de la obra y volver a insertar las locales),
  // con menos viajes y menos bytes. El guardado en nube de Alberto tardó 9,4 s solo en esta fase para 9
  // objetos de biblioteca. Medido con la nube simulada, el tiempo se iba en:
  //   · bibFetch bajaba la tabla ENTERA del autor (todas sus obras) solo para saber qué archivos del
  //     bucket quedaban huérfanos → ahora no se descarga nada: los DELETE devuelven (id, anim_url) de lo
  //     que borran, en la misma petición (el mismo truco de v41.46 para panel_layers);
  //   · los dos DELETE (obra + legacy) iban uno tras otro → ahora van a la vez;
  //   · los archivos huérfanos se borraban uno a uno ANTES de borrar las filas → ahora a la vez y
  //     DESPUÉS de que el INSERT haya tenido éxito (si el INSERT falla no se pierde ningún archivo).
  // Además corrige un riesgo de pérdida de datos: una animación cuya copia local solo guarda la CLAVE de
  // IndexedDB (la biblioteca «espejada» desde la nube en «Editar» no trae el APNG en memoria, solo
  // _apngIdbKey) se reinsertaba con anim_url=null y su archivo del bucket se borraba como «huérfano»: la
  // animación desaparecía de la nube. Ahora se conserva el anim_url que ya tenía esa fila en la nube y,
  // si no tenía ninguno, se intenta leer el APNG de IndexedDB para subirlo.
  // Deja el desglose de tiempos en window._sbLastBib (lo enseña el botón 🩺).
  async function _bibSyncFull(authorId, bibData, workId, _st) {
    _st.mode = 'completo';
    const prefix = workId ? workId + '::' : '';
    const folders = (bibData && bibData.folders) ? bibData.folders : [];
    const _jobs = [];
    for (const folder of folders) for (const entry of (folder.items || [])) _jobs.push({ folder, entry });

    // 1) Preparar las filas ANTES de tocar nada en la nube (si algo fallara aquí no se ha borrado nada).
    //    En paralelo de 3 en 3 (hay APNG pesados): el resultado conserva el orden de los items.
    const _tPrep = performance.now();
    const _built = await _sbPoolMap(_jobs, 3, async ({ folder, entry }) => {
        // APNG animado de biblioteca: subir al bucket 'anims' (si el objeto trae el binario en memoria)
        const _animUrl = await _bibEntryApngUpload(entry, _st);
        // Payload (ver _bibEntryPayloadStr): para GIF/APNG todo lo necesario para re-edición;
        // para items con fill, fillLayerData embebido en el payload.
        // Comprimir cualquier payload >=512 bytes antes de subir — mismo criterio
        // que _uploadPanels() para panel_layers (ver supabase-client.js ~línea 590).
        // Antes solo se comprimían las animaciones (isGifAnim); los grupos (que
        // pueden incluir varias capas con dataUrl de trazo/relleno/acuarela) se
        // subían siempre sin comprimir, con riesgo real de exceder el límite
        // práctico de tamaño de petición y fallar la sincronización sin avisar.
        const _ldRaw = _bibEntryPayloadStr(entry);
        const _ld = _ldRaw.length >= _CZ_MIN ? await _czCompress(_ldRaw) : _ldRaw;
        // BUG CORREGIDO — el cuello de botella real de "la biblioteca no
        // sincroniza" (reportado por Alberto tras varios intentos previos
        // que no llegaban a la causa). biblioteca.id es PRIMARY KEY GLOBAL
        // en Supabase (ver CARTA_SIGUIENTE_INSTANCIA_v12_58, SQL original de
        // la tabla) — a diferencia de folder_id, que sí lleva el prefijo
        // workId:: desde v12.73 para aislar por obra. La biblioteca está
        // pensada a propósito para reutilizarse ENTRE obras (mismo objeto,
        // mismo id local, usado en varias) — así que en cuanto ese id ya
        // está insertado en la nube desde OTRA obra (p.ej. "otra obra
        // distinta se guardó bien" que compartía recursos con esta), el
        // INSERT de ESTA obra choca con la clave ya existente. bibSync
        // manda todas las filas en una única petición POST — un solo choque
        // de clave hace fallar la subida ENTERA, sin relación con el
        // tamaño de nada (de ahí que ningún objeto pareciera "muy grande").
        // Se prefija también el id de fila con workId:: — igual que ya se
        // hace con folder_id — para que cada obra tenga su propia copia con
        // clave única en la nube. bibDownload deshace este mismo prefijo al
        // reconstruir el id local, con el mismo criterio que ya usa para
        // folder_id.
        return {
          entry,
          // animación sin binario local utilizable → se resuelve tras el borrado (paso 3)
          needAnim: !!(entry.isGifAnim && !_animUrl),
          row: {
            id:          prefix + entry.id,
            author_id:   authorId,
            layer_type:  _bibRowType(entry),
            layer_data:  _ld,
            anim_url:    _animUrl,
            thumb:       entry.thumb,
            folder_id:   prefix + folder.id,
            folder_name: folder.name,
          },
        };
    });
    const rows = _built.map(b => b.row);
    _st.ms.prep = Math.round(performance.now() - _tPrep);

    // 2) Borrar todos los rows existentes del autor/workId y luego insertar limpio
    // (merge-duplicates no borra los items que ya no existen en local).
    //
    // BUG CORREGIDO (biblioteca de una obra seguía sin sincronizar pese a que
    // ningún objeto se acerca al tamaño que sugería el aviso — confirmado con
    // el diagnóstico 🩺: 716 KB en total, el mayor 164 KB). Estos DELETE
    // usaban ".catch(()=>{})", el mismo patrón "tragar en silencio" que YA
    // se identificó y corrigió para _animDelete/_gifDelete (ver
    // _deleteWithRetry más arriba: token de sesión caducado → 401 en el
    // borrado → huérfanos, silenciado sin dejar rastro). Si ESTOS DELETE
    // fallan igual, las filas antiguas con el mismo id nunca se borran antes
    // del INSERT de más abajo — que sí lanza de verdad el error de bibSync —
    // y ese INSERT choca con la clave ya existente. _bibDeleteRows refresca
    // el token, reintenta una vez y deja constancia en consola si sigue
    // fallando, en vez de silenciarlo sin más.
    const _tDel = performance.now();
    const _delJobs = workId
      ? [
          // Borrar con prefijo
          ['biblioteca:' + workId, `author_id=eq.${authorId}&folder_id=like.${workId}::*`],
          // Borrar sin prefijo (legacy — no contienen '::'). PostgREST no soporta NOT LIKE directamente
          // en todos los contextos, así que borramos los que tienen folder_id exactamente '__root__' o
          // '__anim__', que son los únicos folder_id posibles sin prefijo
          ['biblioteca:legacy:' + authorId, `author_id=eq.${authorId}&folder_id=in.(__root__,__anim__)`],
        ]
      : [['biblioteca:todo:' + authorId, `author_id=eq.${authorId}`]];
    const _delRes = await Promise.all(_delJobs.map(([label, filter]) => _bibDeleteRows(label, filter)));
    const _old = [];
    _delRes.forEach(r => { if (r) _old.push(...r); });
    _st.deleted = _delRes.map(r => r ? r.length : null);
    _st.ms.del = Math.round(performance.now() - _tDel);

    // 3) Animaciones sin binario local utilizable (ver arriba): conservar el archivo que esa fila ya
    //    tenía en la nube; si no tenía ninguno, último recurso: leer el APNG de IndexedDB y subirlo.
    const _oldById = new Map(_old.map(o => [o.id, o]));
    for (const b of _built) {
      if (!b.needAnim) continue;
      const _prev = _oldById.get(b.row.id) || _oldById.get(b.entry.id);
      const _u = await _bibAnimReuseOrIdb(b.entry, _prev && _prev.anim_url, _st);
      if (_u) b.row.anim_url = _u;
    }

    if (!rows.length) {
      _st.ok = true;
    } else {
      // 4) INSERT. Refrescar el token justo antes — es la única petición de bibSync que de verdad
      // puede lanzar (ver más abajo), así que es la que más falta le hace llegar con un token fresco.
      if (window._authTryRefresh) await window._authTryRefresh();
      const _tPost = performance.now();
      const _body = JSON.stringify(rows);
      _st.rows = rows.length; _st.upKB = Math.round(_body.length / 1024);
      const r = await fetch(`${BASE}/biblioteca`, {
        method:  'POST',
        headers: { ..._hdrsUser(), 'Prefer': 'return=minimal' },
        body:    _body,
      });
      _st.ms.post = Math.round(performance.now() - _tPost);
      if (!r.ok) {
        const _errBody = await r.text();
        // Detalle completo del fallo real (no una suposición) — ver
        // window._edLastBibSyncError en editor.js/edCloudSave, mostrado en el
        // diagnóstico 🩺 ("Último error de bibSync").
        if (typeof window !== 'undefined') {
          window._edLastBibSyncError = { status: r.status, body: _errBody.slice(0, 2000), rows: rows.length, ts: new Date().toISOString() };
        }
        throw new Error(`bibSync: ${r.status} ${_errBody}`);
      }
      _st.ok = true;
    }

    // 5) Archivos del bucket que ya no cuelgan de ninguna fila (solo ahora que el INSERT tuvo éxito).
    //    En paralelo (4 a la vez); un fallo aquí nunca rompe la sincronización.
    try {
      const _keepUrls = new Set(rows.filter(r => r.anim_url).map(r => r.anim_url));
      const _orphans = [...new Set(_old.map(o => o.anim_url).filter(u => u && !_keepUrls.has(u)))];
      _st.orphans = _orphans.length;
      if (_orphans.length) {
        const _tOr = performance.now();
        await _sbPoolMap(_orphans, 4, u => _animDelete(u).catch(() => {}));
        _st.ms.orphans = Math.round(performance.now() - _tOr);
      }
    } catch(_e) { /* no bloquear si falla la limpieza */ }
  }

  // Descarga biblioteca desde Supabase y reconstruye la estructura de carpetas.
  async function bibDownload(authorId, workId) {
    const rows = await bibFetch(authorId, workId);
    const prefix = workId ? workId + '::' : '';
    const folderMap = new Map();
    for (const r of rows) {
      const rawFid = r.folder_id || '__root__';
      const fid  = prefix && rawFid.startsWith(prefix) ? rawFid.slice(prefix.length) : rawFid;
      const fname = r.folder_name || 'General';
      if (!folderMap.has(fid)) folderMap.set(fid, { id: fid, name: fname, items: [] });
      let ld = null;
      try {
        const _rld = await _czDecompress(r.layer_data);
        if (_rld && _rld.startsWith('gz:')) {
          // _czDecompress devolvió sin descomprimir — registrar
continue;
        }
        ld = JSON.parse(_rld);
      } catch(e) {
      }
      if (!ld) continue;
      // Reconstruir item: GIF/APNG animado o layer normal
      // Usar layer_type='gif' como fallback si ld.isGifAnim no está en JSON antiguo
      if (ld.isGifAnim || r.layer_type === 'gif') {
        // Descargar APNG desde bucket si tiene anim_url
        let _pngFrames = ld.pngFrames || null;
        let _apngSrc = null;
        if (r.anim_url && !ld.gcpProc) { // v41.64: una entrada por instrucciones no usa el APNG (si lo hubiera, es de una versión anterior de la fila)
          try {
            _apngSrc = await _animDownload(r.anim_url);
          } catch(e) { console.warn('bibDownload APNG:', e); }
        }
        // Deshacer el prefijo workId:: del id de fila (ver bibSync) —
        // mismo criterio que ya se usa arriba para folder_id/fid, para que
        // el id local reconstruido sea idéntico al que tenía antes de subir.
        const _rid = prefix && r.id.startsWith(prefix) ? r.id.slice(prefix.length) : r.id;
        const _animItem = {
          id:             _rid,
          timestamp:      new Date(r.created_at).getTime(),
          isGroup:        false,
          isGifAnim:      true,
          gifDataUrl:     ld.gifDataUrl,
          pngFrames:      _pngFrames,
          apngSrc:        _apngSrc,
          // v41.71 — SIN valores por defecto en estos tres: lo espejado debe devolver EXACTAMENTE el mismo payload (y la
          // misma huella content_sha) que tenía el objeto antes de subirlo. Un GIF guardado con «guardar en biblioteca»
          // no trae ningún gcp*; si el espejo le inyectaba 100/0/false, su huella dejaba de coincidir con la de la nube y
          // la primera sincronización tras pulsar «Editar» lo resubía entero (gifDataUrl incluido). Quien lo consume
          // ya trata «ausente» como el valor por defecto (insertar: «!= null» / «|| 100»; APNG: «|| 100»).
          gcpFrameDelay:  ld.gcpFrameDelay,
          gcpRepeatCount: ld.gcpRepeatCount,
          gcpStopAtEnd:   ld.gcpStopAtEnd,
          gcpLayersData:  ld.gcpLayersData  || null,
          gcpFramesData:  ld.gcpFramesData  || null,
          gcpLayerNames:  ld.gcpLayerNames  || null,
          normW:          ld.normW           || null,
          normH:          ld.normH           || null,
          layerData:      null,
          thumb:          r.thumb,
        };
        // v41.72 — orientación de origen de CUALQUIER animación (antes solo las «por instrucciones»; ver _bibEntryPayloadStr):
        // sin ella, al insertar la animación en una hoja de otra orientación no se convertía su tamaño (se deformaba).
        if (ld.orientation) _animItem.orientation = ld.orientation;
        // v41.64 — animación por instrucciones: lo que hace falta para pintarla sin fotogramas (ver _bibEntryPayloadStr).
        if (ld.gcpProc && ld.gcpProcGeo) {
          _animItem.gcpProc    = true;
          _animItem.gcpProcGeo = ld.gcpProcGeo;
          if (ld.gcpRasterW > 0 && ld.gcpRasterH > 0) { _animItem.gcpRasterW = ld.gcpRasterW; _animItem.gcpRasterH = ld.gcpRasterH; }
          if (Array.isArray(ld.gcpFrameHolds) && ld.gcpFrameHolds.length) _animItem.gcpFrameHolds = ld.gcpFrameHolds;
          if (ld.gcpRestartDelay)     _animItem.gcpRestartDelay = ld.gcpRestartDelay;
          if (ld.gcpStartDelay)       _animItem.gcpStartDelay = ld.gcpStartDelay;
          if (ld.gcpInvisBeforeStart) _animItem.gcpInvisBeforeStart = true;
          if (ld.gcpInvisAtEnd)       _animItem.gcpInvisAtEnd = true;
          if (ld.gcpInvisGradual === false) _animItem.gcpInvisGradual = false;
          if (ld.gcpCircularEnd)      _animItem.gcpCircularEnd = true;
        }
        folderMap.get(fid).items.push(_animItem);
      } else {
        // Extraer campos embebidos en el payload
        const _fillData    = ld._fillLayerData || null;
        const _orientation = ld._orientation   || null;
        const _isGroup     = ld._isGroup       || false;
        const _groupLayers = ld._layers        || null;
        const _layerDataClean = { ...ld };
        delete _layerDataClean._fillLayerData;
        delete _layerDataClean._orientation;
        delete _layerDataClean._isGroup;
        delete _layerDataClean._layers;
        // Deshacer el prefijo workId:: del id de fila (ver bibSync y la
        // misma corrección en la rama gif de arriba).
        const _rid = prefix && r.id.startsWith(prefix) ? r.id.slice(prefix.length) : r.id;
        const _item = {
          id:            _rid,
          timestamp:     new Date(r.created_at).getTime(),
          isGroup:       _isGroup,
          layerData:     _isGroup ? null : _layerDataClean,
          layers:        _isGroup ? _groupLayers : null,
          fillLayerData: _fillData,
          thumb:         r.thumb,
        };
        if (_orientation) _item.orientation = _orientation;
        folderMap.get(fid).items.push(_item);
      }
    }
    return { folders: [...folderMap.values()] };
  }

  // Lista todas las obras de un autor en Supabase (para sync multi-dispositivo)
  async function fetchWorksByAuthor(authorId) {
    if(!authorId) return [];
    const works = await _get(
      `works?author_id=eq.${authorId}&order=updated_at.desc` +
      `&select=id,title,author_name,genre,nav_mode,social,published,pending_review,updated_at,cover_url`
    ).catch(() => []);
    if(!works || !works.length) return [];
    // cover_url (con el texto horneado) si existe; respaldo al panel_order=0
    // (sin texto) solo para las obras que aún no lo tengan.
    const _needFallback = works.filter(w => !w.cover_url);
    let thumbMap = {};
    if (_needFallback.length) {
      try { thumbMap = await _fallbackThumbs(_needFallback); } catch(_) {}
    }
    return works.map(w => _workToComic(w, w.published, w.cover_url || thumbMap[w.id] || ''));
  }

  // Dispara la descarga+caché en R2 de una familia de Google Fonts a través
  // del worker (POST /fonts/fetch, requiere sesión — ver _hdrsWorker). Solo
  // se llama desde el buscador de fuentes del editor, nunca automáticamente.
  // Una vez cacheada queda servida en público para siempre (igual que gifs/
  // anims/covers) — _cxLoadExternalFont (editor.js/reader.js) es quien la
  // carga después, sin autenticación.
  async function fetchGoogleFont(family) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const r = await fetch(`${WORKER}/fonts/fetch`, {
      method:  'POST',
      headers: { ..._hdrsWorker(), 'Content-Type': 'application/json' },
      body:    JSON.stringify({ family }),
    });
    if (r.status === 507) throw await _sbQuotaFrom(r);     // v42.86: freno global del Worker (las subidas a la nube están en pausa)
    if (!r.ok) throw new Error(`fetchGoogleFont ${family}: ${r.status} ${await r.text()}`);
    return r.json();
  }

  // Catálogo de Google Fonts (nombre + categoría), cacheado por el propio
  // worker — ver GET /fonts/catalog, público, sin autenticación.
  async function fetchFontCatalog() {
    const r = await fetch(`${WORKER}/fonts/catalog`);
    if (!r.ok) throw new Error(`fetchFontCatalog: ${r.status} ${await r.text()}`);
    return r.json();
  }


  // ── v42.29 — Copia de seguridad del administrador ─────────────────────────────────────────────────────────────────────────
  // Llama a la función SQL public.admin_backup(op, arg) (ver sql/v42_29_backup_admin_1_funcion.sql). Solo la cuenta «admin» pasa la puerta de
  // esa función (la comprobación está en la base de datos, no aquí); cualquier otra recibe 403. PostgREST entrega el texto que
  // devuelve la función como una cadena JSON: aquí se desenvuelve y se devuelve el texto tal cual. Los errores llevan `.code`:
  //   quota (402, egress superado) · auth (401) · forbidden (403) · missing (404: falta ejecutar el SQL) · server (429/5xx: se reintenta)
  //   network / timeout (sin conexión o demasiado lento: se reintenta) · aborted (cancelado a mano) · bad (otro error 4xx)
  // v42.50: la misma llamada sirve a la restauración (public.admin_restore): `fn` = nombre de la función SQL; `opts.rawArg` = texto JSON YA
  // montado del argumento (para mandar filas de la copia tal cual, sin pasarlas por JSON.parse/stringify: así los enteros de 64 bits no se redondean).
  async function _adminRpc(fn, op, arg, opts) {
    opts = opts || {};
    const sig = opts.signal;
    const mk = (code, msg, status) => Object.assign(new Error(msg || code), { code, status });
    async function unaVez() {
      if (sig && sig.aborted) throw mk('aborted', 'cancelado');
      await _ensureFreshToken();
      const ctrl = new AbortController();
      let vencio = false;
      const timer = setTimeout(() => { vencio = true; ctrl.abort(); }, opts.timeoutMs || 120000);
      const alCancelar = () => ctrl.abort();
      if (sig) sig.addEventListener('abort', alCancelar, { once: true });
      let res, txt;
      try {
        res = await fetch(`${BASE}/rpc/${fn}`, { method: 'POST', headers: _hdrsUser(), body: (typeof opts.rawArg === 'string' ? '{"op":' + JSON.stringify(op) + ',"arg":' + opts.rawArg + '}' : JSON.stringify({ op, arg: arg || {} })), signal: ctrl.signal, cache: 'no-store' });
        txt = await _sbResText(res);          // anota los bytes en el libro de egress
      } catch (e) {
        if (sig && sig.aborted) throw mk('aborted', 'cancelado');
        throw mk(vencio ? 'timeout' : 'network', (e && e.message) || 'sin conexión');
      } finally { clearTimeout(timer); if (sig) sig.removeEventListener('abort', alCancelar); }
      if (res.ok) {
        try { const v = JSON.parse(txt); return typeof v === 'string' ? v : txt; } catch (_) { return txt; }
      }
      let msg = '';
      try { const j = JSON.parse(txt); msg = (j && (j.message || j.hint)) || ''; } catch (_) { msg = String(txt || '').slice(0, 200); }
      const st = res.status;
      if (st === 402) throw mk('quota', msg, st);
      if (st === 401) throw mk('auth', msg, st);
      if (st === 403) throw mk('forbidden', msg, st);
      if (st === 404) throw mk('missing', msg, st);
      if (st === 408 || st === 429 || st >= 500) throw mk('server', msg || ('HTTP ' + st), st);
      throw mk('bad', msg || ('HTTP ' + st), st);
    }
    try { return await unaVez(); }
    catch (e) {
      if (e && e.code === 'auth' && !(sig && sig.aborted)) {      // token caducado entre dos páginas: se renueva y se prueba una vez más
        if (window._authTryRefresh) { try { await window._authTryRefresh(); } catch (_) {} }
        return await unaVez();
      }
      throw e;
    }
  }
  const adminBackupRpc = (op, arg, opts) => _adminRpc('admin_backup', op, arg, opts);
  const adminRestoreRpc = (op, arg, opts) => _adminRpc('admin_restore', op, arg, opts);   // v42.50 (sql/v42_50_restaurar_admin_1_funcion.sql)

  // v42.50 — Restaurar archivos de R2 (animaciones, GIF y portadas) desde una copia: ¿existe ya? y subirlo con la sesión del administrador.
  // `path` = «anims/…», «gifs/…» o «covers/…» tal como lo cita la copia (ya codificado en la URL). Devuelven el código HTTP; quien llama decide.
  async function _xrHeadFile(path, signal) {
    const r = await fetch(`${WORKER}/${path}`, { method: 'HEAD', signal, cache: 'no-store' });
    return r.status;
  }
  async function _xrPutFile(path, bytes, type, signal) {
    if (window._authTryRefresh) { try { await window._authTryRefresh(); } catch (_) {} }
    const r = await fetch(`${WORKER}/${path}`, { method: 'PUT', headers: { ..._hdrsWorker(), 'Content-Type': type || 'application/octet-stream' }, body: bytes, signal });
    let why = '';
    if (!r.ok) { try { why = (await r.text()).slice(0, 120); } catch (_) {} }
    return { status: r.status, why };
  }

  // ── v42.87 — Eliminar la cuenta de verdad (ver Auth.deleteAccount en auth.js) ──────────────────────────────────────────────────────
  // Dos llamadas al servidor, SIEMPRE con el token que se acaba de conseguir al pedir la contraseña (no el de la sesión guardada), y en este
  // orden: primero los archivos de R2 (el Worker necesita que la cuenta aún exista para saber de quién son) y luego la base de datos.
  // Cada una se puede repetir sin daño si la siguiente falla. Devuelven {ok:true} o {ok:false, err:<clave de texto>}.

  // 1) POST /account/purge del Worker: borra de R2 los archivos de la cuenta (menos los que también usa otra cuenta). Un bucket grande no
  //    cabe en una llamada: el Worker contesta {done:false, next} y se le vuelve a llamar con ese «next» hasta que dice {done:true}.
  async function _accPurgeFiles(token) {
    let cursor = null;
    for (let i = 0; i < 400; i++) {                       // tope de seguridad (cada vuelta recorre hasta 8 000 archivos)
      let r = null, j = null;
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 45000);
      try {
        r = await fetch(`${WORKER}/account/purge`, {
          method: 'POST', cache: 'no-store', signal: ctl.signal,
          headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify(cursor ? { cursor } : {}),
        });
        try { j = await r.json(); } catch (_) {}
      } catch (_) { return { ok: false, err: 'errNoNetwork' }; }      // sin red o tiempo agotado
      finally { clearTimeout(tm); }
      if (r.status === 403 && j && j.error === 'admin_account') return { ok: false, err: 'deleteAccountAdmin' };
      if (!r.ok || !j || j.ok !== true) return { ok: false, err: 'deleteAccountFilesFail' };   // incluye un Worker sin actualizar o la función SQL sin instalar
      if (j.done === true) return { ok: true };
      // Falta por recorrer: solo se sigue si el Worker dice por dónde, y distinto de la vuelta anterior (si no, no avanza y se para)
      if (!j.next || typeof j.next !== 'object' || (cursor && JSON.stringify(j.next) === JSON.stringify(cursor))) return { ok: false, err: 'deleteAccountFilesFail' };
      cursor = j.next;
    }
    return { ok: false, err: 'deleteAccountFilesFail' };
  }

  // ¿Ya no existe el usuario de acceso? Se pregunta al servidor de cuentas con ese mismo token: si el usuario o su sesión ya no están,
  // responde 403 user_not_found / session_not_found. Cualquier otra respuesta (200, 5xx, red caída…) NO vale como «ya no existe».
  async function _accGone(token) {
    try {
      const r = await fetch(BASE.replace('/rest/v1', '/auth/v1') + '/user', { headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + token }, cache: 'no-store' });
      if (r.status !== 401 && r.status !== 403 && r.status !== 404) return false;
      let j = null; try { j = await r.json(); } catch (_) {}
      const txt = j ? [j.error_code, j.code, j.msg, j.message].join(' ').toLowerCase() : '';
      return /user_not_found|session_not_found|does not exist/.test(txt);
    } catch (_) { return false; }
  }

  // 2) La función SQL delete_my_account() (sql/v42_87_borrar_cuenta_1_instalar.sql): borra de una vez TODO lo de la cuenta en la base
  //    (obras, hojas, capas, textos, biblioteca, perfil) y su usuario de acceso, o nada. Si la respuesta no llega (se cae la red justo
  //    entonces) puede que SÍ se haya borrado: se pregunta antes de dar el error.
  async function _accDeleteData(token) {
    let r = null, j = null;
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 30000);
    try {
      r = await fetch(`${BASE}/rpc/delete_my_account`, {
        method: 'POST', cache: 'no-store', signal: ctl.signal,
        headers: { 'apikey': KEY, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: '{}',
      });
      try { j = await r.json(); } catch (_) {}
    } catch (_) { r = null; }
    finally { clearTimeout(tm); }
    if (r && r.ok) return { ok: true };
    if (!r) return (await _accGone(token)) ? { ok: true } : { ok: false, err: 'deleteAccountFail' };
    const msg = j ? [j.message, j.hint, j.details, j.code].join(' ') : '';
    if (/admin_account/.test(msg)) return { ok: false, err: 'deleteAccountAdmin' };
    return { ok: false, err: 'deleteAccountFail' };
  }

  // ── v42.85 — Cuota de almacenamiento online por cuenta: consultas (ver js/quota.js y js/admin-quota.js) ───────────────────────────────
  // Lo que ve la propia cuenta: GET /quota del Worker → {ok, admin, quota, custom, files, blobs, used, degraded} (bytes). null si el Worker
  // aún no lo ofrece (versión anterior) o no hay red: la app sigue como siempre y el Worker hace cumplir la cuota por su cuenta.
  async function _quotaMine() {
    try {
      if (window._authTryRefresh) await window._authTryRefresh();
      const r = await fetch(`${WORKER}/quota`, { headers: _hdrsWorker(), cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.ok ? j : null;
    } catch (_) { return null; }
  }
  // SOLO la cuenta «admin» (el Worker y las funciones SQL lo comprueban otra vez): uso de todas las cuentas y cuotas concedidas.
  // Devuelve {files: Map(uid→bytes), blobs: Map(uid→bytes), quotas: Map(uid→MB), defaultQuota, workerOk, sqlOk}. Lo que no se pueda leer
  // (Worker sin actualizar, SQL sin instalar) queda a null y se avisa en la pantalla; no es un error.
  async function _quotaAdminLoad() {
    await _ensureFreshToken();
    const H = _hdrsUser();
    const one = async (p) => { try { const r = await p; return r.ok ? await r.json() : null; } catch (_) { return null; } };
    const [usage, blobs, quotas, wLimits, wDefault] = await Promise.all([
      one(fetch(`${WORKER}/admin/usage`, { headers: _hdrsWorker(), cache: 'no-store' })),
      one(fetch(`${BASE}/rpc/admin_storage_blobs`, { method: 'POST', headers: H, body: '{}', cache: 'no-store' })),
      one(fetch(`${BASE}/storage_quotas?select=user_id,quota_mb`, { headers: H, cache: 'no-store' })),
      one(fetch(`${BASE}/work_size_limits?select=user_id,max_mb`, { headers: H, cache: 'no-store' })),    // v42.92: máximo de obra PROPIO de cada cuenta
      one(fetch(`${BASE}/work_size_default?select=max_mb`, { headers: H, cache: 'no-store' })),          // v42.92: máximo de obra GENERAL (una fila o ninguna)
    ]);
    const files = new Map(), bl = new Map(), q = new Map(), wl = new Map();
    if (usage && Array.isArray(usage.users)) usage.users.forEach(u => files.set(u.uid, Number(u.files) || 0));
    if (Array.isArray(blobs)) blobs.forEach(b => bl.set(b.user_id, Number(b.blob_bytes) || 0));
    if (Array.isArray(quotas)) quotas.forEach(x => q.set(x.user_id, Number(x.quota_mb)));
    if (Array.isArray(wLimits)) wLimits.forEach(x => wl.set(x.user_id, Number(x.max_mb)));
    const wd = Array.isArray(wDefault) && wDefault.length ? Number(wDefault[0].max_mb) : null;
    return { files, blobs: bl, quotas: q, defaultQuota: usage && Number(usage.defaultQuota) > 0 ? Number(usage.defaultQuota) : 500 * 1048576,
             workerOk: !!usage, sqlOk: Array.isArray(blobs) && Array.isArray(quotas),
             workLimits: wl, workDefault: wd > 0 ? wd : null, workSqlOk: Array.isArray(wLimits) && Array.isArray(wDefault),   // v42.92: workSqlOk=false → falta instalar sql/v42_92_limite_obra_1_instalar.sql
             bucket: usage && usage.bucket && typeof usage.bucket === 'object' ? usage.bucket : null };     // v42.86: null = Worker sin el freno global
  }
  // Cuota de una cuenta en MB (mb = null → vuelve a la de serie). Solo «admin»: la función SQL rechaza a cualquier otra cuenta.
  async function _quotaAdminSet(uid, mb, note) {
    await _ensureFreshToken();
    const r = await fetch(`${BASE}/rpc/admin_set_quota`, { method: 'POST', headers: _hdrsUser(), cache: 'no-store',
      body: JSON.stringify({ p_user: uid, p_mb: mb, p_note: note || null }) });
    if (!r.ok) {
      let m = ''; try { const j = await r.json(); m = (j && (j.message || j.hint)) || ''; } catch (_) {}
      throw new Error(m || ('HTTP ' + r.status));
    }
    return true;
  }
  // ── v42.92 — TAMAÑO MÁXIMO DE OBRA QUE SE PUEDE SUBIR A LA NUBE (sql/v42_92_limite_obra_1_instalar.sql; ver js/quota.js y js/admin-quota.js) ──
  // El máximo que vale para la propia cuenta, en MB: el propio de la cuenta si lo tiene, si no el general, si no 60 (función SQL my_work_limit_mb).
  // Devuelve {mb} · {missing:true} (la función no existe: SQL sin instalar o deshecho → valen los 60 MB de serie) · null (no se pudo saber: sin red, sin
  // sesión de nube…; la app sigue con el último valor conocido). Nunca lanza: un aviso informativo no debe romper nada.
  async function _workLimitMine() {
    try {
      await _ensureFreshToken();
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
      try {
        const r = await fetch(`${BASE}/rpc/my_work_limit_mb`, { method: 'POST', headers: _hdrsUser(), body: '{}', cache: 'no-store', signal: ctl.signal });
        if (r.status === 404) return { missing: true };                       // PostgREST: la función no existe
        if (!r.ok) return null;
        const n = Number(await r.json());
        return Number.isInteger(n) && n >= 1 && n <= 1048576 ? { mb: n } : null;
      } finally { clearTimeout(tm); }
    } catch (_) { return null; }
  }
  // Fijar el máximo de obra PROPIO de una cuenta (mb = null → vuelve al general) o el GENERAL (uid = null; mb = null → vuelve a 60 MB de serie).
  // Solo «admin»: las funciones SQL rechazan a cualquier otra cuenta.
  async function _workLimitAdminSet(uid, mb, note) {
    await _ensureFreshToken();
    const general = uid == null;
    const r = await fetch(`${BASE}/rpc/${general ? 'admin_set_work_limit_default' : 'admin_set_work_limit'}`, { method: 'POST', headers: _hdrsUser(), cache: 'no-store',
      body: JSON.stringify(general ? { p_mb: mb } : { p_user: uid, p_mb: mb, p_note: note || null }) });
    if (!r.ok) {
      let m = ''; try { const j = await r.json(); m = (j && (j.message || j.hint)) || ''; } catch (_) {}
      throw new Error(m || ('HTTP ' + r.status));
    }
    return true;
  }
  // v42.86 — FRENO GLOBAL DEL BUCKET (ver el Worker: «Freno global del bucket»). Una tanda de medición ahora (solo «admin»): POST /admin/measure.
  // fresh=true empieza una pasada nueva; sin él continúa la que haya a medias. Devuelve {ok, done, conflict, bucket}: el panel repite la llamada
  // hasta que done es true (un bucket grande se mide en varias tandas).
  async function _quotaAdminMeasure(fresh) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const r = await fetch(`${WORKER}/admin/measure${fresh ? '?fresh=1' : ''}`, { method: 'POST', headers: _hdrsWorker(), cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
    return j;
  }
  // Pone (on=true) o quita (on=false) el bloqueo manual de subidas de TODAS las cuentas (solo «admin»): POST /admin/brake. Devuelve {ok, bucket}.
  async function _quotaAdminBrake(on) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const r = await fetch(`${WORKER}/admin/brake`, { method: 'POST', headers: { ..._hdrsWorker(), 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ on: !!on }) });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
    return j;
  }
  // v42.88 — LIMPIEZA DE HUÉRFANOS (Worker: «Archivos huérfanos de R2»; solo «admin»).
  //   GET  /admin/orphans → {ok, graceDays, last, tracked, oldest}: lo último que se encontró (no recorre el bucket).
  //   POST /admin/orphans {mode:'scan'|'delete', confirm, force, cursor} → una tanda; el panel repite con «next» hasta que done sea true.
  // Si falla, el error lleva e.code (busy, sql_missing, forbidden, db_error, bad_refs, no_works, too_many_orphans, storage_failed, unauthorized,
  // not_admin, old_worker, cpu_limit, http_NNN…), e.body (la respuesta del Worker, si era JSON) y e.status.
  async function _orphansCall(method, payload) {
    if (window._authTryRefresh) await window._authTryRefresh();
    const init = { method, headers: _hdrsWorker(), cache: 'no-store' };
    if (payload) { init.headers = { ...init.headers, 'Content-Type': 'application/json' }; init.body = JSON.stringify(payload); }
    const r = await fetch(`${WORKER}/admin/orphans`, init);
    let txt = '', j = null; try { txt = await r.text(); j = JSON.parse(txt); } catch (_) {}
    if (r.ok && j && j.ok) return j;
    let code = 'http_' + r.status;
    if (j && j.ok === false && j.error) code = String(j.error);                              // lo que dice este Worker (503 sql_missing, 409 busy…)
    else if (r.status === 401) code = 'unauthorized';
    else if (r.status === 403) code = 'not_admin';
    else if (r.status === 400 && j && j.error === 'Ruta no permitida') code = 'old_worker';   // el Worker anterior no conoce esta ruta
    else if (!j && /1102|resource limits|exceeded/i.test(txt)) code = 'cpu_limit';            // Cloudflare cortó la petición por gastar demasiada CPU (plan Free: 10 ms)
    throw Object.assign(new Error(code), { code, status: r.status, body: j, detail: j ? '' : txt.slice(0, 120) });
  }
  const _orphansStatus = () => _orphansCall('GET');
  // mode 'scan' (solo marca y cuenta) o 'delete' (además borra lo que ya cumplió el plazo y se vuelve a comprobar); o = {cursor, force}
  const _orphansStep = (mode, o) => _orphansCall('POST', { mode, cursor: (o && o.cursor) || null, confirm: mode === 'delete' ? true : undefined, force: o && o.force ? true : undefined });
  // Vuelve a sumar los archivos de cada cuenta recorriendo el bucket (solo «admin»). Devuelve la respuesta del Worker.
  async function _quotaAdminRecount() {
    if (window._authTryRefresh) await window._authTryRefresh();
    const r = await fetch(`${WORKER}/admin/recount`, { method: 'POST', headers: _hdrsWorker(), cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (_) {}
    if (!r.ok || !j) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
    return j;
  }

    return { buildLocalReading, saveDraft, submitForReview, submitForReviewOnly, approveWork, unpublishWork, renameWork, deleteWork, deleteAuthorData, deleteAccountFiles: _accPurgeFiles, deleteAccountData: _accDeleteData, downloadDraftAsEditorData, fetchPendingWorks, fetchPublishedWorks, fetchPublishedWorksPage, fetchPublishedFacets, fetchWorksByIds, fetchWorksByAuthor, bibSync, bibDownload, bibProbe, bibStampGet, bibStampSet, fetchAllUsers, setUserRole, fetchGoogleFont, fetchFontCatalog, adminBackupRpc, adminRestoreRpc,
      // v42.45 — capas pesadas en R2 (ver «CAPAS PESADAS EN R2, POR CONTENIDO»). v42.49: escritura activada de serie (writeOn / setWrite) y
      // cortacircuitos (state / breakerReset). La herramienta que movió a R2 las capas que ya estaban en la base (v42.48) está en archivo/migracion-r2-v42-48/.
      xr: { isRef: _xrIsRef, fetchText: _xrFetchText, writeOn: _xrWriteOn, setWrite: _xrSetWrite, selfTest: xrSelfTest, min: _XR_MIN,
        state: _xrState, breakerReset: _xrBreakerReset,
        ensure: (sha, text) => _xrEnsure(sha, text, true), headFile: _xrHeadFile, putFile: _xrPutFile,          // v42.50: restaurar capas pesadas y archivos de R2 desde una copia (ensure pregunta siempre a R2)
        worker: WORKER, storage: STORAGE },            // v42.49: la copia de seguridad necesita las URL del Worker de R2 y de Storage de Supabase
      // v42.85 — cuota de almacenamiento online por cuenta
      quotaMine: _quotaMine, quotaAdminLoad: _quotaAdminLoad, quotaAdminSet: _quotaAdminSet, quotaAdminRecount: _quotaAdminRecount,
      // v42.92 — tamaño máximo de obra que se puede subir a la nube (editable por «admin», en general y por autor)
      workLimitMine: _workLimitMine, workLimitAdminSet: _workLimitAdminSet,
      // v42.86 — freno global del bucket (medir ahora y bloqueo manual de subidas)
      quotaAdminMeasure: _quotaAdminMeasure, quotaAdminBrake: _quotaAdminBrake,
      // v42.88 — archivos huérfanos de R2 (buscar y borrar los que ya no usa nadie)
      orphansStatus: _orphansStatus, orphansStep: _orphansStep };
})();
