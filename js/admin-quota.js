/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/* ============================================================
   admin-quota.js — Cuota de almacenamiento online por usuario, dentro de la lista de usuarios del panel de administración (v42.85)

   SOLO la cuenta «admin» (la principal; ni siquiera «Tutor» ni otro administrador) ve esto. Es una comodidad de la pantalla: la barrera real
   está en el servidor — la función SQL public.admin_set_quota (y las que leen el uso) y las rutas /admin/usage y /admin/recount del Worker
   rechazan a cualquier otra cuenta aunque alguien hablara a mano con la API.

   Qué enseña:
     · arriba, una barra con la cuota de serie y el botón «Recalcular uso» (vuelve a sumar los archivos de cada cuenta recorriendo el bucket;
       conviene pulsarlo una vez tras instalar y de vez en cuando);
     · en cada usuario: lo que ocupa («123 MB de 500 MB»; en rojo si ha llegado al límite) y el botón «Cuota», que abre una ventana para
       ampliar (o reducir) su cuota en MB o devolverla a la de serie. Los administradores no tienen límite: no llevan botón.
   El uso de una cuenta = archivos GIF/APNG/portadas que ha subido (los cuenta el Worker) + capas pesadas que usan ahora sus obras (las cuenta la base).

   v42.86 — FRENO GLOBAL DEL BUCKET: debajo del botón «Recalcular uso», una línea con lo que ocupa TODO el bucket de R2 (lo mide el Worker cada
   5 minutos con un Cron Trigger) frente al tope (8 GB de serie; el nivel gratuito de R2 son 10), si las subidas están bloqueadas y por qué, y dos
   botones: «Medir ahora» (hace la medición en el momento; un bucket grande se mide en varias tandas y el panel las encadena) y «Bloquear subidas» /
   «Quitar bloqueo» (el interruptor manual: para todas las cuentas a la vez, también las administradoras). Pasado el tope el Worker responde 507
   reason:'global' a cualquier subida que haga crecer el bucket (js/quota.js enseña «subidas en pausa»).

   v42.88 — ARCHIVOS HUÉRFANOS: debajo del freno, una sección que busca en R2 los archivos que ya no cita nadie (capas pesadas «blobs/», GIF,
   animaciones y portadas) y borra los que llevan al menos 7 días seguidos sin usarse. «Buscar huérfanos» solo marca y cuenta; «Borrar los que ya
   toca» pide confirmación y, al terminar, recalcula el uso de cada cuenta. Todo el trabajo y todas las comprobaciones están en el Worker
   (POST /admin/orphans) y en la función SQL admin_referenced_files(); esta parte solo lo pide por tandas y enseña lo que se encuentra.

   v42.92 — TAMAÑO MÁXIMO DE OBRA PARA SUBIRLA A LA NUBE (Alberto): debajo de «Recalcular uso», el máximo GENERAL (vale para las cuentas que no
   tengan uno propio; de serie 60 MB) con el botón «Cambiar el general», y en cada usuario su máximo («Obra máx.: 60 MB», «(propio)» si lo tiene) con
   el botón «Obra máx.» (también los administradores: las obras de su cuenta pasan por el mismo máximo). El de la cuenta manda sobre el general. Se
   guarda con las funciones SQL admin_set_work_limit / admin_set_work_limit_default (sql/v42_92_limite_obra_1_instalar.sql), que rechazan a cualquier
   otra cuenta que no sea «admin»; el editor lo pregunta con my_work_limit_mb() (js/quota.js: Quota.workLimitMb) y lo aplica antes de subir una obra.
   ============================================================ */
