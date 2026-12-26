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
   utils.js — Utilidades compartidas
   Debe cargarse antes que cualquier otro JS de página.
   ============================================================ */

// Impide que un toque/clic dentro de `el` (un modal o submenú de pantalla
// completa) llegue a los listeners globales del editor sobre `document`
// (edOnStart/edOnMove/etc.). Sin esto, las guías/reglas del editor —que a
// propósito tienen prioridad máxima sobre CUALQUIER otro bloqueo de UI, ver
// _edGuidesPassThroughActive en editor.js— siguen respondiendo al toque
// aunque el modal esté abierto tapando la pantalla, porque esos listeners
// están en document y no comprueban por su cuenta si el toque cayó dentro
// de un modal. Bug real, Alberto 2026-09-30: pudo mover una guía con el
// panel de capas abierto ("no tiene sentido que puedan desplazarse las
// guías cuando está abierto un modal, o cualquier submenú, atravesando los
// toques o clicks"). Mismo patrón ya usado, antes de existir este helper,
// para edShortcutsModal/edHelpRefModal/edProjectModal/edSaveChoiceModal/
// edAnimRangeModal (ver su propio forEach en editor.js) — factorizado aquí
// para no repetirlo a mano cada vez que se añade un modal nuevo de pantalla
// completa. Usar SIEMPRE que se cree un modal/overlay que deba comportarse
// como modal de verdad (nada de lo de detrás debe reaccionar al toque).
function edStopCanvasLeak(el) {
  if (!el) return;
  // Guard: algunos modales (p.ej. edLayerPickModal) son HTML estático que se
  // reabre muchas veces por sesión llamando siempre a la misma función de
  // apertura — sin este guard, cada apertura añadiría otro juego completo de
  // listeners duplicados sobre el mismo elemento (nunca se limpian solos).
  if (el.dataset && el.dataset.edCanvasLeakGuarded === '1') return;
  if (el.dataset) el.dataset.edCanvasLeakGuarded = '1';
  ['pointerdown','pointermove','pointerup','pointercancel','click','wheel','touchstart','touchmove','touchend'].forEach(evt => {
    el.addEventListener(evt, e => { e.stopPropagation(); }, { passive: true });
  });
}

// Escapa un texto antes de insertarlo en HTML, como contenido o como valor de un atributo entre comillas (guía de OWASP contra XSS).
// Todo dato que no escriba la propia app —títulos, nombres, imágenes que vienen de la nube— pasa por aquí antes de ir a innerHTML.
function escHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function showToast(msg, duration = 2500) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('show');
  clearTimeout(t._tid);
  requestAnimationFrame(() => {
    t.classList.add('show');
    // duration=null: sin autocierre — permanece visible hasta que se llame
    // a hideToast() explícitamente (usado por el modo trayectoria: petición
    // de Alberto de que el aviso quede fijo hasta el primer tap).
    if (duration !== null) t._tid = setTimeout(() => t.classList.remove('show'), duration);
  });
}

function hideToast() {
  const t = document.getElementById('toast');
  if (t) { t.classList.remove('show'); clearTimeout(t._tid); }
}

