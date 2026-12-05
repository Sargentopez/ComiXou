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
  function pintarTodo() { S.users.forEach(pintarFila); }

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
    S.bk = { box: bkBox, line: bkLine, state: bkState, stale: bkStale, row: bkRow, btnMed: bMed, btnBrake: bBrake };
    panel.insertBefore(barra, panel.firstChild);
    users.forEach(u => {
      const row = panel.querySelector('.admin-row[data-user-id="' + String(u.id).replace(/"/g, '') + '"]');
      if (!row) return;
      const info = row.querySelector('.admin-row-info');
      const line = el('span', null, '…');
      line.className = 'admin-row-meta';
      if (info) info.appendChild(line);
      S.rows.set(u.id, { row, line });
      if (u.role !== 'admin') {
        const acts = row.querySelector('.admin-row-actions');
        if (acts) {
          const b = el('button', null, T('adminQuotaBtn'));
          b.className = 'admin-btn'; b.type = 'button';
          b.addEventListener('click', () => abrirVentana(u));
          acts.insertBefore(b, acts.firstChild);
        }
      }
    });
    cargar();
  }

  return { attach, esPrincipal };
})();