const AdminQuota = (() => {
  'use strict';
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const MB = 1048576;
  const OV_ID = '_cxAdminQuotaOv';
  const fmt = (b) => (typeof Quota !== 'undefined' ? Quota.fmt(b) : Math.round(b / MB) + ' MB');
  const S = { data: null, users: [], panel: null, rows: new Map(), bk: null };

  function el(tag, css, text) {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    return n;
  }
  const toast = (m, ms) => { try { showToast(m, ms || 3500); } catch (_) {} };

  // ¿Es la cuenta «admin»? (la misma comprobación que las pestañas Copia / Restaurar / R2 / Diagnóstico)
  function esPrincipal() {
    try { const u = Auth.currentUser(); return !!(Auth.isAdmin() && u && u.username === 'admin'); } catch (_) { return false; }
  }

  function datosDe(user) {
    const d = S.data;
    const files = d && d.files.get(user.id) || 0, blobs = d && d.blobs.get(user.id) || 0;
    const custom = d && d.quotas.has(user.id);
    const quota = custom ? d.quotas.get(user.id) * MB : (d ? d.defaultQuota : 500 * MB);
    return { used: files + blobs, quota, custom };
  }

  // Pinta (o repinta) la línea de uso de un usuario
  function pintarFila(user) {
    const r = S.rows.get(user.id);
    if (!r) return;
    if (!S.data || (!S.data.workerOk && !S.data.sqlOk)) { r.line.textContent = '…'; r.line.style.color = ''; return; }
    const { used, quota, custom } = datosDe(user);
    const admin = user.role === 'admin';
    r.line.textContent = admin ? T('adminQuotaUnlimited', { used: fmt(used) })
      : T(custom ? 'adminQuotaUsedCustom' : 'adminQuotaUsed', { used: fmt(used), quota: fmt(quota) });
    const lleno = !admin && used >= quota, casi = !admin && quota > 0 && used / quota >= 0.9;
    r.line.style.color = lleno ? '#c62828' : (casi ? '#b26a00' : '');
    r.line.style.fontWeight = lleno || casi ? '700' : '';
  }
  function pintarTodo() { S.users.forEach(pintarFila); S.users.forEach(pintarFilaObra); pintarObraGeneral(); }

  // ── Tamaño máximo de obra para subirla a la nube (v42.92) ──
  const WORK_DEF_MB = 60;                                                         // el de serie: lo que vale si ni la cuenta ni el general tienen uno
  const mbTxt = (mb) => fmt(mb * MB);
  // ¿Está instalado el SQL (tablas leídas sin error)? Sin él no se enseña ni se puede cambiar nada
  const obraOk = () => !!(S.data && S.data.workSqlOk);
  // MB que valen para una cuenta: el propio → el general → 60
  function obraDe(user) {
    const d = S.data;
    const own = d && d.workLimits ? d.workLimits.get(user.id) : undefined;
    const general = d && d.workDefault > 0 ? d.workDefault : WORK_DEF_MB;
    return own > 0 ? { mb: own, custom: true, general } : { mb: general, custom: false, general };
  }
  function pintarFilaObra(user) {
    const r = S.rows.get(user.id);
    if (!r || !r.line2) return;
    const ok = obraOk();
    r.line2.style.display = ok ? '' : 'none';
    if (r.bObra) r.bObra.style.display = ok ? '' : 'none';
    if (!ok) return;
    const o = obraDe(user);
    r.line2.textContent = T(o.custom ? 'adminWorkRowCustom' : 'adminWorkRow', { mb: mbTxt(o.mb) });
  }
  function pintarObraGeneral() {
    const ui = S.wl;
    if (!ui) return;
    const d = S.data;
    if (obraOk()) {
      ui.line.textContent = T(d.workDefault > 0 ? 'adminWorkGeneral' : 'adminWorkGeneralDef', { mb: mbTxt(d.workDefault > 0 ? d.workDefault : WORK_DEF_MB) });
      ui.note.style.display = 'none'; ui.btn.style.display = '';
      return;
    }
    // Sin el SQL: la cuota (v42.85) sí responde → falta instalar el de esta versión; si no responde nada, ya lo dice la nota de arriba
    const falta = !!(d && d.sqlOk);
    ui.line.textContent = falta ? T('adminWorkGeneralDef', { mb: mbTxt(WORK_DEF_MB) }) : '…';
    ui.note.textContent = falta ? T('adminWorkNoSql', { def: mbTxt(WORK_DEF_MB) }) : '';
    ui.note.style.display = falta ? '' : 'none';
    ui.btn.style.display = 'none';
  }
  function crearObraGeneral() {
    const box = el('div', 'display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--gray-100,#eee);padding-top:8px;');
    box.id = 'cxWorkBox';
    box.appendChild(el('p', 'margin:0;font-size:.85rem;font-weight:700;', T('adminWorkTitle')));
    box.appendChild(el('p', 'margin:0;font-size:.76rem;line-height:1.4;color:var(--gray-500,#666);', T('adminWorkInfo')));
    const line = el('p', 'margin:0;font-size:.82rem;line-height:1.4;font-weight:700;', '…'); line.id = 'cxWorkGeneral';
    const note = el('p', 'margin:0;font-size:.78rem;line-height:1.4;color:#b26a00;font-weight:700;display:none;'); note.id = 'cxWorkNote';
    const row = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const btn = el('button', null, T('adminWorkGeneralBtn')); btn.className = 'admin-btn admin-btn-ok'; btn.type = 'button'; btn.id = 'cxWorkGeneralBtn'; btn.style.display = 'none';
    btn.addEventListener('click', () => abrirVentanaObra(null));
    row.appendChild(btn);
    box.append(line, note, row);
    S.wl = { box, line, note, btn };
    return box;
  }

  async function cargar() {
    try { S.data = await SupabaseClient.quotaAdminLoad(); }
    catch (e) { console.warn('[admin] cuotas', e); S.data = null; }
    if (S.note) {
      const d = S.data;
      S.note.textContent = !d || (!d.workerOk && !d.sqlOk) ? T('adminQuotaNoData')
        : (!d.workerOk ? T('adminQuotaPartialW') : (!d.sqlOk ? T('adminQuotaPartialS') : ''));
      S.note.style.display = S.note.textContent ? '' : 'none';
    }
    pintarTodo();
    pintarBucket();
  }

  // ── Freno global del bucket (v42.86) ──
  // «hace 3 min», «hace 2 h»…
  function hace(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '—';
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (min < 1) return T('adminAgoNow');
    if (min < 60) return T('adminAgoMin', { n: min });
    if (min < 1440) return T('adminAgoH', { n: Math.round(min / 60) });
    return T('adminAgoD', { n: Math.round(min / 1440) });
  }

  function pintarBucket() {
    const ui = S.bk;
    if (!ui) return;
    const d = S.data, b = d && d.bucket;
    if (!d || !d.workerOk) { ui.box.style.display = 'none'; return; }            // sin Worker: ya lo dice la nota de arriba
    ui.box.style.display = 'flex';
    ui.line.style.color = ''; ui.line.style.fontWeight = '';
    if (!b) {                                                                     // Worker anterior al freno global
      ui.line.textContent = T('adminBucketOldWorker'); ui.line.style.color = '#b26a00'; ui.line.style.fontWeight = '700';
      ui.state.style.display = 'none'; ui.stale.style.display = 'none'; ui.row.style.display = 'none';
      return;
    }
    ui.state.style.display = ''; ui.row.style.display = 'flex';
    const limit = Number(b.limit) || 0;
    let pct = 0;
    if (b.measured) {
      pct = limit > 0 ? Math.round((Number(b.bytes) / limit) * 100) : 0;
      ui.line.textContent = T('adminBucketLine', { used: fmt(b.bytes), limit: fmt(limit), pct, n: Number(b.objects) || 0, ago: hace(b.at) });
    } else if (b.scan) ui.line.textContent = T('adminBucketScan', { n: Number(b.scan.objects) || 0, used: fmt(b.scan.bytes) });
    else ui.line.textContent = T('adminBucketNone');
    if (pct >= 95) { ui.line.style.color = '#c62828'; ui.line.style.fontWeight = '700'; }
    else if (pct >= 80) { ui.line.style.color = '#b26a00'; ui.line.style.fontWeight = '700'; }
    // Si se está midiendo (bucket grande) y se sabe cuánto va, se enseña al lado de lo último medido
    if (b.measured && b.scan) ui.line.textContent += ' · ' + T('adminBucketScanMore', { n: Number(b.scan.objects) || 0, used: fmt(b.scan.bytes) });
    const why = [b.auto ? T('adminBucketWhyAuto') : '', b.manual ? T('adminBucketWhyManual') : ''].filter(Boolean).join(' + ');
    ui.state.textContent = b.on ? T('adminBucketOn', { why }) : T('adminBucketOff');
    ui.state.style.color = b.on ? '#c62828' : '';
    ui.state.style.fontWeight = b.on ? '700' : '';
    // ¿Lleva mucho sin avanzar la medición? Probablemente falta el Cron del Worker.
    const ult = Math.max(Date.parse(b.at) || 0, Date.parse(b.scan && b.scan.last) || 0);
    ui.stale.textContent = T('adminBucketStale');
    ui.stale.style.display = ult && Date.now() - ult > 30 * 60 * 1000 ? '' : 'none';
    ui.btnBrake.textContent = T(b.manual ? 'adminBucketUnblock' : 'adminBucketBlock');
  }

  // Medir ahora (Worker: POST /admin/measure). Un bucket grande se mide en varias tandas: se repite hasta que el Worker diga que ha terminado.
  async function medir(btn) {
    const txt0 = btn.textContent;
    btn.disabled = true; btn.textContent = T('adminBucketMeasuring');
    try {
      let j = await SupabaseClient.quotaAdminMeasure(true), vueltas = 0;
      while (j && (!j.done || j.conflict) && vueltas++ < 60) {
        if (j.bucket && S.data) { S.data.bucket = j.bucket; pintarBucket(); }     // se ve cómo avanza
        j = await SupabaseClient.quotaAdminMeasure(false);
      }
      if (j && j.bucket && S.data) S.data.bucket = j.bucket;
      const b = S.data && S.data.bucket;
      if (b && b.measured) toast(T('adminBucketMeasured', { used: fmt(b.bytes), n: Number(b.objects) || 0 }));
    } catch (e) {
      console.warn('[admin] medir bucket', e);
      toast(T('adminBucketErr') + (e && e.message ? e.message : ''), 6000);
    } finally { btn.disabled = false; btn.textContent = txt0; pintarBucket(); }
  }

  // Bloquear / quitar el bloqueo manual de subidas (Worker: POST /admin/brake)
  async function alternarFreno(btn) {
    const b = S.data && S.data.bucket;
    const on = !(b && b.manual);
    btn.disabled = true;
    try {
      const j = await SupabaseClient.quotaAdminBrake(on);
      if (j && j.bucket && S.data) S.data.bucket = j.bucket;
      toast(T(on ? 'adminBucketBlockedOk' : 'adminBucketUnblockedOk'));
    } catch (e) {
      console.warn('[admin] freno', e);
      toast(T('adminBucketBrakeErr') + (e && e.message ? e.message : ''), 6000);
    } finally { btn.disabled = false; pintarBucket(); }
  }

  // ── Archivos huérfanos de R2 (v42.88) ──
  const OR = { ui: null, busy: false, status: null, err: null, conf: null };
  const ORPH_PREFIXES = ['anims/', 'gifs/', 'covers/', 'blobs/'];
  const isoDeSeg = (s) => (Number(s) > 0 ? new Date(Number(s) * 1000).toISOString() : '');
  const diasTxt = (d) => String(Math.round((Number(d) || 0) * 10) / 10);

  // Mensaje para cada código de error del Worker (lo que dice e.code; ver SupabaseClient.orphansStep)
  function orMsg(e) {
    const k = { sql_missing: 'adminOrphErrSql', forbidden: 'adminOrphErrForbidden', db_error: 'adminOrphErrDb', bad_refs: 'adminOrphErrDb', no_works: 'adminOrphErrDb',
      busy: 'adminOrphErrBusy', storage_failed: 'adminOrphErrStorage', old_worker: 'adminOrphErrOldWorker', cpu_limit: 'adminOrphErrCpu',
      unauthorized: 'adminOrphErrAuth', not_admin: 'adminOrphErrAuth' }[e && e.code];
    return k ? T(k) : (T('adminOrphErr') + (e && e.message ? e.message : ''));
  }

  // Lo que ya se puede borrar = lo que cumplió el plazo en la última pasada menos lo que esa misma pasada ya borró
  function huerfanosListos() {
    const l = OR.status && OR.status.last;
    if (!l || !l.ready) return { n: 0, bytes: 0 };
    const d = l.deleted || { n: 0, bytes: 0 };
    return { n: Math.max(0, (l.ready.n || 0) - (d.n || 0)), bytes: Math.max(0, (l.ready.bytes || 0) - (d.bytes || 0)) };
  }

  function pintarHuerfanos() {
    const ui = OR.ui;
    if (!ui) return;
    const st = OR.status, l = st && st.last;
    ui.info.textContent = T('adminOrphInfo', { days: diasTxt(st ? st.graceDays : 7) });
    [ui.bScan, ui.bDel, ui.bYes, ui.bNo].forEach(b => { b.disabled = OR.busy; });
    ui.det.style.display = 'none'; ui.bDel.style.display = 'none';
    ui.sum.style.color = ''; ui.sum.style.fontWeight = '';
    ui.bScan.style.display = '';
    if (OR.err && !st) {                                                            // ni siquiera se pudo preguntar lo último que se encontró
      ui.sum.textContent = orMsg(OR.err); ui.sum.style.color = '#b26a00'; ui.sum.style.fontWeight = '700';
      if (OR.err.code === 'old_worker') ui.bScan.style.display = 'none';
      return;
    }
    if (!st) { ui.sum.textContent = '…'; return; }
    if (!l) { ui.sum.textContent = T('adminOrphNone'); return; }
    const pend = huerfanosListos(), dl = l.deleted || { n: 0, bytes: 0 };
    const ago = hace(l.at);
    const sinUso = Math.max(0, (l.orph ? l.orph.n : 0) - dl.n), sinUsoB = Math.max(0, (l.orph ? l.orph.bytes : 0) - dl.bytes);
    // Tras un borrado las cifras son las de lo que queda (la pasada contó también lo que luego quitó)
    const files = Math.max(0, (Number(l.scanned) || 0) - dl.n), size = Math.max(0, (Number(l.bytes) || 0) - dl.bytes);
    let txt = !sinUso && !dl.n
      ? T('adminOrphClean', { ago, files, size: fmt(size) })
      : T('adminOrphLast', { ago, files, size: fmt(size), used: l.ref ? l.ref.n : 0, orph: sinUso, orphSize: fmt(sinUsoB),
          ready: pend.n, readySize: fmt(pend.bytes), young: l.young ? l.young.n : 0 });
    if (dl.n) txt += ' ' + T('adminOrphDeleted', { n: dl.n, size: fmt(dl.bytes) });
    if (l.untracked) txt += ' ' + T('adminOrphUntracked', { n: l.untracked });
    // ¿cuándo se podrá borrar lo primero? (desde la marca más antigua + el plazo)
    if (!pend.n && st.tracked && Number(st.oldest) > 0) {
      const falta = Math.max(0, Number(st.oldest) * 1000 + (Number(st.graceDays) || 0) * 86400000 - Date.now()), min = Math.ceil(falta / 60000);
      txt += ' ' + T('adminOrphNext', { when: min < 60 ? T('adminOrphInMin', { n: Math.max(1, min) }) : (min < 1440 ? T('adminOrphInH', { n: Math.round(min / 60) }) : T('adminOrphInD', { n: Math.round(min / 1440) })) });
    }
    ui.sum.textContent = txt;
    // detalle: por carpeta y (tras una búsqueda) los mayores. Tras un borrado no se enseña: describiría lo de antes de borrar (se actualiza buscando de nuevo)
    const lines = [];
    if (!dl.n) ORPH_PREFIXES.forEach((p) => { const b = l.by && l.by[p]; if (b) lines.push(T('adminOrphBy', { prefix: p, n: b.n, size: fmt(b.bytes), orph: b.orph, orphSize: fmt(b.orphBytes) })); });
    if (!dl.n && l.mode === 'scan' && l.top && l.top.length) {
      lines.push('', T('adminOrphTop'));
      l.top.forEach((x) => lines.push('· ' + x.k + ' · ' + fmt(x.s) + ' · ' + (x.r ? T('adminOrphTopReady') : T('adminOrphTopWait', { ago: hace(isoDeSeg(x.t)) }))));
    }
    ui.detBody.textContent = lines.join('\n');
    ui.det.style.display = lines.length ? '' : 'none';
    if (pend.n > 0) { ui.bDel.style.display = ''; ui.bDel.textContent = T('adminOrphDelete', { n: pend.n, size: fmt(pend.bytes) }); }
  }

  async function cargarHuerfanos() {
    try { OR.status = await SupabaseClient.orphansStatus(); OR.err = null; }
    catch (e) { console.warn('[admin] huérfanos (estado)', e); OR.status = null; OR.err = e; }
    pintarHuerfanos();
  }

  function mostrarConfirm(texto, force) {
    const ui = OR.ui;
    if (!ui) return;
    OR.conf = { force: !!force };
    ui.confTxt.textContent = texto;
    ui.bYes.textContent = T(force ? 'adminOrphForce' : 'adminOrphConfirmYes');
    ui.conf.style.display = 'flex';
  }
  function ocultarConfirm() { OR.conf = null; if (OR.ui) OR.ui.conf.style.display = 'none'; }

  // Buscar: solo marca y cuenta (no borra nada). Un bucket grande va en varias tandas: se repite con «next» hasta que el Worker diga done.
  async function buscarHuerfanos() {
    if (OR.busy) return;
    OR.busy = true; ocultarConfirm(); pintarHuerfanos();
    const txt0 = T('adminOrphScan');
    try {
      let j = await SupabaseClient.orphansStep('scan'), v = 0;
      while (j && !j.done && v++ < 300) {
        if (OR.ui) OR.ui.bScan.textContent = T('adminOrphScanning', { n: (j.acc && j.acc.scanned) || 0 });
        j = await SupabaseClient.orphansStep('scan', { cursor: j.next });
      }
      if (!j || !j.done || !j.last) throw Object.assign(new Error('incomplete'), { code: 'incomplete' });
      toast(T('adminOrphScanOk', { orph: j.last.orph.n, ready: j.last.ready.n }));
    } catch (e) {
      console.warn('[admin] huérfanos (buscar)', e);
      toast(orMsg(e), 7000);
    } finally {
      OR.busy = false;
      if (OR.ui) OR.ui.bScan.textContent = txt0;
      await cargarHuerfanos();
    }
  }

  // Borrar lo que ya cumplió el plazo (el Worker lo vuelve a comprobar uno a uno). force = «borrar de todos modos» tras el aviso de demasiados.
  async function borrarHuerfanos(force) {
    if (OR.busy) return;
    OR.busy = true; ocultarConfirm(); pintarHuerfanos();
    const tot = { n: 0, bytes: 0 };
    let tooMany = null, err = null;
    try {
      let j = await SupabaseClient.orphansStep('delete', { force }), v = 0;
      for (;;) {
        if (j && j.deletedNow) { tot.n += Number(j.deletedNow.n) || 0; tot.bytes += Number(j.deletedNow.bytes) || 0; }
        if (!j || j.done || v++ >= 300) break;
        if (OR.ui) OR.ui.bDel.textContent = T('adminOrphDeleting', { n: tot.n });
        j = await SupabaseClient.orphansStep('delete', { cursor: j.next, force });
      }
    } catch (e) {
      if (e && e.code === 'too_many_orphans') tooMany = e.body;
      else { err = e; console.warn('[admin] huérfanos (borrar)', e); }
    }
    if (tot.n > 0) {
      toast(T('adminOrphDone', { n: tot.n, size: fmt(tot.bytes) }), 5000);
      // Lo que se borra aquí no pasa por el contador de cada cuenta (lo lleva el Worker al subir y al borrar una a una): se vuelve a sumar
      try { await SupabaseClient.quotaAdminRecount(); } catch (e) { console.warn('[admin] huérfanos (recuento)', e); toast(T('adminOrphRecountErr'), 7000); }
      await cargar();
    }
    if (err) toast(orMsg(err), 7000);
    OR.busy = false;
    if (OR.ui) OR.ui.bDel.textContent = '';
    await cargarHuerfanos();
    if (tooMany && tooMany.acc) {
      const a = tooMany.acc, pct = Math.round(Math.max(a.scanned ? a.orph.n / a.scanned : 0, a.bytes ? a.orph.bytes / a.bytes : 0) * 100);
      mostrarConfirm(T('adminOrphTooMany', { orph: a.orph.n, files: a.scanned, pct }), true);
    }
  }

  function crearHuerfanos() {
    const box = el('div', 'display:flex;flex-direction:column;gap:6px;border-top:1px solid var(--gray-100,#eee);padding-top:8px;');
    box.id = 'cxOrphBox';
    box.appendChild(el('p', 'margin:0;font-size:.85rem;font-weight:700;', T('adminOrphTitle')));
    const info = el('p', 'margin:0;font-size:.76rem;line-height:1.4;color:var(--gray-500,#666);');
    const sum = el('p', 'margin:0;font-size:.82rem;line-height:1.4;'); sum.id = 'cxOrphSum';
    const det = el('details', 'font-size:.76rem;line-height:1.4;display:none;');
    det.appendChild(el('summary', 'cursor:pointer;font-weight:700;', T('adminOrphDetails')));
    const detBody = el('div', 'white-space:pre-wrap;word-break:break-all;margin-top:4px;');
    det.appendChild(detBody);
    const row = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const bScan = el('button', null, T('adminOrphScan')); bScan.className = 'admin-btn admin-btn-ok'; bScan.type = 'button'; bScan.id = 'cxOrphScan';
    const bDel = el('button', null, ''); bDel.className = 'admin-btn admin-btn-del'; bDel.type = 'button'; bDel.id = 'cxOrphDel'; bDel.style.display = 'none';
    row.append(bScan, bDel);
    const conf = el('div', 'display:none;flex-direction:column;gap:8px;border:2px solid #c62828;border-radius:10px;padding:10px;'); conf.id = 'cxOrphConf';
    const confTxt = el('p', 'margin:0;font-size:.82rem;line-height:1.4;font-weight:700;');
    const confRow = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const bYes = el('button', null, T('adminOrphConfirmYes')); bYes.className = 'admin-btn admin-btn-del'; bYes.type = 'button'; bYes.id = 'cxOrphYes';
    const bNo = el('button', null, T('cancel')); bNo.className = 'admin-btn'; bNo.type = 'button'; bNo.id = 'cxOrphNo';
    confRow.append(bYes, bNo);
    conf.append(confTxt, confRow);
    box.append(info, sum, det, row, conf);
    bScan.addEventListener('click', buscarHuerfanos);
    bDel.addEventListener('click', () => {
      const pend = huerfanosListos(), st = OR.status;
      if (!pend.n || OR.busy) return;
      mostrarConfirm(T('adminOrphConfirm', { n: pend.n, size: fmt(pend.bytes), days: diasTxt(st ? st.graceDays : 7) }), false);
    });
    bYes.addEventListener('click', () => { const f = !!(OR.conf && OR.conf.force); borrarHuerfanos(f); });
    bNo.addEventListener('click', ocultarConfirm);
    OR.ui = { box, info, sum, det, detBody, bScan, bDel, conf, confTxt, bYes, bNo };
    return box;
  }

  // ── Ventana «Cuota de …» ──
  function cerrar() { const o = document.getElementById(OV_ID); if (o) o.remove(); document.removeEventListener('keydown', alTeclear, true); }
  function alTeclear(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } }

  function abrirVentana(user) {
    cerrar();
    const { used, quota, custom } = datosDe(user);
    const def = S.data ? S.data.defaultQuota : 500 * MB;
    const ov = el('div', 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;');
    ov.id = OV_ID;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    const card = el('div', 'background:#fff;border:2.5px solid #000;border-radius:16px;padding:20px 18px 16px;width:calc(100% - 40px);max-width:380px;max-height:90vh;overflow:auto;box-shadow:4px 4px 0 #000;font-family:sans-serif;color:#000;');
    card.appendChild(el('h3', 'margin:0 0 8px;font-size:1.05rem;font-weight:900;', T('adminQuotaDlgTitle', { uname: user.username || '' })));
    card.appendChild(el('p', 'margin:0 0 12px;font-size:.88rem;line-height:1.4;', T('adminQuotaDlgInfo', { used: fmt(used), quota: fmt(quota) })));
    card.appendChild(el('label', 'display:block;font-size:.8rem;font-weight:700;margin:0 0 4px;', T('adminQuotaMbLabel')));
    const inp = el('input', 'width:100%;box-sizing:border-box;padding:10px;border:2px solid #000;border-radius:8px;font-size:1rem;font-weight:700;');
    inp.type = 'number'; inp.min = '0'; inp.max = '1048576'; inp.step = '100'; inp.inputMode = 'numeric';
    inp.value = String(Math.round(quota / MB));
    card.appendChild(inp);
    // Atajos
    const chips = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px;');
    [500, 1000, 2000, 5000, 10000].forEach(mb => {
      const c = el('button', 'padding:5px 9px;border:1.5px solid #000;border-radius:14px;background:#fff;font-size:.78rem;font-weight:700;cursor:pointer;', mb >= 1000 ? (mb / 1000) + ' GB' : mb + ' MB');
      c.type = 'button';
      c.addEventListener('click', () => { inp.value = String(mb); });
      chips.appendChild(c);
    });
    card.appendChild(chips);
    const msg = el('p', 'margin:0 0 10px;font-size:.8rem;color:#c62828;font-weight:700;min-height:1em;');
    card.appendChild(msg);
    const fila = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const btn = (txt, bg, grow) => { const b = el('button', 'flex:' + (grow || '1 1 120px') + ';padding:11px;border:2px solid #000;border-radius:10px;font-weight:900;font-size:.88rem;cursor:pointer;color:#000;box-shadow:2px 2px 0 #000;background:' + bg + ';', txt); b.type = 'button'; return b; };
    const bDef = btn(T('adminQuotaDefBtn', { def: fmt(def) }), '#fff', '1 1 100%');
    if (!custom) bDef.style.display = 'none';
    const bNo = btn(T('cancel'), '#fff');
    const bOk = btn(T('adminQuotaSave'), '#ffe566');
    fila.append(bDef, bNo, bOk);
    card.appendChild(fila);
    ov.appendChild(card);
    document.body.appendChild(ov);
    document.addEventListener('keydown', alTeclear, true);
    try { inp.focus(); inp.select(); } catch (_) {}
    bNo.addEventListener('click', cerrar);

    const guardar = async (mb) => {
      [bDef, bNo, bOk].forEach(b => { b.disabled = true; });
      msg.textContent = '';
      try {
        await SupabaseClient.quotaAdminSet(user.id, mb, null);
        if (mb === null) { S.data && S.data.quotas.delete(user.id); toast(T('adminQuotaResetOk', { uname: user.username || '', def: fmt(def) })); }
        else { S.data && S.data.quotas.set(user.id, mb); toast(T('adminQuotaSaved', { uname: user.username || '', quota: fmt(mb * MB) })); }
        pintarFila(user);
        cerrar();
      } catch (e) {
        console.warn('[admin] cuota', e);
        msg.textContent = T('adminQuotaErr') + (e && e.message ? e.message : '');
        [bDef, bNo, bOk].forEach(b => { b.disabled = false; });
      }
    };
    bOk.addEventListener('click', () => {
      const raw = String(inp.value).trim();
      const mb = Number(raw);
      if (raw === '' || !Number.isInteger(mb) || mb < 0 || mb > 1048576) { msg.textContent = T('adminQuotaBadNum'); return; }
      guardar(mb);
    });
    bDef.addEventListener('click', () => guardar(null));
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') bOk.click(); });
  }

  // Ventana «Tamaño máximo de obra de …» (user = null → el general). Mismo estilo que la de la cuota.
  function abrirVentanaObra(user) {
    cerrar();
    if (!obraOk()) return;
    const general = !user, d = S.data;
    const o = general ? { mb: d.workDefault > 0 ? d.workDefault : WORK_DEF_MB, custom: d.workDefault > 0, general: WORK_DEF_MB } : obraDe(user);
    const vuelta = o.general;                                           // a lo que vuelve «Volver…» (a los 60 de serie si es el general; al general si es una cuenta)
    const uname = general ? '' : (user.username || '');
    const ov = el('div', 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;');
    ov.id = OV_ID;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    const card = el('div', 'background:#fff;border:2.5px solid #000;border-radius:16px;padding:20px 18px 16px;width:calc(100% - 40px);max-width:380px;max-height:90vh;overflow:auto;box-shadow:4px 4px 0 #000;font-family:sans-serif;color:#000;');
    card.appendChild(el('h3', 'margin:0 0 8px;font-size:1.05rem;font-weight:900;', general ? T('adminWorkDlgTitleGeneral') : T('adminWorkDlgTitle', { uname })));
    card.appendChild(el('p', 'margin:0 0 12px;font-size:.88rem;line-height:1.4;', T(general ? 'adminWorkDlgInfoGeneral' : 'adminWorkDlgInfo', { mb: mbTxt(o.mb) })));
    card.appendChild(el('label', 'display:block;font-size:.8rem;font-weight:700;margin:0 0 4px;', T('adminWorkMbLabel')));
    const inp = el('input', 'width:100%;box-sizing:border-box;padding:10px;border:2px solid #000;border-radius:8px;font-size:1rem;font-weight:700;');
    inp.type = 'number'; inp.min = '1'; inp.max = '1048576'; inp.step = '10'; inp.inputMode = 'numeric'; inp.id = 'cxWorkMb';
    inp.value = String(o.mb);
    card.appendChild(inp);
    const chips = el('div', 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 12px;');
    [60, 100, 200, 500, 1024].forEach(mb => {
      const c = el('button', 'padding:5px 9px;border:1.5px solid #000;border-radius:14px;background:#fff;font-size:.78rem;font-weight:700;cursor:pointer;', mb >= 1024 ? (mb / 1024) + ' GB' : mb + ' MB');
      c.type = 'button';
      c.addEventListener('click', () => { inp.value = String(mb); });
      chips.appendChild(c);
    });
    card.appendChild(chips);
    const msg = el('p', 'margin:0 0 10px;font-size:.8rem;color:#c62828;font-weight:700;min-height:1em;');
    card.appendChild(msg);
    const fila = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const btn = (txt, bg, grow) => { const b = el('button', 'flex:' + (grow || '1 1 120px') + ';padding:11px;border:2px solid #000;border-radius:10px;font-weight:900;font-size:.88rem;cursor:pointer;color:#000;box-shadow:2px 2px 0 #000;background:' + bg + ';', txt); b.type = 'button'; return b; };
    const bDef = btn(T(general ? 'adminWorkDefBtnGeneral' : 'adminWorkDefBtn', { def: mbTxt(vuelta) }), '#fff', '1 1 100%');
    bDef.id = 'cxWorkDef';
    if (!o.custom) bDef.style.display = 'none';
    const bNo = btn(T('cancel'), '#fff');
    const bOk = btn(T('adminQuotaSave'), '#ffe566');
    bOk.id = 'cxWorkSave';
    fila.append(bDef, bNo, bOk);
    card.appendChild(fila);
    ov.appendChild(card);
    document.body.appendChild(ov);
    document.addEventListener('keydown', alTeclear, true);
    try { inp.focus(); inp.select(); } catch (_) {}
    bNo.addEventListener('click', cerrar);

    const guardar = async (mb) => {                                     // mb = null → vuelve al general (cuenta) o a los 60 de serie (general)
      [bDef, bNo, bOk].forEach(b => { b.disabled = true; });
      msg.textContent = '';
      try {
        await SupabaseClient.workLimitAdminSet(general ? null : user.id, mb, null);
        if (general) {
          d.workDefault = mb;
          toast(mb === null ? T('adminWorkResetGeneralOk', { def: mbTxt(WORK_DEF_MB) }) : T('adminWorkSavedGeneral', { mb: mbTxt(mb) }));
        } else if (mb === null) {
          d.workLimits.delete(user.id);
          toast(T('adminWorkResetOk', { uname, def: mbTxt(vuelta) }));
        } else {
          d.workLimits.set(user.id, mb);
          toast(T('adminWorkSaved', { uname, mb: mbTxt(mb) }));
        }
        pintarObraGeneral(); S.users.forEach(pintarFilaObra);
        cerrar();
        // El máximo de esta misma sesión (la de «admin») puede haber cambiado: se vuelve a preguntar, sin esperar y sin que pueda fallar
        try { if (typeof Quota !== 'undefined' && Quota.refreshWorkLimit) Quota.refreshWorkLimit(true); } catch (_) {}
      } catch (e) {
        console.warn('[admin] tamaño máximo de obra', e);
        msg.textContent = T('adminWorkErr') + (e && e.message ? e.message : '');
        [bDef, bNo, bOk].forEach(b => { b.disabled = false; });
      }
    };
    bOk.addEventListener('click', () => {
      const raw = String(inp.value).trim();
      const mb = Number(raw);
      if (raw === '' || !Number.isInteger(mb) || mb < 1 || mb > 1048576) { msg.textContent = T('adminWorkBadNum'); return; }
      guardar(mb);
    });
    bDef.addEventListener('click', () => guardar(null));
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') bOk.click(); });
  }

  // Recalcular uso (Worker: POST /admin/recount)
  async function recontar(btn) {
    const txt0 = btn.textContent;
    btn.disabled = true; btn.textContent = T('adminQuotaRecounting');
    try {
      const j = await SupabaseClient.quotaAdminRecount();
      if (j && j.ok === false && j.partial) toast(T('adminQuotaRecountBig', { n: j.scanned || 0 }), 6000);
      else if (j && j.partial) toast(T('adminQuotaRecountPart', { n: j.written || 0 }), 6000);
      else toast(T('adminQuotaRecountOk', { n: (j && j.accounts) || 0 }));
      await cargar();
    } catch (e) {
      console.warn('[admin] recuento', e);
      toast(T('adminQuotaRecountErr') + (e && e.message ? e.message : ''), 6000);
    } finally { btn.disabled = false; btn.textContent = txt0; }
  }

  // Se llama desde renderUsers (js/admin.js) con el panel ya pintado y la lista de usuarios que se ve en él.
  // Cada fila del panel lleva data-user-id (lo pone renderUsers).
  function attach(panel, users) {
    if (!esPrincipal() || !panel || !Array.isArray(users)) return;
    S.panel = panel; S.users = users; S.rows = new Map(); S.data = null;
    const barra = el('div', 'padding:12px 16px;border-bottom:1px solid var(--gray-100,#eee);background:var(--white,#fff);display:flex;flex-direction:column;gap:8px;');
    barra.appendChild(el('p', 'margin:0;font-size:.8rem;line-height:1.4;color:var(--gray-500,#666);', T('adminQuotaInfo', { def: fmt(500 * MB) })));
    const nota = el('p', 'margin:0;font-size:.78rem;line-height:1.4;color:#b26a00;font-weight:700;display:none;');
    S.note = nota;
    barra.appendChild(nota);
    const rc = el('button', null, T('adminQuotaRecount'));
    rc.className = 'admin-btn admin-btn-ok'; rc.type = 'button'; rc.style.alignSelf = 'flex-start';
    rc.addEventListener('click', () => recontar(rc));
    barra.appendChild(rc);
    barra.appendChild(crearObraGeneral());                                         // v42.92: tamaño máximo de obra (general)
    // v42.86 — freno global del bucket: lo que ocupa todo R2, si hay bloqueo de subidas y los dos botones
    const bkBox = el('div', 'display:none;flex-direction:column;gap:6px;border-top:1px solid var(--gray-100,#eee);padding-top:8px;');   // se enseña (display:flex) cuando llegan los datos
    const bkLine = el('p', 'margin:0;font-size:.82rem;line-height:1.4;');
    const bkState = el('p', 'margin:0;font-size:.82rem;line-height:1.4;');
    const bkStale = el('p', 'margin:0;font-size:.78rem;line-height:1.4;color:#b26a00;font-weight:700;display:none;');
    const bkRow = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
    const bMed = el('button', null, T('adminBucketMeasure'));
    bMed.className = 'admin-btn admin-btn-ok'; bMed.type = 'button';
    bMed.addEventListener('click', () => medir(bMed));
    const bBrake = el('button', null, T('adminBucketBlock'));
    bBrake.className = 'admin-btn'; bBrake.type = 'button';
    bBrake.addEventListener('click', () => alternarFreno(bBrake));
    bkRow.append(bMed, bBrake);
    bkBox.append(bkLine, bkState, bkStale, bkRow);
    barra.appendChild(bkBox);
    barra.appendChild(crearHuerfanos());                                           // v42.88: archivos huérfanos de R2
    S.bk = { box: bkBox, line: bkLine, state: bkState, stale: bkStale, row: bkRow, btnMed: bMed, btnBrake: bBrake };
    panel.insertBefore(barra, panel.firstChild);
    users.forEach(u => {
      const row = panel.querySelector('.admin-row[data-user-id="' + String(u.id).replace(/"/g, '') + '"]');
      if (!row) return;
      const info = row.querySelector('.admin-row-info');
      const line = el('span', null, '…');
      line.className = 'admin-row-meta';
      if (info) info.appendChild(line);
      // v42.92: segunda línea (tamaño máximo de obra) y su botón; ocultos hasta saber si está instalado el SQL
      const line2 = el('span', 'display:none;', '');
      line2.className = 'admin-row-meta';
      if (info) info.appendChild(line2);
      const acts = row.querySelector('.admin-row-actions');
      let bObra = null;
      if (acts) {
        bObra = el('button', 'display:none;', T('adminWorkBtn'));
        bObra.className = 'admin-btn'; bObra.type = 'button';
        bObra.addEventListener('click', () => abrirVentanaObra(u));
        acts.insertBefore(bObra, acts.firstChild);
      }
      S.rows.set(u.id, { row, line, line2, bObra });
      if (u.role !== 'admin') {
        if (acts) {
          const b = el('button', null, T('adminQuotaBtn'));
          b.className = 'admin-btn'; b.type = 'button';
          b.addEventListener('click', () => abrirVentana(u));
          acts.insertBefore(b, acts.firstChild);
        }
      }
    });
    cargar();
    cargarHuerfanos();
  }

  return { attach, esPrincipal };
})();