// Icono de "compartir" — no existe un emoji Unicode oficial para esto (solo
// arrows/bandejas aproximados: 📤 🔗 ↗️); el símbolo que se reconoce
// universalmente como "compartir" es el de Android/Material Design: tres
// círculos (nodos) unidos por dos segmentos en ángulo agudo. Se reproduce
// aquí como SVG en vez de con un emoji, para que sea el icono exacto.
// currentColor: hereda el color del texto del botón donde se use.
function shareIconSvg(px) {
  const s = px || 14;
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-2px;flex-shrink:0">
    <line x1="7" y1="12" x2="17" y2="6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
    <line x1="7" y1="12" x2="17" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></line>
    <circle cx="6" cy="12" r="2.6" fill="currentColor"></circle>
    <circle cx="18" cy="6" r="2.6" fill="currentColor"></circle>
    <circle cx="18" cy="18" r="2.6" fill="currentColor"></circle>
  </svg>`;
}

/* ══════════════════════════════════════════
   MODAL READER — función global compartida
   Usada por home.js, admin.js y my-works.js
   ══════════════════════════════════════════ */


/* ══════════════════════════════════════════
   MODAL ENVIAR — compartir enlace al reader
   ══════════════════════════════════════════ */
/* ══════════════════════════════════════════
   MODAL CAMBIAR CONTRASEÑA
   Estilos propios (no depende de auth.css, que
   solo se carga en las rutas login/register).
   ══════════════════════════════════════════ */
function openChangePasswordModal() {
  const MODAL_ID = 'pwdModalOverlay';
  let overlay = document.getElementById(MODAL_ID);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'pwd-modal-overlay hidden';
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => { if (e.target === overlay) _closeChangePasswordModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const ov = document.getElementById(MODAL_ID);
        if (ov && !ov.classList.contains('hidden')) _closeChangePasswordModal();
      }
    });
  }

  // El mismo modal, dos formularios distintos según haya sesión o no:
  // con sesión -> elegir contraseña nueva directamente.
  // sin sesión (llegó aquí desde "¿Olvidaste tu contraseña?") -> pedir email
  // para recibir el enlace de recuperación.
  const loggedIn = typeof Auth !== 'undefined' && Auth.isLogged();
  overlay.innerHTML = loggedIn ? _pwdSetFormHtml() : _pwdRequestFormHtml();
  _bindPwdModalContent(overlay, loggedIn);

  // Quitar 'hidden' ANTES de medir la franja blanca del título: con el
  // overlay todavía en display:none el título mide 0×0 y _winFitTitlePill
  // deja la franja a width:0 sin ninguna otra llamada posterior que la
  // corrija — por eso no se veía. Se llama dos veces (síncrona + rAF) por
  // si el navegador tarda un frame en aplicar el cambio de display.
  overlay.classList.remove('hidden');
  if (typeof _winFitTitlePill === 'function') {
    _winFitTitlePill();
    requestAnimationFrame(_winFitTitlePill);
  }
}

function _pwdSetFormHtml() {
  return `
    <div class="pwd-modal-card">
      <div class="pwd-modal-header">
        <h2 class="pwd-modal-title">${I18n.t('changePasswordTitle')}</h2>
      </div>
      <div class="pwd-modal-body">
        <form id="pwdChangeForm" novalidate>
          <div class="pwd-form-group">
            <label class="pwd-form-label" for="pwdNewInput">${I18n.t('newPassword')}</label>
            <div class="pwd-pass-wrap">
              <input type="password" id="pwdNewInput" class="pwd-form-input" autocomplete="new-password" minlength="${CX_MIN_PASSWORD_LENGTH}" required>
              <button type="button" class="pwd-pass-toggle" data-target="pwdNewInput">👁</button>
            </div>
          </div>
          <div class="pwd-form-group">
            <label class="pwd-form-label" for="pwdConfirmInput">${I18n.t('confirmPassword')}</label>
            <div class="pwd-pass-wrap">
              <input type="password" id="pwdConfirmInput" class="pwd-form-input" autocomplete="new-password" minlength="${CX_MIN_PASSWORD_LENGTH}" required>
              <button type="button" class="pwd-pass-toggle" data-target="pwdConfirmInput">👁</button>
            </div>
          </div>
          <span class="pwd-form-error" id="pwdFormError"></span>
          <button type="submit" class="btn btn-primary pwd-btn-full" id="pwdSubmitBtn">${I18n.t('savePassword')}</button>
          <button type="button" class="btn pwd-btn-full" id="pwdCancelBtn">${I18n.t('cancel')}</button>
        </form>
      </div>
    </div>`;
}

function _pwdRequestFormHtml() {
  return `
    <div class="pwd-modal-card">
      <div class="pwd-modal-header">
        <h2 class="pwd-modal-title">${I18n.t('resetTitle')}</h2>
      </div>
      <div class="pwd-modal-body">
        <p class="pwd-modal-desc">${I18n.t('resetInstructions')}</p>
        <form id="pwdResetForm" novalidate>
          <div class="pwd-form-group">
            <label class="pwd-form-label" for="pwdResetEmail">${I18n.t('email')}</label>
            <input type="email" id="pwdResetEmail" class="pwd-form-input" autocomplete="email" required>
          </div>
          <span class="pwd-form-error" id="pwdFormError"></span>
          <button type="submit" class="btn btn-primary pwd-btn-full" id="pwdResetSubmitBtn">${I18n.t('sendResetLink')}</button>
          <button type="button" class="btn pwd-btn-full" id="pwdCancelBtn">${I18n.t('cancel')}</button>
        </form>
      </div>
    </div>`;
}

function _bindPwdModalContent(overlay, loggedIn) {
  overlay.querySelector('#pwdCancelBtn').addEventListener('click', _closeChangePasswordModal);

  if (loggedIn) {
    overlay.querySelectorAll('.pwd-pass-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.target);
        inp.type = inp.type === 'password' ? 'text' : 'password';
      });
    });

    overlay.querySelector('#pwdChangeForm').addEventListener('submit', async e => {
      e.preventDefault();
      const errEl = document.getElementById('pwdFormError');
      const pass1 = document.getElementById('pwdNewInput').value;
      const pass2 = document.getElementById('pwdConfirmInput').value;
      errEl.textContent = '';

      if (pass1.length < CX_MIN_PASSWORD_LENGTH) { errEl.textContent = I18n.t('passwordTooShort'); return; }
      if (pass1 !== pass2)  { errEl.textContent = I18n.t('passwordMismatch'); return; }

      const submitBtn = document.getElementById('pwdSubmitBtn');
      submitBtn.disabled = true;
      const result = await Auth.changePassword(pass1);
      submitBtn.disabled = false;

      if (result.ok) {
        showToast(I18n.t('passwordChanged'));
        _closeChangePasswordModal();
      } else if (result.err === 'errNoAuth') {
        errEl.textContent = I18n.t('passwordChangeNoAuth');
      } else {
        errEl.textContent = I18n.t('passwordChangeError');
      }
    });
  } else {
    overlay.querySelector('#pwdResetForm').addEventListener('submit', async e => {
      e.preventDefault();
      const errEl = document.getElementById('pwdFormError');
      const email = document.getElementById('pwdResetEmail').value.trim();
      errEl.textContent = '';
      if (!email) { errEl.textContent = I18n.t('errRequired'); return; }

      const submitBtn = document.getElementById('pwdResetSubmitBtn');
      submitBtn.disabled = true;
      const result = await Auth.requestPasswordReset(email);
      submitBtn.disabled = false;

      if (result.ok) {
        showToast(I18n.t('resetLinkSent'));
        _closeChangePasswordModal();
      } else {
        errEl.textContent = I18n.t('resetLinkError');
      }
    });
  }
}

function _closeChangePasswordModal() {
  const overlay = document.getElementById('pwdModalOverlay');
  if (overlay) overlay.classList.add('hidden');
}

/* ══════════════════════════════════════════
   MODAL ELIMINAR CUENTA (v42.87)
   Mismo marco que el de cambiar contraseña. Pide la contraseña, enseña en qué paso va (comprobar → archivos → datos →
   este dispositivo) y NO se puede cerrar mientras trabaja. La lógica está en Auth.deleteAccount (auth.js).
   ══════════════════════════════════════════ */
function openDeleteAccountModal() {
  const MODAL_ID = 'delAccOverlay';
  const T = k => I18n.t(k);
  let overlay = document.getElementById(MODAL_ID);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'pwd-modal-overlay hidden';
    document.body.appendChild(overlay);
    overlay.addEventListener('click', e => { if (e.target === overlay) _closeDeleteAccountModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const ov = document.getElementById(MODAL_ID);
        if (ov && !ov.classList.contains('hidden')) _closeDeleteAccountModal();
      }
    });
  }
  overlay.dataset.busy = '';
  overlay.innerHTML = `
    <div class="pwd-modal-card" role="dialog" aria-modal="true" aria-labelledby="delAccTitle">
      <div class="pwd-modal-header">
        <h2 class="pwd-modal-title" id="delAccTitle">${T('deleteAccountTitle')}</h2>
      </div>
      <div class="pwd-modal-body">
        <p class="pwd-modal-desc">${T('deleteAccountWarn')}</p>
        <p class="pwd-modal-desc">${T('deleteAccountOtherDevices')}</p>
        <form id="delAccForm" novalidate>
          <div class="pwd-form-group">
            <label class="pwd-form-label" for="delAccPwd">${T('deleteAccountPwdLabel')}</label>
            <div class="pwd-pass-wrap">
              <input type="password" id="delAccPwd" class="pwd-form-input" autocomplete="current-password" required>
              <button type="button" class="pwd-pass-toggle" id="delAccToggle">👁</button>
            </div>
          </div>
          <span class="pwd-form-error" id="delAccError" role="alert"></span>
          <span class="pwd-form-status" id="delAccStatus" aria-live="polite"></span>
          <button type="submit" class="btn btn-danger pwd-btn-full" id="delAccSubmit">${T('deleteAccountConfirm')}</button>
          <button type="button" class="btn pwd-btn-full" id="delAccCancel">${T('cancel')}</button>
        </form>
      </div>
    </div>`;

  const pwd = overlay.querySelector('#delAccPwd');
  const errEl = overlay.querySelector('#delAccError');
  const stEl = overlay.querySelector('#delAccStatus');
  const submit = overlay.querySelector('#delAccSubmit');
  const cancel = overlay.querySelector('#delAccCancel');
  const setBusy = on => {
    overlay.dataset.busy = on ? '1' : '';
    pwd.disabled = submit.disabled = cancel.disabled = on;
  };
  cancel.addEventListener('click', _closeDeleteAccountModal);
  overlay.querySelector('#delAccToggle').addEventListener('click', () => { pwd.type = pwd.type === 'password' ? 'text' : 'password'; });
  const STEP = { check: 'deleteAccountStepCheck', files: 'deleteAccountStepFiles', data: 'deleteAccountStepData', local: 'deleteAccountStepLocal' };

  overlay.querySelector('#delAccForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (overlay.dataset.busy) return;
    errEl.textContent = ''; stEl.textContent = '';
    if (!pwd.value) { errEl.textContent = T('errRequired'); pwd.focus(); return; }
    setBusy(true);
    let res;
    try {
      res = await Auth.deleteAccount(pwd.value, k => { stEl.textContent = STEP[k] ? T(STEP[k]) : ''; });
    } catch (_) { res = { ok: false, err: 'deleteAccountFail' }; }
    setBusy(false);
    stEl.textContent = '';
    if (res && res.ok) {
      pwd.value = '';
      _closeDeleteAccountModal(true);
      if (typeof showToast === 'function') showToast(T('deleteAccountDone'), 5000);
      if (typeof Header !== 'undefined' && Header.refresh) Header.refresh();
      if (typeof Router !== 'undefined' && Router.go) Router.go('home');
      return;
    }
    const key = res && res.err;
    errEl.textContent = (key && I18n.t(key) !== key) ? I18n.t(key) : T('deleteAccountFail');
    if (key === 'deleteAccountBadPassword') { pwd.focus(); pwd.select(); }
  });

  overlay.classList.remove('hidden');
  if (typeof _winFitTitlePill === 'function') {
    _winFitTitlePill();
    requestAnimationFrame(_winFitTitlePill);
  }
  setTimeout(() => { try { pwd.focus(); } catch (_) {} }, 50);
}

// `force`: cerrar aunque esté trabajando (solo cuando ya ha terminado). Mientras trabaja no se cierra: la cuenta se está borrando.
function _closeDeleteAccountModal(force) {
  const overlay = document.getElementById('delAccOverlay');
  if (!overlay || (overlay.dataset.busy && force !== true)) return;
  const pwd = overlay.querySelector('#delAccPwd');
  if (pwd) pwd.value = '';
  overlay.classList.add('hidden');
}

/* ══════════════════════════════════════════
   MODAL DE CRÉDITOS — menú ⋮ → ℹ️ Info
   Mismo diseño de ventana que las de ayuda del editor (Atajos de teclado,
   Crear animaciones, Herramientas de dibujo — clase .sc-box, ver
   editor.css), duplicado aquí con reglas propias en main.css porque
   editor.css solo se carga en la vista del editor y este modal tiene que
   poder abrirse desde cualquier vista (el menú ⋮ vive en la cabecera
   global). Mismo cierre por botón ✕, clic fuera y Escape que el resto de
   modales globales de este archivo (openChangePasswordModal). Contenido: el mismo bloque de créditos que ya
   encabeza cada archivo del proyecto (autoría + librerías de terceros), no
   texto nuevo.
   ══════════════════════════════════════════ */
const _CREDITS_LIBS = [
  { name: 'omggif',            descKey: 'credits_omggifDesc', metaKey: 'credits_omggifMeta', url: 'https://github.com/deanm/omggif' },
  { name: 'pako',               descKey: 'credits_pakoDesc',   metaKey: 'credits_pakoMeta',   url: 'https://github.com/nodeca/pako' },
  { name: 'UPNG.js',            descKey: 'credits_upngDesc',   metaKey: 'credits_upngMeta',   url: 'https://github.com/photopea/UPNG.js' },
  { name: 'LZW decompression',  descKey: 'credits_lzwDesc',    metaKey: 'credits_lzwMeta',    url: 'https://gist.github.com/devunwired/4479231' },
  { name: 'Trix',                descKey: 'credits_trixDesc',  metaKey: 'credits_trixMeta',   url: 'https://trix-editor.org/' },
  // v41.89 — constaban sólo en un comentario de editor.js / reader.js; ahora también aquí y en la cabecera de cada fichero.
  { name: 'gifuct-js',          descKey: 'credits_gifuctDesc', metaKey: 'credits_gifuctMeta', url: 'https://github.com/matt-way/gifuct-js' },
  { name: 'js-binary-schema-parser', descKey: 'credits_jbspDesc', metaKey: 'credits_jbspMeta', url: 'https://github.com/matt-way/jsBinarySchemaParser' },
  { name: 'jsgif',               descKey: 'credits_jsgifDesc',  metaKey: 'credits_jsgifMeta',  url: 'https://github.com/shachaf/jsgif' },
  // v42.89 — mp4-muxer (exportación a vídeo): se cargaba del CDN y no constaba; ahora va en js/mp4-muxer.js y consta aquí y en la cabecera de index.html / editor.js.
  { name: 'mp4-muxer',          descKey: 'credits_mp4muxerDesc', metaKey: 'credits_mp4muxerMeta', url: 'https://github.com/Vanilagy/mp4-muxer' },
  // v42.94 — ag-psd (importar PSD) y UTIF.js (importar TIFF): se cargaban de un CDN; ahora van en js/vendor/ (funcionan sin conexión) y constan aquí, en la cabecera de index.html / editor.js y en la de cada fichero.
  { name: 'ag-psd',             descKey: 'credits_agpsdDesc',  metaKey: 'credits_agpsdMeta',  url: 'https://github.com/Agamnentzar/ag-psd' },
  { name: 'UTIF.js',            descKey: 'credits_utifDesc',   metaKey: 'credits_utifMeta',   url: 'https://github.com/photopea/UTIF.js' },
  // v42.99 — xcfreader (importar XCF de GIMP): también va en js/vendor/ y consta aquí, en la cabecera de index.html / editor.js y en la del propio fichero.
  { name: 'xcfreader',          descKey: 'credits_xcfreaderDesc', metaKey: 'credits_xcfreaderMeta', url: 'https://github.com/andimclean/xcfreader' },
  // Tipografías autoalojadas (fonts/typefaces.css lleva el aviso de copyright de cada familia)
  { nameKey: 'credits_fontsName', descKey: 'credits_fontsDesc', metaKey: 'credits_fontsMeta', url: 'https://fonts.google.com/' }
];
// v41.89 — técnicas y algoritmos de referencia (implementación PROPIA, sin código copiado): constan también en la cabecera de editor.js.
const _CREDITS_TECH = [
  { nameKey: 'credits_techBezierName', descKey: 'credits_techBezierDesc', metaKey: 'credits_techBezierMeta', url: 'https://github.com/steveruizok/perfect-freehand' },
  { nameKey: 'credits_techTilesName',  descKey: 'credits_techTilesDesc',  metaKey: 'credits_techTilesMeta',  url: 'https://krita.org/' },
  { nameKey: 'credits_techC2aName',    descKey: 'credits_techC2aDesc',    metaKey: 'credits_techC2aMeta',    url: 'https://www.gimp.org/' },
  // v41.97 — relleno acotado bajo la tinta (editor.js · _edFillUnderInk)
  { nameKey: 'credits_techFillName',   descKey: 'credits_techFillDesc',   metaKey: 'credits_techFillMeta',   url: 'https://docs.krita.org/en/reference_manual/tools/fill.html' },
  // v41.98 — cierre virtual de huecos al rellenar (editor.js · _edFillRetryVirtual)
  { nameKey: 'credits_techGapName',    descKey: 'credits_techGapDesc',    metaKey: 'credits_techGapMeta',    url: 'https://tips.clip-studio.com/en-us/articles/590' },
  // v42.02 / v42.03 — antialiasing del borde del relleno al quitar la tinta, también entre dos colores (editor.js · _edAAFillEdges)
  { nameKey: 'credits_techAAName',     descKey: 'credits_techAADesc',     metaKey: 'credits_techAAMeta',     url: 'https://research.ibm.com/publications/distance-approximations-for-rasterizing-implicit-curves' },
  // v42.04 — Difuminar: mezcla colores arrastrando el pincel (editor.js · _edSmudgeStroke)
  { nameKey: 'credits_techSmudgeName', descKey: 'credits_techSmudgeDesc', metaKey: 'credits_techSmudgeMeta', url: 'https://docs.gimp.org/en/gimp-tool-smudge.html' },
  // v42.61 — dibujo vectorial «Libre»: ajuste automático de nodos y curvatura a un trazo a mano alzada (js/vector-fit.js)
  { nameKey: 'credits_techFreeName',   descKey: 'credits_techFreeDesc',   metaKey: 'credits_techFreeMeta',   url: 'https://github.com/erich666/GraphicsGems' },
  // v42.64 — barras flotantes contextuales, repartidas en columnas, con desplegables «flip + shift» (editor.js · _edbCtxUpdate, _esbCtxUpdate, _edBarFit, _edbPlacePop)
  { nameKey: 'credits_techBarsName',   descKey: 'credits_techBarsDesc',   metaKey: 'credits_techBarsMeta',   url: 'https://floating-ui.com/docs/flip' },
  // v43.12 — Óleo: pincel de cerdas con carga, gasto y arrastre de pintura (js/oil.js; editor.js · _edOilStroke); v43.13: longitud del arrastre (Smudge Length de Krita) y núcleo (propio)
  { nameKey: 'credits_techOilName',        descKey: 'credits_techOilDesc',        metaKey: 'credits_techOilMeta',        url: 'https://helpx.adobe.com/photoshop/using/painting-mixer-brush.html' },
  { nameKey: 'credits_techOilBristleName', descKey: 'credits_techOilBristleDesc', metaKey: 'credits_techOilBristleMeta', url: 'https://doi.org/10.1145/1809939.1809943' },
  { nameKey: 'credits_techOilMixName',     descKey: 'credits_techOilMixDesc',     metaKey: 'credits_techOilMixMeta',     url: 'https://github.com/rvanwijnen/spectral.js' },
  // v43.14 — Óleo: el trazo nace en punta y su ancho sigue la presión del lápiz (js/oil.js; editor.js · _edOilPress, _edOilPenGate, _edOilMove); barra flotante propia (editor.js · edInitOilBar)
  { nameKey: 'credits_techOilTipName',     descKey: 'credits_techOilTipDesc',     metaKey: 'credits_techOilTipMeta',     url: 'https://helpx.adobe.com/photoshop/desktop/apply-painting-techniques/fill-objects-selections-layers/brush-dynamics-settings.html' },
  // v43.14 — copias de seguridad al resolver conflictos (la versión que no se abre se aparta, no se destruye): storage.js · backupPut; my-works.js · _mcOpenWorkForEdit; editor.js · _edRestoreBackup
  { nameKey: 'credits_techBackupName',     descKey: 'credits_techBackupDesc',     metaKey: 'credits_techBackupMeta',     url: 'https://help.dropbox.com/organize/conflicted-copy' }
];

function _creditsRowHtml(lib) {
  const name = lib.nameKey ? I18n.t(lib.nameKey) : lib.name;
  return `
    <div class="cr-row">
      <div class="cr-name">${name} <span class="cr-desc">— ${I18n.t(lib.descKey)}</span></div>
      <div class="cr-meta">${I18n.t(lib.metaKey)}</div>
      <div class="cr-meta"><a href="${lib.url}" target="_blank" rel="noopener">${lib.url}</a></div>
    </div>`;
}

function _creditsModalHtml() {
  const rows = _CREDITS_LIBS.map(_creditsRowHtml).join('');
  const techRows = _CREDITS_TECH.map(_creditsRowHtml).join('');

  // Mismo texto que el fichero LICENSE de la raíz del proyecto (sin repetir
  // aquí la lista de bibliotecas de terceros, que el propio LICENSE también
  // incluye — ya se muestra arriba con sus enlaces).
  const licenseParagraphs = ['credits_license1', 'credits_license2', 'credits_license3', 'credits_license4', 'credits_license5']
    .map(k => `<p class="cr-license">${I18n.t(k)}</p>`).join('');

  return `
    <div class="sc-box">
      <div class="sc-header">
        <span class="sc-title">${I18n.t('credits_title')}</span>
        <button class="sc-close" id="creditsClose">✕</button>
      </div>
      <div class="sc-body">
        <p class="cr-app">${I18n.t('credits_appInfo')} <a href="mailto:contacto@comxow.com">contacto@comxow.com</a></p>
        <div class="sc-section">${I18n.t('credits_thirdPartyLibs')}</div>
        ${rows}
        <div class="sc-section">${I18n.t('credits_techTitle')}</div>
        <p class="cr-license">${I18n.t('credits_techNote')}</p>
        ${techRows}
        <div class="sc-section">${I18n.t('credits_license')}</div>
        ${licenseParagraphs}
        <p class="cr-license">${I18n.t('credits_contactAuth', { email: '<a href="mailto:contacto@comxow.com">contacto@comxow.com</a>' })}</p>
      </div>
    </div>`;
}

function openCreditsModal() {
  const MODAL_ID = 'creditsModal';
  let overlay = document.getElementById(MODAL_ID);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.innerHTML = _creditsModalHtml();
    document.body.appendChild(overlay);

    overlay.addEventListener('pointerdown', e => { if (e.target === overlay) _closeCreditsModal(); });
    document.getElementById('creditsClose').addEventListener('click', _closeCreditsModal);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const ov = document.getElementById(MODAL_ID);
        if (ov && ov.classList.contains('open')) _closeCreditsModal();
      }
    });
  }
  // Igual que en openChangePasswordModal: la franja blanca hay que medirla
  // con el modal ya visible (con display:none mide 0 y se queda así), y hay
  // que repetirlo en CADA apertura (no solo la primera, que es cuando se
  // crea el overlay) — un resize con el modal cerrado deja la franja a 0
  // por estar oculta, y solo un nuevo cálculo al reabrir la corrige.
  overlay.classList.add('open');
  if (typeof _winFitTitlePill === 'function') {
    _winFitTitlePill();
    requestAnimationFrame(_winFitTitlePill);
  }
}

function _closeCreditsModal() {
  document.getElementById('creditsModal')?.classList.remove('open');
}

/* ══════════════════════════════════════════
   MODAL IDIOMA (menú ⋮ → Idioma)
   Mismo patrón/estilo que el modal de Créditos (.sc-box).
   Decisión de diseño: cambiar de idioma recarga la app — el editor y el
   resto de vistas reconstruyen su interfaz dinámicamente con JS y no hay
   (todavía) un sistema de "redibujado" que vuelva a ejecutar esas funciones
   de render al vuelo. Recargar es el patrón estándar más simple y sin
   riesgo de dejar texto a medio traducir en medio de una sesión de edición.
   ══════════════════════════════════════════ */
function _langModalHtml() {
  const current = I18n.getLang();
  const opt = (code, label) => {
    const active = current === code;
    return '<button type="button" class="btn ' + (active ? 'btn-primary' : 'btn-outline')
      + ' lang-opt-btn" data-lang="' + code + '" style="width:100%;margin-bottom:8px;">'
      + label + (active ? ' ✓' : '') + '</button>';
  };
  return `
    <div class="sc-box">
      <div class="sc-header">
        <span class="sc-title">${I18n.t('menuLanguage')}</span>
        <button class="sc-close" id="langModalClose">✕</button>
      </div>
      <div class="sc-body">
        ${opt('es', 'Español')}
        ${opt('en', 'English')}
      </div>
    </div>`;
}

function openLanguageModal() {
  const MODAL_ID = 'langModal';
  let overlay = document.getElementById(MODAL_ID);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    document.body.appendChild(overlay);
    overlay.addEventListener('pointerdown', e => { if (e.target === overlay) _closeLanguageModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const ov = document.getElementById(MODAL_ID);
        if (ov && ov.classList.contains('open')) _closeLanguageModal();
      }
    });
  }
  overlay.innerHTML = _langModalHtml();
  overlay.querySelector('#langModalClose').addEventListener('click', _closeLanguageModal);
  overlay.querySelectorAll('.lang-opt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const chosen = btn.dataset.lang;
      if (chosen === I18n.getLang()) { _closeLanguageModal(); return; }
      I18n.setLang(chosen);
      window.location.reload();
    });
  });
  overlay.classList.add('open');
  if (typeof _winFitTitlePill === 'function') {
    _winFitTitlePill();
    requestAnimationFrame(_winFitTitlePill);
  }
}

function _closeLanguageModal() {
  document.getElementById('langModal')?.classList.remove('open');
}

// ── Modal propio de "Compartir" — con dos acciones DISTINTAS a propósito ──
// Petición explícita de Alberto: "Copiar enlace" debe copiar SOLO la URL
// (nada de "Mira *la obra* en Comxow..."), pero al enviar por WhatsApp o
// cualquier otra red sí debe ir ese mensaje.
//
// POR QUÉ HACE FALTA UN MODAL PROPIO (no se puede arreglar solo con
// navigator.share): el botón "Copiar" que Android añade dentro de SU PROPIA
// ventana de compartir nativa no es controlable desde esta app — Chromium
// traduce navigator.share({title, text, url}) a un Intent Android donde
// `text` y `url` se concatenan en el MISMO campo (EXTRA_TEXT: text+"\n"+url
// si se pasan los dos, según su propia implementación), y tanto el botón
// "Copiar" nativo como cualquier app de la lista (WhatsApp incluida) leen
// ESE MISMO campo — no hay forma de darle al botón "Copiar" un contenido
// distinto del que reciben las apps, son la misma pieza de información. Por
// eso el enlace "se copiaba con el texto pegado" incluso queriendo copiar
// solo eso. La única forma real de separar ambos comportamientos es no
// depender de ese botón nativo: dar un botón PROPIO de "Copiar enlace" (que
// sí puede copiar solo la URL) y dejar "Enviar" para lo que sí debe llevar
// mensaje — patrón habitual en apps web por esta misma limitación de la Web
// Share API, no una solución inventada para esto.
const _SHARE_MODAL_ID = '_shareModal';

function _shareModalGetEl() {
  let el = document.getElementById(_SHARE_MODAL_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = _SHARE_MODAL_ID;
    el.style.cssText = [
      'position:fixed;inset:0;z-index:99999',
      'background:rgba(0,0,0,.55)',
      'backdrop-filter:blur(3px)',
      'display:flex;align-items:center;justify-content:center',
      'opacity:0;pointer-events:none;transition:opacity .18s'
    ].join(';');
    el.innerHTML = `
      <div style="background:#fff;border:2.5px solid #000;border-radius:16px;
                  padding:24px 20px 16px;width:calc(100% - 48px);max-width:340px;
                  box-shadow:4px 4px 0 #000">
        <p id="${_SHARE_MODAL_ID}_title"
           style="font-family:sans-serif;font-size:1rem;font-weight:700;
                  text-align:center;margin:0 0 20px;line-height:1.4;color:#000;
                  overflow-wrap:break-word"></p>
        <div style="display:flex;flex-direction:column;gap:10px">
          <button id="${_SHARE_MODAL_ID}_copy"
                  style="padding:12px;border:2px solid #000;border-radius:10px;
                         font-weight:900;font-size:.9rem;cursor:pointer;
                         background:#fff;box-shadow:2px 2px 0 #000"></button>
          <button id="${_SHARE_MODAL_ID}_send"
                  style="padding:12px;border:2px solid #000;border-radius:10px;
                         font-weight:900;font-size:.9rem;cursor:pointer;
                         background:#ffe566;box-shadow:2px 2px 0 #000"></button>
          <button id="${_SHARE_MODAL_ID}_cancel"
                  style="padding:8px;border:none;border-radius:10px;
                         font-weight:700;font-size:.85rem;cursor:pointer;
                         background:transparent;color:#666"></button>
        </div>
      </div>`;
    document.body.appendChild(el);
    // Cerrar tocando fuera de la tarjeta (mismo hábito que el resto de modales)
    el.addEventListener('click', e => { if (e.target === el) _shareModalClose(); });
  }
  return el;
}

function _shareModalClose() {
  const overlay = document.getElementById(_SHARE_MODAL_ID);
  if (!overlay) return;
  overlay.style.opacity = '0';
  overlay.style.pointerEvents = 'none';
}

// Abre el lector externo (reader/index.html). Dónde se abre:
//
//  · Navegador y PC (y todo lo que no sea el caso siguiente): en una pestaña
//    nueva — pedido explícito de Alberto: así la app nunca se abandona al leer
//    una obra (no hace falta recargarla al volver) y pueden tenerse varias
//    lecturas abiertas a la vez. Si el navegador bloquea window.open (raro
//    estando dentro de un manejador de clic real, pero posible en algún
//    WebView/PWA), recurre a navegar en la MISMA pestaña como última opción —
//    ver el comentario de _doClose en reader/reader.js sobre por qué cerrar
//    el lector sigue volviendo bien a la vista de origen incluso en ese caso.
//
//  · v42.58 · App instalada en Android (WebAPK): en la MISMA ventana. Motivo:
//    en Android, window.open() desde una PWA instalada abre un «navegador
//    integrado» encima de la app, incluso si la URL está dentro del ámbito
//    (scope) de la PWA — Google lo documenta en web.dev, «Window management»
//    (https://web.dev/learn/pwa/windows): ese navegador integrado lleva una
//    barra estática con el origen, el título y un menú. Esa es la franja de
//    Chrome que quedaba arriba al leer una obra desde la app (en el navegador
//    se leía a pantalla completa y en la app no), y esa ventana nueva no hereda
//    el `display: fullscreen` del manifiesto. Navegando en la misma ventana, el
//    lector (dentro del ámbito de la app) lo hereda, como el resto de la app.
//    Al cerrar el lector, history.back() vuelve a la app: el navegador la
//    restaura de la bfcache (ver el manejador pageshow de index.html) o, si no
//    puede, la recarga sin repetir la animación de bienvenida (marca
//    cx_from_reader de sessionStorage; ver el script de #cxIntro en index.html).
//
//  Interruptor por dispositivo (mismo patrón que js/orient-lock.js): ?rdsame=0
//  devuelve el comportamiento anterior (pestaña nueva también en la app) y
//  ?rdsame=1 lo reactiva; se recuerda en este dispositivo (localStorage
//  cx_rdsame). Se lee aquí, al cargar, porque la app instalada no tiene barra
//  de direcciones: se activa abriendo la dirección con el parámetro en Chrome.
(function () {
  try {
    const q = new URLSearchParams(location.search).get('rdsame');
    if (q === '0') localStorage.setItem('cx_rdsame', '0');
    else if (q === '1') localStorage.removeItem('cx_rdsame');
  } catch (_) {}
})();

// ¿Es la app instalada de Android? UA de Android + modo de visualización de app (fullscreen del manifiesto,
// standalone o minimal-ui). En el navegador, la API Fullscreen también hace que display-mode valga «fullscreen»:
// eso NO es la app instalada, y ahí document.fullscreenElement está definido (en la app instalada, no).
function _rdIsAndroidApp() {
  try {
    if (!/Android/i.test(navigator.userAgent || '')) return false;
    if (document.fullscreenElement || document.webkitFullscreenElement) return false;
    const mm = m => window.matchMedia('(display-mode: ' + m + ')').matches;
    return mm('fullscreen') || mm('standalone') || mm('minimal-ui');
  } catch (_) { return false; }
}

// ¿El lector se abre en esta misma ventana (app instalada de Android, ver arriba)?
function _rdSameWindow() {
  try { return _rdIsAndroidApp() && localStorage.getItem('cx_rdsame') !== '0'; } catch (_) { return false; }
}

function _openReaderTab(url) {
  if (_rdSameWindow()) {
    // Marca para que, si al volver hay que recargar esta página, no repita la animación de bienvenida.
    try { sessionStorage.setItem('cx_from_reader', String(Date.now())); } catch (_) {}
    window.location.assign(url);
    return;
  }
  const w = window.open(url, '_blank');
  if (!w) window.location = url;
}

function openShareModal(comic) {

  if (!comic.supabaseId) {
    appAlert(I18n.t('share_notInCloud'));
    return;
  }

  const base  = window.location.origin + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
  const isDraft = !comic.published;
  const param = isDraft ? 'draft=' + comic.supabaseId : 'id=' + comic.supabaseId;
  const url   = base + '/reader/index.html?' + param;
  const title = comic.title || I18n.t('share_defaultTitle');
  // Texto del mensaje: el título va entre asteriscos porque WhatsApp lo
  // interpreta como negrita al enviarlo (convención propia de WhatsApp,
  // no HTML). En apps sin ese formato (SMS, email) se verán los asteriscos
  // literalmente, pero el texto sigue siendo perfectamente legible.
  const shareText = I18n.t('share_text', { title });
  const draftNote = isDraft ? I18n.t('share_draftNote') : '';

  const overlay   = _shareModalGetEl();
  const titleEl   = document.getElementById(`${_SHARE_MODAL_ID}_title`);
  const copyBtn   = document.getElementById(`${_SHARE_MODAL_ID}_copy`);
  const sendBtn   = document.getElementById(`${_SHARE_MODAL_ID}_send`);
  const cancelBtn = document.getElementById(`${_SHARE_MODAL_ID}_cancel`);

  titleEl.textContent = I18n.t('share_modalTitle', { title });
  copyBtn.textContent = '🔗 ' + I18n.t('share_copyLinkBtn');
  sendBtn.innerHTML = shareIconSvg() + ' ' + I18n.t('share_sendBtn');
  cancelBtn.textContent = I18n.t('cancel');

  const cleanup = () => {
    copyBtn.removeEventListener('click', onCopy);
    sendBtn.removeEventListener('click', onSend);
    cancelBtn.removeEventListener('click', onCancel);
  };

  const onCopy = () => {
    cleanup(); _shareModalClose();
    // SOLO la URL — sin título ni mensaje, tal cual pedido.
    navigator.clipboard.writeText(url).then(() => {
      showToast(I18n.t('share_linkCopied'));
    }).catch(() => {
      appAlert(I18n.t('share_copyManualPrefix') + url + draftNote);
    });
  };

  const onSend = () => {
    cleanup(); _shareModalClose();
    if ('share' in navigator) {
      navigator.share({ title, text: shareText, url }).catch(e => {
        if (e.name !== 'AbortError') console.warn('share:', e);
      });
    } else {
      // Sin Web Share API (p.ej. PC sin soporte): no hay "enviar a una app"
      // posible, así que aquí sí se copia el mensaje completo (título +
      // enlace) para pegarlo donde haga falta — comportamiento de siempre.
      navigator.clipboard.writeText(shareText + '\n' + url).then(() => {
        appAlert(I18n.t('share_copiedPrefix') + shareText + '\n' + url + draftNote);
      }).catch(() => {
        appAlert(I18n.t('share_copyManualPrefix') + url + draftNote);
      });
    }
  };

  const onCancel = () => { cleanup(); _shareModalClose(); };

  copyBtn.addEventListener('click', onCopy);
  sendBtn.addEventListener('click', onSend);
  cancelBtn.addEventListener('click', onCancel);

  overlay.style.opacity = '1';
  overlay.style.pointerEvents = 'all';
}

// ── Modal de confirmación global (evita confirm()/alert() nativos que rompen fullscreen) ──
const _APP_CONFIRM_ID = '_appConfirmModal';

function _appConfirmGetEl() {
  let el = document.getElementById(_APP_CONFIRM_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = _APP_CONFIRM_ID;
    el.style.cssText = [
      'position:fixed;inset:0;z-index:99999',
      'background:rgba(0,0,0,.55)',
      'backdrop-filter:blur(3px)',
      'display:flex;align-items:center;justify-content:center',
      'opacity:0;pointer-events:none;transition:opacity .18s'
    ].join(';');
    el.innerHTML = `
      <div style="background:#fff;border:2.5px solid #000;border-radius:16px;
                  padding:24px 20px 16px;width:calc(100% - 48px);max-width:340px;
                  box-shadow:4px 4px 0 #000">
        <p id="${_APP_CONFIRM_ID}_msg"
           style="font-family:sans-serif;font-size:1rem;font-weight:700;
                  text-align:center;margin:0 0 20px;line-height:1.4;color:#000"></p>
        <div style="display:flex;gap:8px">
          <button id="${_APP_CONFIRM_ID}_cancel"
                  style="flex:1;padding:12px;border:2px solid #000;border-radius:10px;
                         font-weight:900;font-size:.9rem;cursor:pointer;
                         background:#fff;box-shadow:2px 2px 0 #000">${I18n.t('cancel')}</button>
          <button id="${_APP_CONFIRM_ID}_ok"
                  style="flex:1;padding:12px;border:2px solid #000;border-radius:10px;
                         font-weight:900;font-size:.9rem;cursor:pointer;
                         background:#ffe566;box-shadow:2px 2px 0 #000">${I18n.t('accept')}</button>
        </div>
      </div>`;
    document.body.appendChild(el);
  }
  return el;
}

// v43.14 — cuadro de VARIAS opciones, apiladas, con el estilo de appConfirm. Resuelve el índice del botón pulsado (0…) o -1 si se cancela
// (botón de cancelar, tocar fuera o Escape). choices: textos (admiten saltos de línea); opts.onMount(overlay): para cerrar el paso a lo de detrás.
function appChoice(msg, choices, cancelLabel, opts) {
  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-app-choice', '');
    ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box';
    const card = document.createElement('div');
    card.style.cssText = 'background:#fff;border:2.5px solid #000;border-radius:16px;padding:20px 16px 12px;width:100%;max-width:380px;box-shadow:4px 4px 0 #000;max-height:100%;overflow:auto;box-sizing:border-box';
    const p = document.createElement('p');
    p.style.cssText = 'font-family:sans-serif;font-size:.92rem;font-weight:700;text-align:center;margin:0 0 14px;line-height:1.4;color:#000;white-space:pre-line';
    p.textContent = msg;
    card.appendChild(p);
    const onKey = e => { if (e.key === 'Escape') done(-1); };
    let finished = false;
    const done = v => { if (finished) return; finished = true; document.removeEventListener('keydown', onKey, true); ov.remove(); resolve(v); };
    const mk = (label, bg, v) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label;
      b.style.cssText = 'display:block;width:100%;margin:0 0 8px;padding:11px 12px;border:2px solid #000;border-radius:10px;font-weight:900;font-size:.88rem;line-height:1.35;cursor:pointer;background:' + bg + ';box-shadow:2px 2px 0 #000;color:#000;white-space:pre-line;font-family:sans-serif';
      b.addEventListener('click', e => { e.stopPropagation(); done(v); });
      card.appendChild(b);
    };
    (choices || []).forEach((label, i) => mk(label, i === 0 ? '#ffe566' : '#fff', i));
    mk(cancelLabel || I18n.t('cancel'), '#fff', -1);
    ov.addEventListener('click', e => { if (e.target === ov) done(-1); });
    document.addEventListener('keydown', onKey, true);
    ov.appendChild(card);
    document.body.appendChild(ov);
    try { if (opts && typeof opts.onMount === 'function') opts.onMount(ov); } catch (_) {}
  });
}

function appConfirm(msg, onOk, okLabel, onCancel) {  // onCancel (opcional, v40.49): se llama al pulsar Cancelar
  const overlay  = _appConfirmGetEl();
  const msgEl    = document.getElementById(`${_APP_CONFIRM_ID}_msg`);
  const okBtn    = document.getElementById(`${_APP_CONFIRM_ID}_ok`);
  const cancelBtn= document.getElementById(`${_APP_CONFIRM_ID}_cancel`);
  msgEl.textContent = msg;
  okBtn.textContent = okLabel || I18n.t('accept');
  overlay.style.opacity = '1';
  overlay.style.pointerEvents = 'all';
  const close = (exec) => {
    overlay.style.opacity = '0';
    overlay.style.pointerEvents = 'none';
    okBtn.removeEventListener('click', onYes);
    cancelBtn.removeEventListener('click', onNo);
    if (exec && onOk) onOk();
    else if (!exec && onCancel) onCancel();
  };
  const onYes = () => close(true);
  const onNo  = () => close(false);
  okBtn.addEventListener('click', onYes);
  cancelBtn.addEventListener('click', onNo);
}

/* ══════════════════════════════════════════
   CONDICIONES DE USO — primera aceptación (v42.90)
   Hasta la v42.89 se pedían al abrir la app, en la ventana de bienvenida (index.html, #cxIntro). Petición de Alberto: ahora no
   salen al acceder, sino la PRIMERA vez que se toca «✚ Nueva obra» (my-works.js, _mcCreateBlankWork): leer y navegar no
   obliga a aceptar nada, crear sí. Se usa la misma marca de siempre (localStorage cx_terms_accepted_v1), así que quien ya las
   había aceptado no vuelve a verlas. Sin la casilla marcada «Continuar» no se activa; «Cancelar», tocar fuera o Escape cierran
   sin aceptar (y sin crear la obra). El enlace abre las condiciones en una pestaña nueva (vista #terms, views.js).
   ══════════════════════════════════════════ */
const CX_TERMS_KEY = 'cx_terms_accepted_v1';
let _cxTermsMem     = false;   // aceptadas en esta sesión aunque el navegador no deje escribir en localStorage
let _cxTermsPending = null;    // promesa del diálogo abierto: un segundo toque no abre otro encima

function cxTermsAccepted() {
  if (_cxTermsMem) return true;
  try { return !!localStorage.getItem(CX_TERMS_KEY); } catch (_) { return false; }
}

// Resuelve true si las condiciones ya estaban aceptadas o se aceptan ahora; false si se cancela.
function cxAskTerms() {
  if (cxTermsAccepted()) return Promise.resolve(true);
  if (_cxTermsPending) return _cxTermsPending;
  _cxTermsPending = new Promise(resolve => {
    const ov = document.createElement('div');
    ov.id = 'cxTermsModal';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'cxTermsTitle');
    ov.innerHTML = `
      <div class="cx-terms-card">
        <p class="cx-terms-title" id="cxTermsTitle">${I18n.t('intro_termsAskTitle')}</p>
        <label class="cx-terms-check">
          <input type="checkbox" id="cxTermsCheck">
          <span>${I18n.t('intro_acceptPrefix')}</span>
          <a href="#terms" target="_blank" rel="noopener">${I18n.t('intro_termsLink')}</a>
        </label>
        <div class="cx-terms-actions">
          <button type="button" class="btn btn-outline" id="cxTermsCancel">${I18n.t('cancel')}</button>
          <button type="button" class="btn btn-primary" id="cxTermsOk" disabled>${I18n.t('intro_continue')}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const chk = ov.querySelector('#cxTermsCheck'), ok = ov.querySelector('#cxTermsOk'), cancel = ov.querySelector('#cxTermsCancel');
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
    function close(accepted) {
      document.removeEventListener('keydown', onKey, true);
      ov.remove();
      _cxTermsPending = null;
      if (accepted) {
        _cxTermsMem = true;
        try { localStorage.setItem(CX_TERMS_KEY, '1'); } catch (_) {}
      }
      resolve(accepted);
    }
    chk.addEventListener('change', () => { ok.disabled = !chk.checked; });
    ok.addEventListener('click', () => { if (chk.checked) close(true); });
    cancel.addEventListener('click', () => close(false));
    // Tocar fuera cierra, pero en el CLIC (no al empezar el toque): si se quitara el diálogo en el pointerdown, el clic que el
    // navegador genera justo después caería sobre lo que haya debajo (un botón de la cabecera, p. ej.) y lo activaría.
    // Solo cuenta si el toque empezó Y terminó fuera de la tarjeta (arrastrar desde dentro del texto no lo cierra).
    let _down = false;
    ov.addEventListener('pointerdown', e => { _down = (e.target === ov); });
    ov.addEventListener('click', e => { const d = _down; _down = false; if (d && e.target === ov) close(false); });
    document.addEventListener('keydown', onKey, true);
    try { chk.focus({ preventScroll: true }); } catch (_) {}   // teclado en PC: Espacio marca, Tab llega a los botones
  });
  return _cxTermsPending;
}

