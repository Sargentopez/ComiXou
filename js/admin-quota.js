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
   ============================================================ */
const AdminQuota = (() => {
  'use strict';
  const T = (k, v) => (typeof I18n !== 'undefined' ? I18n.t(k, v) : k);
  const MB = 1048576;
  const OV_ID = '_cxAdminQuotaOv';
  const fmt = (b) => (typeof Quota !== 'undefined' ? Quota.fmt(b) : Math.round(b / MB) + ' MB');
  const S = { data: null, users: [], panel: null, rows: new Map() };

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
