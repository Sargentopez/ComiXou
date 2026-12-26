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
   storage.js  v5.0
   Índice ligero en localStorage + editorData en OPFS.
   Sin cambios en la API síncrona existente — solo se añade
   getByIdFull() async para leer editorData completo.
   PC: primera vez pide carpeta visible (File System Access API).
   Android: OPFS silencioso, sin petición de permisos.
   ============================================================ */

const WorkStore = (() => {
  const KEY  = 'cs_comics';
  const CH   = 'cx_comics_change';

  /* ── Canal de difusión entre pestañas / vistas ── */
  let _bc = null;
  try { _bc = new BroadcastChannel(CH); } catch(e) {}

  function _emit(type, id) {
    window.dispatchEvent(new CustomEvent('cx:store', { detail: { type, id } }));
    try { _bc && _bc.postMessage({ type, id }); } catch(e) {}
  }

  if (_bc) {
    _bc.onmessage = (e) => {
      window.dispatchEvent(new CustomEvent('cx:store', { detail: e.data }));
    };
  }

  /* ── Índice en localStorage (solo metadatos, sin editorData) ── */
  function _stripHeavy(comic) {
    // Eliminar campos grandes antes de guardar en localStorage
    const c = { ...comic };
    delete c.editorData;
    // panels: conservar solo metadatos, eliminar dataUrl grande
    if (c.panels && c.panels.length) {
      c.panels = c.panels.map((p, i) => {
        if (i === 0 && p.dataUrl) {
          // Primer panel: guardar aparte en OPFS, aquí solo flag
          return { ...p, _hasDataUrl: true, dataUrl: null };
        }
        return { ...p, dataUrl: null };
      });
    }
    // coverDataUrl: misma imagen pesada (JPEG en base64) que panels[0].dataUrl,
    // solo que con el texto horneado — se guarda aparte en OPFS (ver
    // _opfsWrite), no aquí. Sin este recorte, el índice de localStorage
    // (un único JSON con TODAS las obras) puede superar la cuota y el
    // guardado del índice entero falla en silencio (saveAll solo hace
    // console.error, no lanza) — la miniatura se ve en blanco porque los
    // metadatos nunca llegaron a escribirse de verdad.
    if (c.coverDataUrl) c._hasCoverDataUrl = true;
    delete c.coverDataUrl;
    // v41.69 — localEditorData = copia de la versión local anterior (botón «Recuperar versión del dispositivo»),
    // que «Editar» deja al descargar la nube sobre una copia local (my-works.js, _mcOpenWorkForEdit). Esa copia
    // viaja en ESTE índice de localStorage, que tiene ~5 M de caracteres para TODAS las obras: con una obra pesada
    // (decenas de MB) el índice entero superaba la cuota, no se guardaba NADA de ese guardado (ni cloudOnly, ni
    // localSavedAt, ni el título…) y salía el aviso «Sin espacio: reduce el tamaño de las imágenes o elimina
    // páginas» justo antes de que la obra se abriera con normalidad (Alberto: «me dice que aligere la obra»).
    // Si la copia no cabe se descarta (antes tampoco quedaba: se perdía junto con el resto del guardado).
    if (c.localEditorData && _cxOverChars(c.localEditorData, _LOCAL_BACKUP_MAX_CHARS)) c.localEditorData = null;
    return c;
  }

  // ¿Ocupa `v` (datos JSON) más de `cap` caracteres? Cota inferior del JSON, sin serializar: recorre el árbol y se
  // detiene en cuanto pasa del tope (una obra pesada se descarta tras mirar sus primeras imágenes, sin construir
  // una cadena de decenas de MB solo para medirla).
  const _LOCAL_BACKUP_MAX_CHARS = 1200000;
  function _cxOverChars(v, cap) {
    let n = 0, steps = 0;
    const st = [v];
    while (st.length) {
      const x = st.pop();
      if (typeof x === 'string') n += x.length + 2;
      else if (x && typeof x === 'object') {
        if (Array.isArray(x)) { n += 2 + x.length; for (let i = 0; i < x.length; i++) st.push(x[i]); }
        else for (const k in x) { n += k.length + 4; st.push(x[k]); }
      } else n += 5;
      if (n > cap || ++steps > 4000000) return true;
    }
    return false;
  }

  function getAll() {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  }

  function saveAll(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch(e) {
      if (e.name === 'QuotaExceededError' || e.code === 22) {
        window.dispatchEvent(new CustomEvent('cx:storage:quota', { detail: { size: JSON.stringify(list).length } }));
        console.error('[WorkStore] localStorage lleno:', e);
      } else { throw e; }
    }
  }

  function getById(id) {
    return getAll().find(c => c.id === id) || null;
  }

  // Pide al navegador que el almacenamiento de este sitio sea "persistente"
  // (no elegible para borrado automático bajo presión de espacio) — reduce
  // el riesgo de que el navegador borre IndexedDB/OPFS/localStorage sin que
  // el autor haya hecho nada. Se pide UNA sola vez por navegador (no en
  // cada guardado) y en el momento de guardar datos reales — nunca al
  // arrancar la app — porque en Firefox esta llamada puede mostrar un
  // permiso emergente al autor, y pedirlo sin contexto (nada más abrir la
  // app) resultaría confuso y con más probabilidad de ser rechazado.
  // En Chrome/Edge nunca muestra ningún emergente (lo decide solo, según
  // uso de la app) — pedirlo aquí no tiene coste en esos navegadores.
  let _persistAsked = false;
  function _requestPersistentStorageOnce() {
    if (_persistAsked) return;
    if (localStorage.getItem('cx_persist_asked') === '1') { _persistAsked = true; return; }
    _persistAsked = true;
    try {
      if (navigator.storage && navigator.storage.persist && navigator.storage.persisted) {
        navigator.storage.persisted().then(already => {
          if (already) { localStorage.setItem('cx_persist_asked', '1'); return; }
          navigator.storage.persist().finally(() => {
            try { localStorage.setItem('cx_persist_asked', '1'); } catch(_e) {}
          });
        }).catch(() => {});
      }
    } catch(_e) {}
  }

  // save() devuelve Promise — permite await cuando se necesita garantizar OPFS escrito
  function save(comic) {
    const list = getAll();
    const idx  = list.findIndex(c => c.id === comic.id);
    const light = _stripHeavy(comic);
    // v41.43: cualquier escritura del archivo pesado (editorData) deja en él el estado
    // de sincronización con la nube de cada hoja (pd._dirtyCloud, ver
    // _edSaveProjectInner) — es lo que manda, así que se anula el estado «posterior»
    // que el guardado en nube anota solo en el índice ligero (ver updateMeta y
    // cloudSync en edLoadProject).
    if (comic.editorData) light.cloudSync = null;
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...light, updatedAt: new Date().toISOString() };
    } else {
      list.push({ ...light, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }
    saveAll(list);
    _emit('save', comic.id);
    _requestPersistentStorageOnce();

    // Guardar editorData en OPFS — devolver Promise para que el llamador pueda hacer await
    const _opfsPromise = (comic.editorData || (comic.panels && comic.panels[0] && comic.panels[0].dataUrl))
      ? _opfsWrite(comic.id, comic).catch(e => console.warn('[WorkStore] OPFS write:', e))
      : Promise.resolve();

    // Backup en carpeta visible PC (async, no bloquea)
    _fsWrite(comic.id, comic).catch(() => {});

    return _opfsPromise.then(() => comic);
  }

  // v41.43 — actualiza SOLO campos ligeros del registro (índice en localStorage),
  // sin tocar ni leer el archivo pesado de OPFS. Para cambios de metadatos que
  // antes obligaban a releer y reescribir la obra ENTERA (decenas de MB) solo para
  // cambiar un par de campos: p.ej. tras subir a la nube, anotar supabaseId /
  // cloudSavedAt / cloudSync. `patch` no debe contener editorData/panels/portada.
  // v41.86: opts.keepUpdatedAt — no toca updatedAt (para cambios que no son una edición de la obra, como el
  // renombrado automático de un «Sin título» repetido: no debe reordenar «Mis obras» ni alterar la fecha con la
  // que se compara con la nube).
  function updateMeta(id, patch, opts) {
    const list = getAll();
    const idx  = list.findIndex(c => c.id === id);
    if (idx < 0) return false;
    list[idx] = { ...list[idx], ...patch, updatedAt: (opts && opts.keepUpdatedAt) ? list[idx].updatedAt : new Date().toISOString() };
    saveAll(list);
    _emit('save', id);
    return true;
  }

  function remove(id) {
    saveAll(getAll().filter(c => c.id !== id));
    // v42.87 — devuelve una promesa que se cumple cuando acaba el borrado de los archivos pesados; los que no la esperan no notan nada
    // (los errores ya se tragan aquí). La necesita eliminar la cuenta: esas rutinas asíncronas leen la sesión para saber en qué carpeta
    // borrar, así que la sesión NO puede cerrarse hasta que terminen (antes se cerraba en el acto y los archivos de la cuenta se quedaban).
    const done = Promise.all([_opfsDelete(id).catch(() => {}), _fsDelete(id).catch(() => {})]);
    _purgeLocalData(id);
    _emit('remove', id);
    return done;
  }

  // v42.87 — Quitar de ESTE dispositivo todo lo de una cuenta que se acaba de eliminar: sus obras con todo lo que cuelga de ellas (archivos
  // pesados, borrador, fotogramas, biblioteca), lo que quede suelto en su carpeta del almacenamiento privado del navegador (OPFS) y las
  // marcas de sincronización de su biblioteca. Espera a que termine: hay que llamarlo ANTES de cerrar la sesión (ver remove). Devuelve
  // cuántas obras quitó. Las obras de invitado y las de otras cuentas del dispositivo no se tocan.
  async function removeAllOfUser(userId) {
    if (!userId) return 0;
    const mine = getAll().filter(c => c.userId === userId);
    await Promise.all(mine.map(c => Promise.resolve().then(() => remove(c.id)).catch(() => {})));
    try {
      if (navigator.storage && navigator.storage.getDirectory) {
        const root = await navigator.storage.getDirectory();
        const base = await root.getDirectoryHandle('comixou');
        await base.removeEntry(String(userId).replace(/[^a-zA-Z0-9_-]/g, '_'), { recursive: true });
      }
    } catch (_) { /* esta cuenta no tenía carpeta, o el navegador no ofrece OPFS */ }
    try {
      const pre = 'cx_bib_synced_hash_' + userId + '_';
      Object.keys(localStorage).filter(k => k.indexOf(pre) === 0).forEach(k => localStorage.removeItem(k));
    } catch (_) {}
    return mine.length;
  }

  // Borra todos los datos locales asociados a una obra:
  // biblioteca IDB, autosave IDB, frames de animación IDB y localStorage.
  function _purgeLocalData(id) {
    if (!id) return;
    // Obtener userId para construir las claves con prefijo correcto
    const _uid = (() => {
      try {
        const s = JSON.parse(localStorage.getItem('cs_session') || 'null');
        return (s && s.id) ? String(s.id).replace(/[^a-zA-Z0-9_-]/g, '_') : '_anon_';
      } catch(_) { return '_anon_'; }
    })();

    // 1. localStorage: biblioteca y cualquier clave con el id
    const _bibKey = 'cs_biblioteca_' + id;
    localStorage.removeItem(_bibKey);
    // v40.49: revisión de la nube en la que se basaba la copia local (ver getCloudRev)
    try { localStorage.removeItem('cx_cloud_rev_' + id); } catch(_) {}

    // 2. IDB biblioteca (cxBiblioteca): clave = cs_biblioteca_{comicId}
    // Usar el singleton _bibDb del editor si está disponible para evitar conflictos
    try {
      const _delFromBibDb = db => {
        if (db && db.objectStoreNames.contains('bib')) {
          try { db.transaction('bib', 'readwrite').objectStore('bib').delete(_bibKey); } catch(_) {}
        }
      };
      if (window._bibDb) {
        _delFromBibDb(window._bibDb);
      } else {
        const _r = indexedDB.open('cxBiblioteca', 1);
        _r.onsuccess = e => _delFromBibDb(e.target.result);
      }
    } catch(_) {}

    // 3. IDB autosave (cxAutosave): clave = {userId}_{comicId}
    const _autosaveKey = _uid + '_' + id;
    try {
      // v40.49: SIN número de versión. Desde v39.65 el editor abre 'cxAutosave' en
      // versión 2; pedir aquí la 1 daba VersionError y este borrado no se hacía
      // nunca (quedaban autoguardados huérfanos de obras ya eliminadas). Sin
      // versión se abre la que haya. Se cierra la conexión al terminar: una
      // conexión olvidada bloquearía la próxima actualización de esquema.
      const _r2 = indexedDB.open('cxAutosave');
      _r2.onsuccess = e => {
        const db = e.target.result;
        try {
          if (db.objectStoreNames.contains('saves')) {
            const tx = db.transaction('saves', 'readwrite');
            tx.objectStore('saves').delete(_autosaveKey);
            // Compatibilidad: borrar también clave sin prefijo (versiones anteriores)
            tx.objectStore('saves').delete(id);
            tx.oncomplete = tx.onerror = tx.onabort = () => { try { db.close(); } catch(_) {} };
          } else { db.close(); }
        } catch(_) { try { db.close(); } catch(__) {} }
      };
    } catch(_) {}

    // 4. IDB frames de animación (cxAnims): clave = {userId}__{comicId}_{pi}_{li}
    // Borrar todas las entradas que contengan el comicId en la clave
    //
    // BUG CORREGIDO (v38.34 — verificado con test real: sin _animPrefix3, una
    // obra con un objeto animado recién insertado (frames externalizados por
    // _asExternalize en editor.js con clave "as_{comicId}_...", ver
    // _edAutosaveWrite) dejaba esos frames huérfanos en cxAnims al borrar la
    // obra por cualquier vía que NO pase por el _edAutosaveClear() explícito
    // del editor (p.ej. "Eliminar" desde Mis obras, o borrado desde el panel
    // de administración) — _edAutosaveClear() ya cubre este prefijo, pero
    // _purgeLocalData (la rutina central que usan TODAS las vías de borrado)
    // no lo cubría.
    const _animPrefix1 = _uid + '__' + id + '_';        // nuevo formato (capas ya guardadas)
    const _animPrefix3 = _uid + '__as_' + id + '_';     // frames externalizados por autoguardado
    const _animPrefix2 = id + '_';                       // formato antiguo (compatibilidad)
    try {
      const _r3 = indexedDB.open('cxAnims', 1);
      _r3.onsuccess = e => {
        try {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('anims')) return;
          const tx  = db.transaction('anims', 'readwrite');
          const st  = tx.objectStore('anims');
          const req = st.openCursor();
          req.onsuccess = ev => {
            const cursor = ev.target.result;
            if (!cursor) return;
            const k = String(cursor.key);
            if (k.startsWith(_animPrefix1) || k.startsWith(_animPrefix2) || k.startsWith(_animPrefix3)) cursor.delete();
            cursor.continue();
          };
        } catch(_) {}
      };
    } catch(_) {}
  }

  // Seguridad: la obra debe pertenecer al usuario actual (compartido por
  // getByIdFull y getCover).
  function _ownsMeta(meta) {
    const _sess = (() => { try { return JSON.parse(localStorage.getItem('cs_session') || 'null'); } catch(_) { return null; } })();
    if (_sess && _sess.id && meta.userId && meta.userId !== '_anon_' && meta.userId !== _sess.id && meta.username !== _sess.username) {
      console.warn('[WorkStore] Acceso denegado: obra pertenece a otro autor.');
      return false;
    }
    return true;
  }

  /* ── v41.43 — Entrega de la obra ya leída (evita leer DOS veces el archivo al editar) ──
     "Editar" en Mis obras ya lee la obra entera (para decidir si descargar de la nube,
     ver _mcOpenWorkForEdit) y, justo después, el editor (edLoadProject) la volvía a
     leer y parsear entera: en una obra de decenas de MB, la lectura + JSON.parse
     duplicada cuesta del orden de 1 s en un móvil medio. Ranura única, con caducidad
     y comprobada contra el registro ligero (updatedAt): si algo ha guardado la obra
     entretanto, no se usa y se vuelve a leer como siempre. */
  let _stash = null;
  function stashFull(comic) {
    if (!comic || !comic.id || !comic.editorData) return;
    const meta = getById(comic.id);
    if (!meta) return;
    const s = { id: comic.id, stamp: meta.updatedAt || null, comic };
    _stash = s;
    setTimeout(() => { if (_stash === s) _stash = null; }, 120000); // no retener decenas de MB si no se usa
  }
  function _takeStash(id) {
    const s = _stash;
    _stash = null;
    if (!s || s.id !== id) return null;
    const meta = getById(id);
    if (!meta || (meta.updatedAt || null) !== s.stamp) return null; // algo la ha guardado entretanto
    const c = s.comic;
    return { ...meta, editorData: c.editorData, panels: c.panels || [], coverDataUrl: c.coverDataUrl || null };
  }

  /* ── getByIdFull: async — devuelve comic completo con editorData ── */
  async function getByIdFull(id, opts) {
    const meta = getById(id);
    if (!meta) return null;
    // Seguridad: verificar que la obra pertenece al usuario actual
    if (!_ownsMeta(meta)) return null;
    if (opts && opts.useStash) {
      const _s = _takeStash(id);
      if (_s) return _s;
    }
    try {
      const full = await _opfsRead(id);
      if (full) return { ...meta, ...full };
    } catch(e) {}
    return meta;
  }

  /* ── v41.43 — Portada/miniatura SIN leer el archivo pesado ──
     "Mis obras" solo necesita la imagen de portada, pero su única fuente era el
     archivo pesado entero (editorData + todas las hojas): tras CADA guardado se
     releía y parseaba completo solo para pintar un cuadrado de 72 px. Ahora
     _opfsWrite deja un archivito aparte (<id>.cover.txt, solo la URL de datos) y
     esto lo lee directamente. Obras guardadas antes de v41.43 no lo tienen: la
     primera vez se lee el archivo pesado y se deja creado el pequeño. */
  async function getCover(id) {
    const meta = getById(id);
    if (!meta || !_ownsMeta(meta)) return '';
    const c = await _opfsReadCover(id);
    if (c !== null) return c;
    try {
      const full = await _opfsRead(id);
      if (!full) return '';
      const url = full.coverDataUrl || (full.panels && full.panels[0] && full.panels[0].dataUrl) || '';
      const dir = await _opfsRoot();
      if (dir) await _opfsWriteCover(dir, id, url);
      return url;
    } catch(e) { return ''; }
  }

  /* ── v41.43 — Verificación barata de la última escritura ──
     Antes del guardado local se releía y parseaba la obra ENTERA solo para
     comprobar que "estaba ahí". Comprobación estándar de integridad de una
     escritura: el archivo existe, su tamaño es el esperado y termina en la llave
     de cierre del JSON (un volcado truncado no). */
  async function verifySaved(id) {
    const rec = _lastWrite.get(id);
    if (!rec || !rec.ok) return false;
    const dir = await _opfsRoot();
    if (!dir) return false;
    try {
      const fh   = await dir.getFileHandle(id + '.json');
      const file = await fh.getFile();
      // Ni más corto que lo escrito (volcado truncado) ni absurdamente más largo
      // (UTF-8 ocupa como mucho 3 bytes por unidad de la cadena).
      if (file.size < rec.minBytes || file.size > rec.minBytes * 3) return false;
      const tail = await file.slice(Math.max(0, file.size - 16)).text();
      return /\}\s*$/.test(tail);
    } catch(e) { return false; }
  }

  /* ── Revisión de la nube en la que se basa la copia local (v40.49) ──
     Token de versión (patrón estándar de concurrencia optimista, como el ETag
     de HTTP): es el `updated_at` de la fila `works` de la nube que esta copia
     local descargó o subió por última vez. Sirve para saber, por IGUALDAD y no
     comparando relojes de dispositivos distintos, si OTRO dispositivo ha
     guardado después. Va en su propia clave de localStorage (no dentro del
     registro de la obra) para que WorkStore.save() —que reescribe el registro
     entero desde copias que pueden estar desfasadas— no pueda pisarla. */
  const _CLOUD_REV_PREFIX = 'cx_cloud_rev_';
  function getCloudRev(id) {
    try { return localStorage.getItem(_CLOUD_REV_PREFIX + id) || null; } catch(_) { return null; }
  }
  function setCloudRev(id, rev) {
    try {
      if (rev) localStorage.setItem(_CLOUD_REV_PREFIX + id, String(rev));
      else localStorage.removeItem(_CLOUD_REV_PREFIX + id);
    } catch(_) {}
  }

  function createNew(userId, username) {
    return {
      id:        'comic_' + Date.now(),
      userId,
      username,
      title:     '',
      desc:      '',
      panels:    [],
      published: false
    };
  }

  function getByUser(userId)  { return getAll().filter(c => c.userId === userId); }
  function getPublished()     { return getAll().filter(c => c.published); }

  /* ══════════════════════════════════════════════════════════════
     OPFS — Origin Private File System
     Soportado: Chrome 86+, Android Chrome 109+, Firefox 111+
     Sin permisos de usuario, privado, persistente
  ══════════════════════════════════════════════════════════════ */
  // _forcedUid: opcional — permite pedir la subcarpeta de un usuario concreto
  // en vez de la del usuario de la sesión actual. Lo usa migrateAnonToUser
  // (ver más abajo) para leer explícitamente la carpeta '_anon_' y escribir
  // en la del usuario recién autenticado dentro de la MISMA operación, sin
  // depender de qué sesión esté activa en ese instante.
  async function _opfsRoot(_forcedUid) {
    if (!navigator.storage || !navigator.storage.getDirectory) return null;
    try {
      const root  = await navigator.storage.getDirectory();
      const base  = await root.getDirectoryHandle('comixou', { create: true });
      // Aislar por userId — cada autor tiene su propia subcarpeta en OPFS
      const _uid  = _forcedUid || (() => {
        try {
          const s = JSON.parse(localStorage.getItem('cs_session') || 'null');
          return (s && s.id) ? String(s.id).replace(/[^a-zA-Z0-9_-]/g, '_') : '_anon_';
        } catch(_) { return '_anon_'; }
      })();
      return await base.getDirectoryHandle(_uid, { create: true });
    } catch(e) { return null; }
  }

  // Última escritura del archivo pesado por obra — {ok, minBytes} — la usa
  // verifySaved() (v41.43) para comprobar la integridad sin releer el archivo.
  const _lastWrite = new Map();
  const _COVER_SUFFIX = '.cover.txt';

  async function _opfsWriteCover(dir, id, url) {
    try {
      const fh = await dir.getFileHandle(id + _COVER_SUFFIX, { create: true });
      const ws = await fh.createWritable();
      await ws.write(url || '');
      await ws.close();
    } catch(e) { /* best-effort: sin este archivo getCover recurre al pesado */ }
  }

  // null = no existe (obra guardada antes de v41.43); '' = existe y no hay portada
  async function _opfsReadCover(id) {
    const dir = await _opfsRoot();
    if (!dir) return null;
    try {
      const fh   = await dir.getFileHandle(id + _COVER_SUFFIX);
      const file = await fh.getFile();
      return await file.text();
    } catch(e) { return null; }
  }

  async function _opfsWrite(id, comic) {
    const dir = await _opfsRoot();
    if (!dir) { _lastWrite.set(id, { ok: false }); return false; }
    try {
      // Guardar solo los datos pesados
      const payload = {
        editorData:   comic.editorData   || null,
        panels:       comic.panels       || [],
        coverDataUrl: comic.coverDataUrl || null,
      };
      const json = JSON.stringify(payload);
      const fh = await dir.getFileHandle(id + '.json', { create: true });
      const ws = await fh.createWritable();
      await ws.write(json);
      await ws.close();
      // Cota inferior de bytes para verifySaved: UTF-8 ocupa SIEMPRE ≥ 1 byte por
      // unidad de la cadena (justo 1 en ASCII, que es casi todo: base64). No se
      // construye un Blob solo para medir los bytes exactos — medido: new Blob() de
      // 25 MB cuesta más que la propia escritura (~0,4 s frente a ~0,25 s con la CPU ×4 más lenta).
      _lastWrite.set(id, { ok: true, minBytes: json.length });
      // Portada aparte (pequeña) — ver getCover. Misma regla que usaba "Mis obras":
      // coverDataUrl (con texto horneado) y, si no hay, la imagen de la hoja 1.
      // v42.11: SOLO se reescribe si hay portada nueva. Hay guardados del archivo pesado que no traen imágenes
      // (editorData sin hojas renderizadas: «Recuperar versión del dispositivo», «Editar» sobre una obra de la nube…)
      // y antes dejaban aquí una portada VACÍA que pisaba la buena → la obra se quedaba sin miniatura. Sin portada
      // nueva se conserva la que ya había (si no había ninguna, getCover la reconstruye como siempre).
      const _newCover = comic.coverDataUrl || (comic.panels && comic.panels[0] && comic.panels[0].dataUrl) || '';
      if (_newCover) await _opfsWriteCover(dir, id, _newCover);
      return true;
    } catch(e) { _lastWrite.set(id, { ok: false }); console.warn('[OPFS] write error:', e); return false; }
  }

  async function _opfsRead(id) {
    const dir = await _opfsRoot();
    if (!dir) return null;
    try {
      const fh   = await dir.getFileHandle(id + '.json');
      const file = await fh.getFile();
      const text = await file.text();
      return JSON.parse(text);
    } catch(e) { return null; }
  }

  async function _opfsDelete(id) {
    const dir = await _opfsRoot();
    if (!dir) return;
    try { await dir.removeEntry(id + '.json'); } catch(e) {}
    try { await dir.removeEntry(id + _COVER_SUFFIX); } catch(e) {}
    try { for (const b of await _bkEntries(dir, id)) { try { await dir.removeEntry(b.name); } catch(_) {} } } catch(e) {}   // v43.14: sus copias de seguridad
    _lastWrite.delete(id);
  }

  /* ══════════════════════════════════════════════════════════════
     v43.14 — COPIAS DE SEGURIDAD DE LA VERSIÓN DEL DISPOSITIVO (archivos propios en OPFS)
     Alberto (2026-12-26): «la versión de la nube ha podido machacar la versión local y la opción de recuperar ni siquiera aparece».
     Causa: al bajar la nube sobre una copia local, la copia anterior viajaba en el índice de localStorage (localEditorData), que
     descarta lo que pasa de _LOCAL_BACKUP_MAX_CHARS (1,2 M de caracteres, ver _stripHeavy): con una obra pesada no quedaba NADA y el
     archivo local se sobrescribía con la nube. Ahora la copia es un archivo aparte, en la misma carpeta de OPFS y sin tope de tamaño:
         <id>.bk-<tipo><guardado>-<creado>.json      tipo «l» = versión local que sustituyó la nube · «a» = autoguardado descartado
     «guardado» = instante (ms) del contenido de la copia; «creado» = cuándo se apartó. Se guardan las 2 más nuevas de cada tipo, y de más de
     30 días solo la más nueva de su tipo. El barrido de huérfanos (my-works.js) y el borrado de la obra (_opfsDelete) las conocen.
     Estándar seguido: la «copia en conflicto» de los clientes de sincronización de archivos (Dropbox: help.dropbox.com/organize/conflicted-copy): la versión que no se
     abre no se destruye, se aparta y se puede recuperar.
  ══════════════════════════════════════════════════════════════ */
  const _BK_KEEP = 2, _BK_MAX_AGE = 30 * 86400000;
  const _BK_RE = /^(.+)\.bk-([la])(\d+)-(\d+)\.json$/;
  async function _bkEntries(dir, id) {
    const out = [];
    try {
      for await (const [name] of dir.entries()) {
        const m = _BK_RE.exec(name);
        if (m && m[1] === id) out.push({ name, kind: m[2], saved: +m[3], created: +m[4] });
      }
    } catch (_) {}
    out.sort((a, b) => b.created - a.created);   // la más nueva primero
    return out;
  }
  async function _bkPrune(dir, id) {
    const all = await _bkEntries(dir, id), now = Date.now();
    for (const kind of ['l', 'a']) {
      const mine = all.filter(e => e.kind === kind);
      for (let i = 0; i < mine.length; i++) {
        if (i >= _BK_KEEP || (i > 0 && now - mine[i].created > _BK_MAX_AGE)) { try { await dir.removeEntry(mine[i].name); } catch (_) {} }
      }
    }
  }
  // Copias de seguridad de la obra, de la más nueva a la más antigua: [{name, kind:'l'|'a', saved, created}]
  async function backupList(id) {
    const dir = await _opfsRoot();
    return dir ? _bkEntries(dir, id) : [];
  }
  // Aparta una copia y comprueba que quedó entera. payload = lo necesario para volver a esa versión. Devuelve {name, kind, saved, created}
  // o null si NO se pudo (sin OPFS, sin espacio…): quien llama decide si sigue o no — nunca se da por hecha.
  async function backupPut(id, kind, savedMs, payload) {
    const dir = await _opfsRoot();
    if (!dir || !id || (kind !== 'l' && kind !== 'a')) return null;
    const created = Date.now(), saved = Math.max(0, Math.round(+savedMs || 0));
    const name = id + '.bk-' + kind + saved + '-' + created + '.json';
    try {
      const json = JSON.stringify(payload);
      const fh = await dir.getFileHandle(name, { create: true });
      const ws = await fh.createWritable();
      await ws.write(json);
      await ws.close();
      const f = await (await dir.getFileHandle(name)).getFile();
      if (f.size < json.length) throw new Error('copia incompleta');   // UTF-8 ocupa ≥ 1 byte por unidad: más corto = truncada
    } catch (e) {
      try { await dir.removeEntry(name); } catch (_) {}
      console.warn('[WorkStore] copia de seguridad:', e);
      return null;
    }
    try { await _bkPrune(dir, id); } catch (_) {}
    return { name, kind, saved, created };
  }
  async function backupRead(name) {
    const dir = await _opfsRoot();
    if (!dir || !_BK_RE.test(String(name))) return null;
    try { const f = await (await dir.getFileHandle(name)).getFile(); return JSON.parse(await f.text()); } catch (_) { return null; }
  }
  async function backupDelete(name) {
    const dir = await _opfsRoot();
    if (!dir || !_BK_RE.test(String(name))) return false;
    try { await dir.removeEntry(name); return true; } catch (_) { return false; }
  }

  // Mueve a la carpeta OPFS del usuario ya autenticado el archivo pesado
  // (editorData/panels/coverDataUrl) de una obra creada como invitado.
  //
  // BUG CORREGIDO (v38.30 — Alberto: "creo un objeto siendo anónimo, guardo
  // en la nube, me pide iniciar sesión, inicio sesión, la obra aparece en
  // Mis obras pero SIN el objeto"). _claimGuestWorks (auth.js) reasignaba
  // userId/username/anonymous en cs_comics (el índice ligero) pero nunca
  // tocaba el archivo pesado real, que _opfsWrite había guardado en
  // comixou/_anon_/{id}.json mientras no había sesión. Al reabrir la obra
  // ya autenticado, _opfsRead miraba en comixou/{nuevoId}/ (la carpeta del
  // usuario real) y no encontraba nada — la obra cargaba solo con los
  // metadatos, sin ninguna capa. Este método copia ese archivo a la carpeta
  // del nuevo usuario y borra la copia de invitado ya migrada.
  //
  // No hace falta migrar aparte las claves de IndexedDB (cxAnims, frames de
  // animación): _pngFramesKey/animKey se guardan como string LITERAL dentro
  // de cada capa serializada (fijado en el momento de crear el objeto) y se
  // leen tal cual al recargar — no se reconstruyen a partir del uid de la
  // sesión activa — así que siguen resolviendo bien aunque el prefijo de esa
  // clave concreta sea '_anon_'. cxAutosave tampoco necesita migrarse: un
  // guardado local completo con éxito ya borra su propio autosave (ver
  // _edAutosaveClear en editor.js), así que no queda nada pendiente ahí.
  async function migrateAnonToUser(id, newUid) {
    if (!id || !newUid || newUid === '_anon_') return false;
    try {
      const anonDir = await _opfsRoot('_anon_');
      if (!anonDir) return false;
      let text;
      try {
        const fh   = await anonDir.getFileHandle(id + '.json');
        const file = await fh.getFile();
        text = await file.text();
      } catch(_) {
        return false; // no había datos locales de esta obra en modo invitado
      }
      const destDir = await _opfsRoot(newUid);
      if (!destDir) return false;
      const destFh = await destDir.getFileHandle(id + '.json', { create: true });
      const ws = await destFh.createWritable();
      await ws.write(text);
      await ws.close();
      // Limpieza: quitar la copia de invitado ya migrada (evita dejar datos
      // huérfanos en '_anon_' que no se borrarían nunca — _purgeLocalData
      // ya no encontraría esta obra ahí una vez reclamada por el usuario).
      try { await anonDir.removeEntry(id + '.json'); } catch(_) {}
      // v41.43: la portada pequeña de invitado ya no corresponde a esa carpeta;
      // en la del usuario se regenera sola la primera vez (ver getCover).
      try { await anonDir.removeEntry(id + _COVER_SUFFIX); } catch(_) {}
      return true;
    } catch(e) {
      console.warn('[WorkStore] migrateAnonToUser:', e);
      return false;
    }
  }

  /* ══════════════════════════════════════════════════════════════
     File System Access API — carpeta visible en PC
     Solo Chrome/Edge con esta API. Android: OPFS ya cubre.
     Primera vez: pide al usuario dónde guardar la carpeta ComiXou.
     Luego: el handle se persiste en IndexedDB (cxFsHandle) y se
     reutiliza siempre, sin volver a preguntar — ver _fsAskDir.
  ══════════════════════════════════════════════════════════════ */
  const _FS_SUPPORTED = 'showDirectoryPicker' in window;
  let _fsDirHandle = null;
  let _fsIdbDb = null;

  // FileSystemDirectoryHandle es clonable por structured clone → se puede
  // guardar en IndexedDB tal cual (no en localStorage, que solo admite JSON).
  // Mismo patrón que _edAnimIdbOpen/_edAnimIdbLoad/_edAnimIdbSave (editor.js).
  function _fsIdbOpen() {
    if (_fsIdbDb) {
      if (_fsIdbDb.objectStoreNames.contains('handles')) return Promise.resolve(_fsIdbDb);
      try { _fsIdbDb.close(); } catch(_) {}
      _fsIdbDb = null;
    }
    return new Promise((res, rej) => {
      const req = indexedDB.open('cxFsHandle', 1);
      req.onupgradeneeded = e => e.target.result.createObjectStore('handles');
      req.onsuccess = e => {
        _fsIdbDb = e.target.result;
        _fsIdbDb.onversionchange = () => { _fsIdbDb.close(); _fsIdbDb = null; };
        _fsIdbDb.onclose        = () => { _fsIdbDb = null; };
        res(_fsIdbDb);
      };
      req.onerror = () => rej(req.error);
    });
  }
  function _fsIdbLoadHandle() {
    return _fsIdbOpen().then(db => new Promise(res => {
      const r = db.transaction('handles').objectStore('handles').get('comixou');
      r.onsuccess = e => res(e.target.result || null);
      r.onerror   = () => res(null);
    })).catch(() => null);
  }
  function _fsIdbSaveHandle(handle) {
    return _fsIdbOpen().then(db => new Promise(res => {
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'comixou');
      tx.oncomplete = () => res();
      tx.onerror    = () => res();
    })).catch(() => {});
  }

  async function _fsAskDir() {
    if (!_FS_SUPPORTED) return;
    if (_fsDirHandle) return;
    // Solo preguntar/usar en PC (no mobile)
    const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    if (isMobile) return;

    // BUG CORREGIDO (v38.14 — Alberto: "arregla el punto uno para que
    // siempre se use esa carpeta"). Antes, tras el primer permiso concedido,
    // solo se guardaba en localStorage que "ya se había preguntado" — el
    // propio FileSystemDirectoryHandle (el que de verdad apunta a la
    // carpeta) nunca se guardaba en ningún sitio, así que en cada sesión
    // nueva _fsDirHandle volvía a null y, como ya constaba "preguntado",
    // jamás se volvía a pedir ni a escribir nada: la copia de seguridad
    // visible funcionaba exactamente una vez, para siempre. Arreglo: el
    // handle SÍ es serializable en IndexedDB (structured clone) — se
    // guarda ahí la primera vez y se restaura siempre, reconfirmando el
    // permiso con query/requestPermission (sin volver a abrir el selector
    // de carpeta) salvo que el handle guardado deje de ser válido del
    // todo (carpeta borrada/movida, o rechazo explícito anterior).
    const _stored = await _fsIdbLoadHandle();
    if (_stored) {
      try {
        let _perm = await _stored.queryPermission({ mode: 'readwrite' });
        if (_perm !== 'granted') _perm = await _stored.requestPermission({ mode: 'readwrite' });
        if (_perm === 'granted') { _fsDirHandle = _stored; return; }
      } catch(e) { /* handle inválido — seguir abajo y pedir uno nuevo */ }
    }

    const asked = localStorage.getItem('cx_fs_asked');
    if (asked === 'no') return; // usuario rechazó explícitamente antes — no insistir
    // Primera vez (o handle guardado ya no válido): preguntar
    try {
      const _picked = await window.showDirectoryPicker({
        id: 'comixou',
        mode: 'readwrite',
        startIn: 'documents',
      });
      localStorage.setItem('cx_fs_asked', 'yes');
      // BUG CORREGIDO (v38.13 — Alberto: "el directorio de obras de comxow es
      // un puro delirio", carpetas "ComiXou" anidadas hasta 11 niveles de
      // profundidad). Causa: showDirectoryPicker({id:'comixou'}) hace que el
      // NAVEGADOR recuerde, para ese id, la última carpeta elegida — recuerdo
      // que vive en el propio navegador, no en el localStorage de este sitio,
      // así que sobrevive a que Alberto borre datos del sitio durante pruebas.
      // Si la próxima vez que se pide (tras un borrado de localStorage) el
      // selector reabre ya DENTRO de la "ComiXou" creada la vez anterior y el
      // usuario simplemente acepta la carpeta ya abierta, este código creaba
      // OTRA "ComiXou" dentro de ella sin comprobar nada — repetido a lo largo
      // de muchas sesiones de pruebas, cada vez un nivel más profundo. Arreglo:
      // si la carpeta elegida YA se llama "ComiXou", reutilizarla tal cual; si
      // no, crear/entrar en la subcarpeta como antes.
      _fsDirHandle = (_picked.name === 'ComiXou')
        ? _picked
        : await _picked.getDirectoryHandle('ComiXou', { create: true });
      await _fsIdbSaveHandle(_fsDirHandle); // persistir para no volver a preguntar
    } catch(e) {
      // Usuario canceló
      localStorage.setItem('cx_fs_asked', 'no');
      _fsDirHandle = null;
    }
  }

  async function _fsWrite(id, comic) {
    if (!_FS_SUPPORTED) return;
    // No pedir directorio si localStorage está vacío y no hay cx_fs_asked previo
    // (señal de sesión incógnito o contexto restringido donde el popup no tiene sentido).
    // En modo normal: cx_fs_asked='yes'/'no' persiste entre sesiones → _fsAskDir lo corta.
    // En incógnito: localStorage vacío cada sesión → cx_fs_asked=null siempre.
    // Solución: usar sessionStorage para recordar la decisión dentro de la sesión incógnito.
    if (!localStorage.getItem('cx_fs_asked') && !sessionStorage.getItem('cx_fs_session')) {
      // Sin historial previo de respuesta. Usar editorData como señal definitiva:
      // - Modo normal: la obra tiene editorData con páginas (guardado local real).
      // - Incógnito/nube: obra sin editorData o sin páginas (solo metadatos).
      // Esto cubre: usuario nuevo, usuario anónimo, e incógnito correctamente.
      const _hasLocalData = !!(comic.editorData && comic.editorData.pages &&
                                comic.editorData.pages.length > 0);
      if (!_hasLocalData) {
        sessionStorage.setItem('cx_fs_session', 'no');
        return;
      }
    }
    if (sessionStorage.getItem('cx_fs_session') === 'no') return;
    await _fsAskDir();
    if (!_fsDirHandle) return;
    try {
      const payload = {
        editorData:   comic.editorData   || null,
        panels:       comic.panels       || [],
        coverDataUrl: comic.coverDataUrl || null,
        meta:         _stripHeavy(comic),
      };
      const fh = await _fsDirHandle.getFileHandle(id + '.json', { create: true });
      const ws = await fh.createWritable();
      await ws.write(JSON.stringify(payload));
      await ws.close();
    } catch(e) { console.warn('[FS] write error:', e); }
  }

  // Borra el respaldo de esta obra en la carpeta visible de PC, si existe.
  //
  // BUG CORREGIDO (v38.34 — verificado con test real contra un directorio
  // simulado): remove() borraba el índice localStorage y el OPFS, pero nunca
  // tocaba esta copia — _fsWrite() la escribe incluso para una obra recién
  // creada sin ningún objeto todavía (basta con que la carpeta ya estuviera
  // vinculada de una sesión anterior), así que al descartar una obra nueva
  // con "No guardar" (o al eliminar cualquier obra desde "Mis obras")
  // quedaba un archivo huérfano {id}.json en la carpeta ComiXou del usuario,
  // visible en su explorador de archivos, aunque la obra ya no existiera en
  // ningún otro sitio. No pide ni abre el selector de carpeta — si no hay un
  // handle ya concedido en esta sesión, no hace nada (igual que _opfsDelete
  // no hace nada si OPFS no está disponible).
  async function _fsDelete(id) {
    if (!_FS_SUPPORTED || !_fsDirHandle) return;
    try { await _fsDirHandle.removeEntry(id + '.json'); } catch(e) {}
  }

  return {
    getAll,
    getById,
    getByIdFull,
    getCover,
    verifySaved,
    stashFull,
    backupPut, backupList, backupRead, backupDelete,   // v43.14: copias de seguridad de la versión del dispositivo
    updateMeta,
    save,
    remove,
    removeAllOfUser,
    createNew,
    getByUser,
    getPublished,
    migrateAnonToUser,
    getCloudRev,
    setCloudRev,
  };
})();

// Aviso de "sin espacio" fuera del editor (Alberto: QuotaExceededError visto en
// consola al guardar cs_comics, sin ningún aviso en pantalla). editor.js ya
// escucha 'cx:storage:quota' con edToast() mientras el editor está abierto
// (ver edInitEditor) — pero ese listener solo existe DURANTE esa sesión del
// editor, así que si el fallo ocurre en cualquier otra vista (Mis obras, home,
// sincronización en segundo plano...) no había ningún aviso visible, solo el
// console.error de WorkStore.saveAll(). Este listener es global (vive mientras
// dure la página, no una vista concreta) y se omite a sí mismo cuando el
// editor está abierto (sessionStorage 'cx_editing', mismo flag que ya usa
// pwa.js para lo mismo) para no duplicar el aviso de edToast().
window.addEventListener('cx:storage:quota', () => {
  if (sessionStorage.getItem('cx_editing')) return; // el editor ya avisa por su cuenta
  if (typeof showToast === 'function' && typeof I18n !== 'undefined') {
    showToast(I18n.t('ed_noSpaceWarn'), 5000);
  }
});