/* ══════════════════════════════════════════
   CONTADOR DE CARGA BLOQUEANTE — my-works → editor
   Se inicia al tocar "editar" sobre cualquier obra (ver my-works.js) y
   bloquea toda interacción con la app hasta que el editor general confirma
   que la obra está COMPLETAMENTE cargada (ver EditorView_init / edLoadProject
   en editor.js, a través de window._edFullyLoadedPromise).
   Vive en document.body (fuera de #appView) a propósito: el router SPA
   reemplaza el innerHTML de #appView al navegar de my-works a editor, así
   que un overlay dentro de #appView desaparecería a mitad de la transición.
   ══════════════════════════════════════════ */
let _cxLoadOverlayTimer    = null;
let _cxLoadOverlaySecs     = 0;
let _cxLoadOverlaySafety   = null;
let _cxLoadOverlayOnCancel = null; // callback vigente del botón Cancelar (null = sin botón)
// v41.69 — hora (Date.now) del último progreso REAL anotado (ver _cxLoadOverlayPoke) y tiempo sin ningún progreso
// tras el cual la carga se da por colgada. «let» (no const) a propósito: las pruebas lo acortan.
let _cxLoadOverlayLastProgress = 0;
let _CX_LOAD_STALL_MS = 25000;

// title: texto del overlay. onCancel (opcional, v40.09): si se pasa una
// función, muestra un botón Cancelar que la ejecuta al tocarlo — para
// operaciones largas y genuinamente interrumpibles sin dejar nada a medias
// (petición explícita de Alberto para "Convertir hojas en animación": nada
// que construye este overlay debe poder dejar al usuario sin forma de
// cerrarlo si tarda). Las llamadas existentes que no pasan onCancel siguen
// exactamente igual que antes — sin botón, mismo comportamiento de siempre.
function _cxLoadOverlayShow(title, onCancel) {
  let ov = document.getElementById('_cxLoadOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = '_cxLoadOverlay';
    ov.style.cssText = [
      'position:fixed;inset:0;z-index:999999',
      'background:rgba(0,0,0,0.82)',
      'display:flex;flex-direction:column;align-items:center;justify-content:center',
      'color:#fff;font-family:sans-serif;text-align:center;padding:24px',
      'touch-action:none'
    ].join(';');
    ov.innerHTML = `
      <img src="loading-icon.png?v=36.42" alt="${I18n.t('loadingAlt')}" style="width:48px;height:auto;margin-bottom:16px">
      <div id="_cxLoadOvTitle" style="font-size:1.1rem;font-weight:700;margin-bottom:16px"></div>
      <span id="_cxLoadOvSecs" style="font-size:.9rem;opacity:.8">0s</span>
      <button id="_cxLoadOvCancel" type="button" style="display:none;margin-top:20px;
              padding:10px 22px;border:2px solid #fff;border-radius:10px;background:transparent;
              color:#fff;font-weight:700;font-size:.9rem;cursor:pointer">${I18n.t('cancel')}</button>
    `;
    // Bloquear scroll/gestos por debajo aunque algo intente moverse mientras carga
    ov.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.body.appendChild(ov);
    // Un único listener para toda la vida del elemento — lee el callback
    // VIGENTE en _cxLoadOverlayOnCancel en el momento del toque, en vez de
    // añadir/quitar un listener nuevo en cada _cxLoadOverlayShow() (así no
    // se van acumulando listeners de llamadas anteriores).
    document.getElementById('_cxLoadOvCancel').addEventListener('click', () => {
      const cb = _cxLoadOverlayOnCancel;
      _cxLoadOverlayHide();
      if (cb) cb();
    });
  }
  const titleEl = document.getElementById('_cxLoadOvTitle');
  if (titleEl) titleEl.textContent = title || I18n.t('mc_openingWork');
  _cxLoadOverlaySecs = 0;
  const secsEl = document.getElementById('_cxLoadOvSecs');
  if (secsEl) secsEl.textContent = '0s';
  _cxLoadOverlayOnCancel = (typeof onCancel === 'function') ? onCancel : null;
  const cancelBtn = document.getElementById('_cxLoadOvCancel');
  if (cancelBtn) cancelBtn.style.display = _cxLoadOverlayOnCancel ? 'inline-block' : 'none';
  clearInterval(_cxLoadOverlayTimer);
  _cxLoadOverlayTimer = setInterval(() => {
    _cxLoadOverlaySecs++;
    const el = document.getElementById('_cxLoadOvSecs');
    if (el) el.textContent = _cxLoadOverlaySecs + 's';
  }, 1000);
  _cxLoadOverlayArmSafety();
  ov.style.display = 'flex';
}

