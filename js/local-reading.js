/* ============================================================
   local-reading.js (v42.82) — Leer y compartir obras sin subirlas
   a la nube. Lo comparten la app y el lector externo.

   La app deja la obra preparada en este dispositivo (IndexedDB
   «cxReaderLocal») y abre reader/index.html?local=<clave>:
     · kind 'work' → obra propia: las mismas filas que tendría en
       la nube (SupabaseClient.buildLocalReading), sin subir nada.
     · kind 'file' → archivo de obra recibido (.html): su contenido
       se lee SOLO como datos (JSON.parse); nunca se ejecuta nada
       de lo que traiga el archivo.
   El lector únicamente usa CxLocal.get(); el resto es de la app.
   ============================================================ */
(function () {
  'use strict';

  const DB = 'cxReaderLocal', STORE = 'works';
  // Lo preparado ocupa tanto como la obra: al preparar otra se borra lo anterior, salvo lo muy reciente
  // (puede haber otra pestaña del lector arrancando).
  const KEEP_MS = 10 * 60 * 1000;
  let _dbP = null;

  function openDb() {
    if (_dbP) return _dbP;
    _dbP = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
      r.onsuccess = () => {
        const d = r.result;
        d.onversionchange = () => { d.close(); _dbP = null; };
        d.onclose = () => { _dbP = null; };
        res(d);
      };
      r.onerror = () => rej(r.error);
    });
    _dbP.catch(() => { _dbP = null; });
    return _dbP;
  }
  // Una transacción: run(almacén) puede devolver una petición cuyo resultado es el valor de la promesa.
  function tx(mode, run) {
    return openDb().then(d => new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      let out;
      t.oncomplete = () => res(out);
      t.onabort = t.onerror = () => rej(t.error);
      const rq = run(t.objectStore(STORE));
      if (rq) rq.onsuccess = () => { out = rq.result; };
    }));
  }
  const get = key => tx('readonly', s => s.get(key)).then(v => v || null);
  const del = key => tx('readwrite', s => { s.delete(key); });
  const trim = keep => tx('readwrite', s => {
    const rq = s.openCursor();
    rq.onsuccess = () => {
      const c = rq.result;
      if (!c) return;
      if (c.key !== keep && !(Date.now() - ((c.value && c.value.at) || 0) < KEEP_MS)) c.delete();
      c.continue();
    };
  });
  async function put(key, rec) {
    rec.at = Date.now();
    await trim(key).catch(() => {});
    try { await tx('readwrite', s => { s.put(rec, key); }); }
    catch (_) { // sin sitio: fuera todo lo preparado antes y otro intento
      await tx('readwrite', s => { s.clear(); });
      await tx('readwrite', s => { s.put(rec, key); });
    }
  }

  // ── Archivo de obra recibido ─────────────────────────────────
  // Es el que genera el lector (_buildStandaloneBundle): la obra va en la primera etiqueta que asigna
  // window.__EMBEDDED_WORK__. Se recorta ese texto y se interpreta como JSON; el resto del archivo se ignora.
  const MARK = '<script>window.__EMBEDDED_WORK__ = ';
  const fail = code => Object.assign(new Error(code), { code });
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

  const PANEL_KEYS = ['panel_order', 'orientation', 'text_mode', 'nav', 'data_url'];
  function parseShared(text) {
    const i = text.indexOf(MARK);
    if (i < 0) throw fail('format');
    const a = i + MARK.length, b = text.indexOf('<' + '/script>', a);
    if (b < 0) throw fail('damaged');
    let d;
    try { d = JSON.parse(text.slice(a, b).trim().replace(/;$/, '')); } catch (_) { throw fail('damaged'); }
    if (!isObj(d) || !Array.isArray(d.panels)) throw fail('damaged');
    const panels = d.panels.filter(p => isObj(p) && !p.isCredits).map((p, n) => {
      const out = { id: str(p.id, 80) || ('p' + n) };
      PANEL_KEYS.forEach(k => { if (p[k] !== undefined) out[k] = p[k]; });
      out.layers = (Array.isArray(p.layers) ? p.layers : []).filter(isObj);
      out.texts = (Array.isArray(p.texts) ? p.texts : []).filter(isObj);
      return out;
    });
    if (!panels.length) throw fail('damaged');
    const snap = {
      title: str(d.title, 300), author: str(d.author, 200), social: str(d.social, 500),
      navMode: str(d.navMode, 20) || 'fixed', savedAt: str(d.savedAt, 40), panels,
    };
    // identificador propio (para retomar la lectura donde se dejó), nunca el que diga el archivo
    snap.workId = 'file-' + hash(snap.title + '|' + snap.author + '|' + snap.savedAt + '|' + panels.length);
    return snap;
  }

  // ── Desde la app ─────────────────────────────────────────────
  const T = (key, vars) => I18n.t(key, vars);
  let _busy = false;

  function openReader(key, share) {
    const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (fs) sessionStorage.setItem('cx_was_fs', '1');
    else sessionStorage.removeItem('cx_was_fs');
    const url = 'reader/index.html?local=' + encodeURIComponent(key) + (share ? '&share=1' : '') + (fs ? '&fs=1' : '');
    // Si preparar la obra ha tardado, el navegador ya no deja abrir una pestaña por su cuenta: se pide un toque más.
    const ua = navigator.userActivation;
    if (ua && !ua.isActive && !_rdSameWindow()) appConfirm(T('local_ready'), () => _openReaderTab(url), T('local_openBtn'));
    else _openReaderTab(url);
  }

  async function _readerStoredOffline() {
    try { return !!(window.caches && await caches.match(new URL('reader/index.html', location.href).href)); } catch (_) { return false; }
  }

  async function withOverlay(job) {
    if (_busy) return;
    _busy = true;
    try {
      // v42.94: sin red, la lectura local funciona si el service worker tiene guardado el lector (sw.js lo precachea al instalar la app);
      // si no (primera visita, navegador sin service worker…) el lector se carga de la web y hace falta conexión.
      if (navigator.onLine === false && !(await _readerStoredOffline())) { appAlert(T('local_needNet')); return; }
      _cxLoadOverlayShow(T('local_preparing'));
      let done;
      try { done = await job(); }
      finally { _cxLoadOverlayHide(); }
      openReader(done.key, done.share);
    } catch (e) {
      console.warn('[lectura local]', e);
      const code = e && e.code;
      appAlert(T(code === 'format' ? 'local_notComxow' : code === 'damaged' ? 'local_damaged' : code === 'empty' ? 'local_empty' : 'local_fail'));
    } finally { _busy = false; }
  }

  // Obra del dispositivo: leer (share=false) o crear el archivo para compartirla (share=true).
  function openWork(comicId, share) {
    return withOverlay(async () => {
      try { if (window._authAdoptPromise) await window._authAdoptPromise; } catch (_) {} // ver _mcOpenWorkForEdit
      const comic = await WorkStore.getByIdFull(comicId);
      if (!comic) throw fail('empty');
      const data = await SupabaseClient.buildLocalReading(comic, (done, total) => {
        _cxLoadOverlayUpdate(T('local_preparingPage', { done, total }));
      });
      if (!data.panels.length) throw fail('empty');
      const key = 'w-' + comicId;
      await put(key, Object.assign({ kind: 'work' }, data));
      return { key, share: !!share };
    });
  }

  // Archivo recibido (elegido con «Abrir» en Mis obras).
  function openFile(file) {
    return withOverlay(async () => {
      const snapshot = parseShared(await file.text());
      const key = 'f-' + snapshot.workId;
      await put(key, { kind: 'file', snapshot });
      return { key, share: false };
    });
  }

  // La obra se ha borrado: lo preparado para leerla, también.
  function forget(comicId) { return del('w-' + comicId).catch(() => {}); }

  window.CxLocal = { get, openWork, openFile, forget, parseShared };
})();
