/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/* ============================================================
   quota.js — Cuota de almacenamiento online por cuenta (v42.85)

   Cada cuenta puede tener en la nube hasta 500 MB (los administradores no tienen límite; la cuenta «admin» puede ampliar o reducir la de
   cualquier otra desde la lista de usuarios del panel de administración). Lo que cuenta es todo lo que la cuenta tiene guardado en R2:
   las capas pesadas de sus obras y los archivos GIF/APNG/portadas. Lo cuenta y lo hace cumplir el Worker (comxow-storage-worker): cuando
   una subida no cabe, responde HTTP 507 con {error:'quota_exceeded', reason:'storage'|'daily', used, quota}.
   v42.86: el mismo 507 trae reason:'global' cuando es el FRENO GLOBAL del Worker (el bucket entero ha llegado a su tope: no depende de la
   cuenta). Entonces la ventana no habla de la cuota de la cuenta ni ofrece ampliarla: dice que las subidas están en pausa y que la obra
   sigue en el dispositivo.

   Este archivo es la parte de la pantalla:
     · Quota.isError(e)      → ¿este error es «cuota superada»? (lo marca supabase-client.js con e.cxQuota = true)
     · Quota.showExceeded(e) → la ventana de aviso: explica qué pasa, recomienda eliminar otras obras o dejar la obra solo en el dispositivo
                               y ofrece escribir al correo de contacto para ampliar la cuota.
     · Quota.mine()          → cuánto usa y cuánto puede esta cuenta (GET /quota del Worker); null si el Worker aún no lo ofrece.
     · Quota.afterSave()     → tras un guardado en la nube correcto: si la cuenta acaba de llegar al límite, lo avisa (con la obra ya guardada);
                               si le queda poco, un aviso discreto.

   v42.92 — TAMAÑO MÁXIMO DE OBRA PARA SUBIRLA A LA NUBE (no es la cuota de la cuenta: es lo que puede pesar UNA obra). Hasta la v42.91 era fijo (60 MB);
   ahora lo fija la cuenta «admin» desde el panel de administración, en general y por autor (sql/v42_92_limite_obra_*.sql, js/admin-quota.js):
     · Quota.workLimitMb() / workLimitBytes() → el máximo que vale ahora para esta cuenta (síncrono: el último valor conocido en este dispositivo o 60 MB).
     · Quota.refreshWorkLimit(force)          → lo pregunta al servidor (función SQL my_work_limit_mb) y lo recuerda; true si cambió. Si no hay red o el SQL
                                                 no está instalado, no pasa nada: se sigue con lo que había (o 60 MB).
     · Quota.showWorkLimit({used, quota})     → la ventana de «obra demasiado grande»: dice cuánto ocupa y cuánto se admite, recomienda reducir su tamaño
                                                 o solicitar la ampliación de la cuota escribiendo al correo de contacto (enlace tocable con el mensaje ya escrito).
   La comprobación sigue haciéndola el editor antes de subir (edCloudSave); guardar en el dispositivo nunca depende de este máximo.

   Un guardado que topa con la cuota NO cae a «guardar en la base de datos como siempre» (eso es lo que se hace cuando R2 falla): saltaría
   la cuota por la puerta de atrás. Se para el guardado, la obra sigue intacta en el dispositivo y se enseña esta ventana.
   ============================================================ */