// Seguridad: nunca bloquear la app de forma permanente si algo falla y ningún
// camino de código llega a llamar a _cxLoadOverlayHide(). Antes de v40.09
// este plazo era fijo desde _cxLoadOverlayShow() y nunca se reiniciaba — una
// operación legítimamente larga (p.ej. "Convertir hojas en animación" con
// muchas hojas) se topaba con él a los 25s en marcha SIN que nada hubiera
// fallado, y el overlay se ocultaba solo con el aviso genérico de "tardando
// más de lo normal" mientras el trabajo real seguía en curso detrás — el
// aviso quedaba mal (parecía que algo se había colgado) y encima dejaba de
// proteger la operación de choques con cambios del usuario a mitad de
// proceso (ver comentario de _gcpCpBuildFromRange). Arreglo: cada llamada a
// _cxLoadOverlayUpdate() (progreso real reportado por quien esté haciendo el
// trabajo) reinicia este mismo plazo desde aquí — el aviso de "tardando más"
// pasa a significar "25s SIN ningún progreso nuevo", no "25s en total desde
// que empezó", que es lo que de verdad hace falta saber.
//
// v41.69 — Alberto (Android): al abrir una obra pesada con descarga lenta pero constante, el contador se cerraba
// solo con el aviso de «tardando más de lo normal» y poco después la obra se abría bien. Causa: la descarga de la obra
// (varias peticiones grandes) y la carga posterior del editor no avisaban de NINGÚN progreso, así que los 25 s corrían
// desde el último aviso de título —antes de empezar a descargar— y se agotaban con la descarga avanzando con normalidad
// (y además dejaban la app sin bloquear mientras la carga seguía, que es justo lo que el contador debe impedir).
// Ahora el plazo mide de verdad «sin ningún progreso»:
//   · quien trabaja avisa con _cxLoadOverlayPoke() (cada trozo de descarga que llega, cada capa procesada…);
//   · si el temporizador llega MUY tarde es que el hilo principal estaba ocupado (decodificando/montando una obra
//     pesada en un móvil lento): eso es trabajo en marcha, no un cuelgue, y cuenta como progreso;
//   · solo si pasan 25 s sin trozos de descarga, sin avisos y con el hilo libre se da por colgado (como siempre).
function _cxLoadOverlayArmSafety() {
  clearTimeout(_cxLoadOverlaySafety);
  _cxLoadOverlayLastProgress = Date.now();
  _cxLoadOverlayWatch(_CX_LOAD_STALL_MS);
}

function _cxLoadOverlayWatch(wait) {
  const due = Date.now() + wait;
  _cxLoadOverlaySafety = setTimeout(() => {
    const now = Date.now();
    if (now - due > 1500) _cxLoadOverlayLastProgress = now; // hilo principal ocupado (o app en segundo plano): sigue vivo
    const idle = now - _cxLoadOverlayLastProgress;
    if (idle < _CX_LOAD_STALL_MS) { _cxLoadOverlayWatch(_CX_LOAD_STALL_MS - idle + 50); return; } // hubo progreso: esperar lo que falte
    _cxLoadOverlayHide();
    if (typeof showToast === 'function') showToast(I18n.t('loadingSlowWarn'));
  }, wait);
}

// Progreso real sin cambiar el título (barato: solo anota la hora). Lo llaman las descargas (cada trozo recibido) y
// los procesos largos entre un aviso de título y el siguiente.
function _cxLoadOverlayPoke() {
  _cxLoadOverlayLastProgress = Date.now();
}

// ¿Está el contador bloqueante en pantalla? Las descargas solo leen por trozos (para poder avisar de progreso) mientras lo está.
function _cxLoadOverlayActive() {
  const ov = document.getElementById('_cxLoadOverlay');
  return !!ov && ov.style.display !== 'none';
}