const Quota = (() => {
  'use strict';
  const MAIL = 'contacto@comxow.com';
  const OV_ID = '_cxQuotaOv';
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const lang = () => (typeof I18n !== 'undefined' && I18n.getLang ? I18n.getLang() : 'es');
  let _mineAt = 0, _mineVal = null, _mineP = null, _fullShown = false;

  function isError(e) { return !!(e && e.cxQuota); }

  // Bytes → «123,4 MB» / «1,2 GB» (con el separador decimal del idioma)
  function fmt(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '—';
    const mb = n / 1048576;
    let txt;
    try {
      if (mb >= 1024) txt = (mb / 1024).toLocaleString(lang(), { maximumFractionDigits: 1 }) + ' GB';
      else txt = mb.toLocaleString(lang(), { maximumFractionDigits: mb < 10 ? 1 : 0 }) + ' MB';
    } catch (_) { txt = mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : Math.round(mb) + ' MB'; }
    return txt;
  }

  function me() { try { const u = (typeof Auth !== 'undefined' && Auth.currentUser) ? Auth.currentUser() : null; return (u && u.username) || ''; } catch (_) { return ''; } }

  // Enlace de correo con el asunto y un texto ya escritos (el usuario solo tiene que enviarlo)
  function mailto(info) {
    const used = info && Number.isFinite(Number(info.used)) ? fmt(info.used) : '—';
    const quota = info && Number.isFinite(Number(info.quota)) ? fmt(info.quota) : '—';
    const subject = T('quotaMailSubject');
    const body = T('quotaMailBody', { user: me() || '…', used, quota });
    return 'mailto:' + MAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  // v42.92: lo mismo para «ampliar el tamaño máximo de obra» (info = {used: lo que ocupa la obra, quota: lo que se admite}, en bytes)
  function workMailto(info) {
    const size = info && Number.isFinite(Number(info.used)) ? fmt(info.used) : '—';
    const max = info && Number.isFinite(Number(info.quota)) ? fmt(info.quota) : '—';
    return 'mailto:' + MAIL + '?subject=' + encodeURIComponent(T('workMailSubject')) + '&body=' + encodeURIComponent(T('workMailBody', { user: me() || '…', size, max }));
  }

  function el(tag, css, text) {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    return n;
  }

  function close() {
    const ov = document.getElementById(OV_ID);
    if (ov) ov.remove();
    document.removeEventListener('keydown', onKey, true);
  }
  function onKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } }

  // Ventana de aviso. info = {reason:'storage'|'daily', used, quota}; opts.full = «has llegado al límite, pero lo tuyo SÍ se guardó»;
  // opts.lib = «la obra se guardó, pero parte de su biblioteca no cupo».
  function showExceeded(info, opts) {
    info = info || {};
    opts = opts || {};
    close();    // una sola ventana a la vez, aunque fallen varias subidas seguidas
    const daily = info.reason === 'daily' && !opts.full;
    const paused = info.reason === 'global';       // v42.86: freno global del bucket (no es la cuota de esta cuenta)
    const work = !!opts.work;                      // v42.92: «la obra pesa más de lo que se admite subir» (no es la cuota de la cuenta)
    const used = fmt(info.used), quota = fmt(info.quota);
    const ov = el('div', 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;');
    ov.id = OV_ID;
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-modal', 'true');
    const card = el('div', 'background:#fff;border:2.5px solid #000;border-radius:16px;padding:22px 20px 16px;width:calc(100% - 40px);max-width:400px;max-height:90vh;overflow:auto;box-shadow:4px 4px 0 #000;font-family:sans-serif;color:#000;');
    card.appendChild(el('div', 'font-size:2.2rem;text-align:center;line-height:1;', paused ? '⏸️' : (work ? '📏' : (opts.full ? '☁️' : '⛔'))));
    const title = el('h3', 'margin:8px 0 10px;text-align:center;font-size:1.05rem;font-weight:900;line-height:1.3;', T(paused ? 'quotaTitleGlobal' : (work ? 'workLimitTitle' : (opts.full ? 'quotaTitleFull' : 'quotaTitle'))));
    title.id = OV_ID + 'T';
    ov.setAttribute('aria-labelledby', title.id);
    card.appendChild(title);
    card.appendChild(el('p', 'margin:0 0 12px;font-size:.92rem;line-height:1.45;text-align:left;',
      paused ? T('quotaTextGlobal') : work ? T('workLimitText', { size: used, max: quota }) : opts.full ? T('quotaTextFull', { used, quota }) : (opts.lib && !daily ? T('quotaTextLib', { used, quota }) : (daily ? T('quotaTextDaily') : T('quotaText', { used, quota })))));
    // Barra de uso (solo si se conocen los dos números)
    const u = Number(info.used), q = Number(info.quota);
    if (!daily && !paused && Number.isFinite(u) && Number.isFinite(q) && q > 0) {
      const bar = el('div', 'height:10px;border:2px solid #000;border-radius:8px;background:#eee;overflow:hidden;margin:0 0 12px;');
      bar.appendChild(el('div', 'height:100%;background:#e5484d;width:' + Math.max(4, Math.min(100, Math.round((u / q) * 100))) + '%;'));
      card.appendChild(bar);
    }
    // Para ampliar: correo de contacto (visible y tocable)
    const ext = el('p', 'margin:0 0 14px;font-size:.88rem;line-height:1.45;text-align:left;', T(work ? 'workLimitExtend' : 'quotaExtend') + ' ');
    const a = el('a', 'font-weight:900;color:#1a5fd0;white-space:nowrap;', MAIL);
    a.href = work ? workMailto(info) : mailto({ used: info.used, quota: info.quota });
    ext.appendChild(a);
    if (!paused) card.appendChild(ext);        // ampliar la cuota no sirve de nada cuando es el freno global
    const row = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const mail = el('a', 'flex:1 1 150px;box-sizing:border-box;text-align:center;text-decoration:none;padding:12px;border:2px solid #000;border-radius:10px;font-weight:900;font-size:.9rem;cursor:pointer;background:#fff;color:#000;box-shadow:2px 2px 0 #000;', '✉️ ' + T('quotaWriteBtn'));
    mail.href = a.href;
    const ok = el('button', 'flex:1 1 150px;padding:12px;border:2px solid #000;border-radius:10px;font-weight:900;font-size:.9rem;cursor:pointer;background:#ffe566;color:#000;box-shadow:2px 2px 0 #000;', T('quotaCloseBtn'));
    ok.type = 'button';
    ok.addEventListener('click', close);
    if (!paused) row.appendChild(mail);
    row.appendChild(ok);
    card.appendChild(row);
    ov.appendChild(card);
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey, true);
    try { ok.focus(); } catch (_) {}
  }

  // Cuánto usa y cuánto puede esta cuenta. null si no se sabe (Worker antiguo, sin red…). Se reutiliza 20 s para no preguntar de más.
  async function mine(force) {
    if (!force && _mineVal && Date.now() - _mineAt < 20000) return _mineVal;
    if (_mineP) return _mineP;
    if (typeof SupabaseClient === 'undefined' || !SupabaseClient.quotaMine) return null;
    _mineP = (async () => {
      try {
        const v = await SupabaseClient.quotaMine();
        if (v) { _mineVal = v; _mineAt = Date.now(); }
        return v;
      } catch (_) { return null; } finally { _mineP = null; }
    })();
    return _mineP;
  }

  // Tras guardar en la nube con éxito: si la cuenta acaba de llegar al límite, se avisa YA (y no en el guardado siguiente, que sería el que fallara);
  // si ya va por el 90 %, un aviso discreto. Nunca molesta a un administrador ni a quien tiene espacio de sobra, y nunca lanza.
  async function afterSave(toast) {
    try {
      const v = await mine(true);
      if (!v || v.admin || !(v.quota >= 0)) return;
      if (v.used >= v.quota) {
        if (!_fullShown) { _fullShown = true; showExceeded({ used: v.used, quota: v.quota }, { full: true }); }   // una vez por sesión de la app: no repetirlo en cada guardado
      } else {
        _fullShown = false;
        if (v.quota > 0 && v.used / v.quota >= 0.9 && typeof toast === 'function') toast(T('quotaNearToast', { used: fmt(v.used), quota: fmt(v.quota) }));
      }
    } catch (_) { /* un aviso informativo nunca debe romper un guardado */ }
  }

  // ── v42.92 — Tamaño máximo de obra para subirla a la nube ──────────────────────────────────────────────────────────────────────────
  const WORK_DEFAULT_MB = 60;                      // el de siempre: lo que vale si nadie ha puesto otro (o si no se puede saber)
  let _wlAt = 0, _wlP = null;
  const _wlKey = () => { try { const u = Auth.currentUser(); return u && u.id ? 'cx_wlim_v1:' + u.id : null; } catch (_) { return null; } };
  const _wlOk = (n) => Number.isInteger(n) && n >= 1 && n <= 1048576;
  // MB que valen AHORA para esta cuenta (síncrono): el último valor que se supo en este dispositivo, o 60.
  function workLimitMb() {
    try { const k = _wlKey(); if (k) { const raw = localStorage.getItem(k); const n = raw == null ? NaN : Number(raw); if (_wlOk(n)) return n; } } catch (_) {}
    return WORK_DEFAULT_MB;
  }
  function workLimitBytes() { return workLimitMb() * 1048576; }
  // Lo pregunta al servidor (cada 20 s como mucho, salvo force) y lo recuerda. Devuelve true si el valor CAMBIÓ. Nunca lanza.
  // Sin sesión de nube (invitado o identidad sin conexión) no pregunta nada: no hay subida posible. Si el servidor no lo sabe decir (sin red) se queda lo
  // que había; si la función SQL no existe (nunca se instaló, o se deshizo) vale el de serie.
  async function refreshWorkLimit(force) {
    try {
      const u = (typeof Auth !== 'undefined' && Auth.currentUser) ? Auth.currentUser() : null;
      if (!u || u.offline) return false;
      if (!force && _wlAt && Date.now() - _wlAt < 20000) return false;
      if (_wlP) return _wlP;
      if (typeof SupabaseClient === 'undefined' || !SupabaseClient.workLimitMine) return false;
      _wlP = (async () => {
        try {
          const before = workLimitMb();
          const r = await SupabaseClient.workLimitMine();
          if (!r) return false;                                                   // no se pudo saber: se queda lo que había
          _wlAt = Date.now();
          const k = _wlKey();
          const mb = r.missing ? WORK_DEFAULT_MB : r.mb;
          if (k) { try { if (r.missing) localStorage.removeItem(k); else localStorage.setItem(k, String(mb)); } catch (_) {} }
          return mb !== before;
        } catch (_) { return false; } finally { _wlP = null; }
      })();
      return _wlP;
    } catch (_) { return false; }
  }
  // La ventana de «obra demasiado grande para subirla». info = {used: bytes que ocupa la obra, quota: bytes que se admiten}
  function showWorkLimit(info) { showExceeded(info, { work: true }); }

  return { MAIL, isError, fmt, mailto, showExceeded, mine, afterSave, workLimitMb, workLimitBytes, refreshWorkLimit, showWorkLimit, workMailto };
})();