function _cxLoadOverlayUpdate(title) {
  const el = document.getElementById('_cxLoadOvTitle');
  if (el) el.textContent = title;
  // Progreso real → la operación sigue viva: reiniciar la red de seguridad
  // (ver _cxLoadOverlayArmSafety). Sin esto, una operación con muchas
  // actualizaciones de progreso pero que en total tarda >25s se ocultaría
  // sola a mitad de proceso pese a estar avanzando con normalidad.
  _cxLoadOverlayArmSafety();
}

function _cxLoadOverlayHide() {
  clearInterval(_cxLoadOverlayTimer);
  clearTimeout(_cxLoadOverlaySafety);
  _cxLoadOverlayOnCancel = null;
  const ov = document.getElementById('_cxLoadOverlay');
  if (ov) ov.style.display = 'none';
}

function appAlert(msg) {
  const overlay  = _appConfirmGetEl();
  const msgEl    = document.getElementById(`${_APP_CONFIRM_ID}_msg`);
  const okBtn    = document.getElementById(`${_APP_CONFIRM_ID}_ok`);
  const cancelBtn= document.getElementById(`${_APP_CONFIRM_ID}_cancel`);
  msgEl.textContent = msg;
  okBtn.textContent = I18n.t('accept');
  cancelBtn.style.display = 'none';
  overlay.style.opacity = '1';
  overlay.style.pointerEvents = 'all';
  const close = () => {
    overlay.style.opacity = '0';
    overlay.style.pointerEvents = 'none';
    cancelBtn.style.display = '';
    okBtn.removeEventListener('click', close);
  };
  okBtn.addEventListener('click', close);
}

/* ══════════════════════════════════════════
   TECLADO VIRTUAL EN MODALES CON CAMPOS
   Afecta a: login/registro (.auth-card), cambiar/recuperar contraseña
   (.pwd-modal-card), nuevo proyecto en Mis Creaciones (.mc-modal-box),
   datos del proyecto del editor (.ed-modal-sheet) y el genérico .modal-box
   — los mismos 5 selectores que main.css ya agrupa bajo el comentario
   "Teclado virtual" (max-height:92dvh + overflow-y:auto). Esa regla por sí
   sola no basta: la app usa <meta viewport interactive-widget=
   overlays-content> (necesario para el editor, ver _tdSyncViewportHeight
   en editor-textdoc.js) y bajo ese modo NI window.innerHeight NI
   window.visualViewport.height reflejan el teclado — se quedan midiendo la
   pantalla completa aunque el teclado esté abierto tapando media pantalla
   (confirmado ya una vez al resolver este mismo problema para el editor de
   textos). Por eso dvh tampoco sirve aquí: no es un tamaño de viewport el
   que cambia, es un elemento flotante tapando por encima sin que el
   navegador considere que haya ningún "desbordamiento" que scrollear.

   Se reutiliza la MISMA técnica ya probada en editor-textdoc.js (no la
   Visual Viewport API sola, que ahí se demostró que no sirve en esta app):
   combinar navigator.virtualKeyboard.boundingRect.height con una sonda CSS
   invisible ligada a env(keyboard-inset-height), quedándose con el mayor
   de los dos. Sonda propia (_kbModalProbe), independiente de #tdKbProbe,
   para no tocar el sistema del editor de textos — ya afinado y delicado —
   por algo que cuesta nada duplicar (un div de 1px invisible).
   ══════════════════════════════════════════ */
const _KB_MODAL_SEL = '.auth-card, .pwd-modal-card, .mc-modal-box, .ed-modal-sheet, .modal-box';
const _KB_MODAL_MIN_H = 80; // px — por debajo de esto se considera "teclado cerrado" (filtra ruido)
let _kbModalAdjustedCard = null;
let _kbModalPollTimer = null;

function _kbModalProbeEl() {
  let probe = document.getElementById('_kbModalProbe');
  if (!probe) {
    probe = document.createElement('div');
    probe.id = '_kbModalProbe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:env(keyboard-inset-height, 0px);';
    document.body.appendChild(probe);
  }
  return probe;
}

function _kbModalReadHeight() {
  let apiH = 0;
  if ('virtualKeyboard' in navigator) {
    try { apiH = navigator.virtualKeyboard.boundingRect.height || 0; } catch (_e) { /* API presente pero rechaza leerse: seguir con la sonda CSS */ }
  }
  const probeH = _kbModalProbeEl().getBoundingClientRect().height || 0;
  return Math.max(apiH, probeH);
}

function _kbModalResetCard(card) {
  if (!card) return;
  card.style.maxHeight = '';
  if (card.parentElement) card.parentElement.style.alignItems = '';
}

function _kbModalAdjust() {
  const active = document.activeElement;
  const card = (active && active.closest) ? active.closest(_KB_MODAL_SEL) : null;
  const kbH  = _kbModalReadHeight();

  if (card && kbH > _KB_MODAL_MIN_H) {
    if (_kbModalAdjustedCard && _kbModalAdjustedCard !== card) _kbModalResetCard(_kbModalAdjustedCard);
    // Base "pantalla completa" — bajo overlays-content ninguna de las dos
    // refleja el teclado, así que sirven igual; se prefiere visualViewport
    // por si acaso algún día refleja además la barra de URL del navegador.
    const baseH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const safeHeight = Math.max(120, Math.round(baseH - kbH - 24));
    card.style.maxHeight = safeHeight + 'px';
    // Alinear arriba mientras el teclado está abierto: si el modal se queda
    // centrado en el alto COMPLETO (que no se encoge), el centrado se calcula
    // sobre una caja más alta de lo que en realidad se ve y la tarjeta puede
    // quedar recolocada fuera de la zona visible real, aunque ya quepa entera.
    if (card.parentElement) card.parentElement.style.alignItems = 'flex-start';
    _kbModalAdjustedCard = card;
  } else if (_kbModalAdjustedCard) {
    _kbModalResetCard(_kbModalAdjustedCard);
    _kbModalAdjustedCard = null;
  }
}

if ('virtualKeyboard' in navigator) {
  try {
    navigator.virtualKeyboard.overlaysContent = true;
    navigator.virtualKeyboard.addEventListener('geometrychange', () => _kbModalAdjust());
  } catch (_e) { /* contexto no seguro u otro motivo por el que la API rechace activarse */ }
}

document.addEventListener('focusin', e => {
  const t = e.target;
  if (!t || !t.closest || !t.closest(_KB_MODAL_SEL)) return;
  // El evento de foco llega antes de que el teclado termine de animarse (el
  // retardo varía bastante entre dispositivos) — se reintenta varias veces
  // en vez de fiarse de una sola lectura, mismo patrón que en
  // editor-textdoc.js para este mismo problema.
  [50, 200, 400, 650].forEach(ms => setTimeout(() => {
    _kbModalAdjust();
    t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, ms));
  clearInterval(_kbModalPollTimer);
  _kbModalPollTimer = setInterval(_kbModalAdjust, 350);
});

document.addEventListener('focusout', e => {
  const t = e.target;
  if (!t || !t.closest || !t.closest(_KB_MODAL_SEL)) return;
  clearInterval(_kbModalPollTimer);
  setTimeout(_kbModalAdjust, 50);
});

/* ══════════════════════════════════════════
   TECLADO VIRTUAL BAJO LA VENTANA DE AYUDA (v40.58)
   La ayuda de bocadillos / cajas de texto se abre sola medio segundo después
   de crear el objeto — justo cuando la edición en el propio lienzo (el
   textarea in situ del editor) acaba de subir el teclado. Aquí el foco NO
   está dentro de la ventana de ayuda sino en ese textarea, de modo que
   _kbModalAdjust (que solo actúa sobre el modal que CONTIENE el campo
   enfocado) no la toca, y el teclado — que bajo overlays-content flota por
   encima sin encoger nada — tapaba la parte baja de la ayuda: parte del
   texto o el enlace «No volver a mostrar esta ayuda».

   Se reutiliza tal cual la lectura de altura de teclado de arriba
   (_kbModalReadHeight: API VirtualKeyboard + sonda env(keyboard-inset-height),
   la mayor de las dos) — no se inventa otra. Mientras la ventana está abierta:
     · padding-bottom del fondo = altura del teclado → la caja se centra
       verticalmente en el hueco libre POR ENCIMA del teclado (no en la
       pantalla completa) y el fondo oscuro sigue cubriéndolo todo;
     · max-height de la caja = ese hueco menos un margen → si no cabe entera
       se encoge, y su cuerpo (.sc-body, ya overflow-y:auto) hace scroll
       por dentro; el enlace de «No volver a mostrar» sigue alcanzable.
   Vale igual en vertical que en horizontal: se recalcula con cada
   geometrychange, cada resize (giro del móvil) y, como red de seguridad,
   cada 200 ms mientras siga abierta (el teclado tarda un tiempo variable
   en terminar de animarse y a veces geometrychange llega antes de que lo
   haga — el mismo motivo por el que _kbModalAdjust reintenta y sondea).
   Al cerrarse la ventana, por cualquiera de sus caminos (✕, tocar fuera,
   «No volver a mostrar»…), el siguiente ciclo detecta que ya no está abierta,
   deja los estilos como estaban y para el sondeo: no hace falta enganchar
   cada punto de cierre. Sin teclado (PC, o el móvil sin él) no hace nada.
   ══════════════════════════════════════════ */
const _KB_HELP_MARGIN = 16; // px en total (8 arriba + 8 abajo) entre la caja de ayuda y el teclado
const _KB_HELP_MIN_H  = 88; // px — alto mínimo de la caja (cabecera + una línea): por debajo no sirve de nada encoger más
let _kbHelpPollTimer = null;

function _kbHelpModalFit() {
  const modal = document.getElementById('edHelpRefModal');
  if (!modal) return;
  const box = modal.querySelector('.sc-box');
  // Cerrada: no se lee el teclado (ni se crea la sonda) — solo se deja limpio lo que hubiera quedado puesto.
  const kbH = modal.classList.contains('open') ? _kbModalReadHeight() : 0;
  if (kbH > _KB_MODAL_MIN_H) {
    const fullH = modal.clientHeight || window.innerHeight; // el fondo es position:fixed;inset:0 → el padding va dentro, no cambia este alto
    const maxH  = Math.min(Math.round(fullH * 0.82), Math.max(_KB_HELP_MIN_H, Math.round(fullH - kbH - _KB_HELP_MARGIN))); // 82 % = el max-height de .sc-box sin teclado
    modal.style.paddingBottom = kbH + 'px';
    if (box) box.style.maxHeight = maxH + 'px';
  } else if (modal.style.paddingBottom || (box && box.style.maxHeight)) {
    modal.style.paddingBottom = '';
    if (box) box.style.maxHeight = '';
  }
}

// Lo llama _edHelpOpenWindow (editor.js) al abrir la ventana: ajusta ya, antes de pintar, y vigila mientras siga abierta.
function _kbHelpModalWatch() {
  clearInterval(_kbHelpPollTimer);
  _kbHelpModalFit();
  _kbHelpPollTimer = setInterval(() => {
    _kbHelpModalFit();
    const m = document.getElementById('edHelpRefModal');
    if (!m || !m.classList.contains('open')) { clearInterval(_kbHelpPollTimer); _kbHelpPollTimer = null; }
  }, 200);
}

if ('virtualKeyboard' in navigator) {
  try { navigator.virtualKeyboard.addEventListener('geometrychange', _kbHelpModalFit); } catch (_e) { /* ídem: API presente pero rechaza el listener */ }
}
window.addEventListener('resize', _kbHelpModalFit);

/* ============================================================
   ICONOS DESHACER/REHACER (SVG vectorial aportado por Alberto)
   ============================================================
   Sustituyen a los caracteres unicode ↩/↪ que se usaban antes en todos los
   botones de deshacer/rehacer de la app (toolbar principal, paneles de
   dibujo/formas/recorte, editor de trayectorias, Trix). Un único origen
   aquí (utils.js, carga antes que editor.js y views.js) en vez de repetir
   el SVG en cada sitio.

   fill="currentColor" (en vez del #000000 del archivo original) a
   propósito: igual que el carácter unicode al que sustituyen, estos
   botones aparecen tanto en paneles claros (icono debe verse negro) como
   en barras oscuras (icono debe verse blanco) — currentColor hereda el
   "color" CSS del botón en cada contexto, igual que hacía el texto.
   Se usan como <svg> inline (interpolados en las plantillas de botón),
   nunca como <img src>: una imagen no hereda color de esta forma. */
const ICON_UNDO_SVG = '<svg viewBox="0 0 197 183" width="0.85em" height="1em" style="display:inline-block;vertical-align:-0.15em;flex-shrink:0" aria-hidden="true" focusable="false"><g transform="translate(98.132 91.087)"><path d="M -97.132 -0.828 L 2.472 -90.087 L 54.604 -90.087 L -11.247 -25.151 L 96.218 -24.237 L 97.132 24.237 L -11.247 24.237 L 55.061 90.087 L 2.930 89.630 L -97.132 -0.828 Z" fill="currentColor"/></g></svg>';
const ICON_REDO_SVG = '<svg viewBox="0 0 197 183" width="0.85em" height="1em" style="display:inline-block;vertical-align:-0.15em;flex-shrink:0" aria-hidden="true" focusable="false"><g transform="translate(98.132 91.087)"><path d="M 97.132 -0.828 L -2.472 -90.087 L -54.604 -90.087 L 11.247 -25.151 L -96.218 -24.237 L -97.132 24.237 L 11.247 24.237 L -55.061 90.087 L -2.930 89.630 L 97.132 -0.828 Z" fill="currentColor"/></g></svg>';

/* Milisegundos de una fecha de la nube (0 si falta o no se puede leer). Tolera los
   formatos de PostgREST: «+00:00» / «Z» / «+00», microsegundos (se recortan a
   milisegundos, lo que entienden todos los navegadores) y fecha sin zona horaria
   (columna «timestamp» sin tz → se toma como UTC). Compartida por my-works.js
   (apertura de obras) y editor.js (guardado en la nube) — v40.50. */
function cxIsoMs(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1').replace(/([+-]\d{2})$/, '$1:00');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s += 'Z';
  const t = Date.parse(s);
  return isNaN(t) ? 0 : t;
}

/* Vuelve a pedir las imágenes de un contenedor que el navegador no pudo cargar (v42.15). Ocurre cuando se corta la red con la
   lista ya pintada (o al repintarla sin red, p. ej. al volver a mostrar un lote descargado de memoria): la <img> se queda rota
   y, aunque vuelva la conexión, el navegador no la reintenta por su cuenta. Asignar de nuevo el mismo src hace una petición
   nueva (comprobado en Chromium). Solo toca las que YA terminaron y quedaron rotas (complete + naturalWidth 0): las que aún
   cargan, las que cargaron bien y las data: se dejan como están. Devuelve cuántas se reintentan.
   Compartida por home.js («Publicados») y admin.js (pestañas), al volver la conexión. */
function cxReloadBrokenImages(root) {
  if (!root || !root.querySelectorAll) return 0;
  let n = 0;
  root.querySelectorAll('img').forEach(img => {
    const s = img.getAttribute('src');
    if (!s || /^data:/i.test(s) || !img.complete || img.naturalWidth > 0) return;
    img.src = s; n++;
  });
  return n;
}

/* Longitud mínima de contraseña (v40.53). La documentación de Supabase desaconseja menos de 8.
   Solo se exige al REGISTRARSE y al CAMBIAR/RESTABLECER la contraseña — NUNCA al iniciar sesión:
   quien ya tiene una de 6 o 7 caracteres debe poder seguir entrando. Si se cambia este número hay
   que actualizar también los textos errPassLen y passwordTooShort (ES/EN, i18n.js) y el ajuste
   «Minimum password length» de Authentication → Sign In / Providers → Email en Supabase (el
   servidor aplica el suyo aunque el cliente se salte la comprobación). */
const CX_MIN_PASSWORD_LENGTH = 8;
