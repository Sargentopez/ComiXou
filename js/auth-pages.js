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
   auth-pages.js — Login y Registro (SPA)
   AuthView_init() se llama cada vez que el router renderiza
   la vista login o register — busca elementos frescos del DOM.
   ============================================================ */

// Franja blanca tras el título de las ventanas fuera del editor (login,
// registro, cambiar/recuperar contraseña) — mismo criterio que en el
// editor (ver _edFitWindowTitlePill/_edWinTitleHeaderSel en editor.js):
// desde el borde izquierdo de la ventana hasta el final del texto,
// semicírculo a la derecha. Selectores en lista para poder cubrir varias
// cabeceras con la misma función, igual que hace el editor.
const _WIN_TITLE_HEADER_SEL = '.auth-card-header, .pwd-modal-header, #creditsModal .sc-header';
const _WIN_TITLE_SEL = '.auth-title, .pwd-modal-title, #creditsModal .sc-title';
function _winFitTitlePill(){
  document.querySelectorAll(_WIN_TITLE_HEADER_SEL).forEach(header => {
    const title = header.querySelector(_WIN_TITLE_SEL);
    if (!title) return;
    let pill = header.querySelector(':scope > .win-title-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.className = 'win-title-pill';
      pill.setAttribute('aria-hidden', 'true');
      header.insertBefore(pill, header.firstChild);
    }
    const headerRect = header.getBoundingClientRect();
    const titleRect  = title.getBoundingClientRect();
    if (titleRect.width <= 0) { pill.style.width = '0px'; return; }
    const vPad = titleRect.height * 0.067;
    pill.style.top    = (titleRect.top - headerRect.top - vPad) + 'px';
    pill.style.height = (titleRect.height + vPad * 2) + 'px';
    pill.style.width  = Math.max(0, titleRect.right - headerRect.left + 4) + 'px';
  });
}
window.removeEventListener('resize', _winFitTitlePill); // evita duplicados si AuthView_init se llama varias veces
window.addEventListener('resize', _winFitTitlePill);

function AuthView_init() {
  _winFitTitlePill();
  // v42.84 — la PRIMERA vez que se abre una de estas ventanas en la sesión, auth.css aún no está aplicado cuando se mide el título (el
  // router añade el <link> y llama a init sin esperarlo): la franja blanca salía con el ancho del título SIN estilos (416 px en una
  // tarjeta de 376), sin su semicírculo, y la tarjeta se podía desplazar de lado. Es justo lo que se ve al llegar desde el enlace del
  // correo. Se vuelve a medir en cuanto el CSS esté puesto y cuando acaben de cargar las fuentes (medir de nuevo no cambia nada si ya estaba bien).
  const _cssLink = document.querySelector('link[href="css/auth.css"]');
  if (_cssLink && !_cssLink.sheet) _cssLink.addEventListener('load', _winFitTitlePill, { once: true });
  requestAnimationFrame(() => requestAnimationFrame(_winFitTitlePill));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(_winFitTitlePill);

  // ── Cerrar al clicar fuera de la tarjeta ──
  const authMain = document.querySelector('.auth-main');
  if (authMain) {
    authMain.addEventListener('pointerdown', e => {
      // Si el click/tap es directamente en el overlay (no en la tarjeta), volver atrás
      if (e.target === authMain) Router.go('home');
    });
  }

  // ── Mostrar/ocultar contraseña ──
  const passToggle = document.getElementById('passToggle');
  if (passToggle) {
    passToggle.addEventListener('click', () => {
      const passEl = document.getElementById('loginPass') || document.getElementById('regPass');
      if (!passEl) return;
      const hide = passEl.type === 'password';
      document.querySelectorAll('input[id*="Pass"], input[id*="pass"]')
        .forEach(inp => inp.type = hide ? 'text' : 'password');
      passToggle.textContent = hide ? '🙈' : '👁';
    });
  }

  // ── ¿Olvidaste tu contraseña? ──
  const forgotLink = document.getElementById('forgotPassLink');
  if (forgotLink) {
    forgotLink.addEventListener('click', e => {
      e.preventDefault();
      if (typeof openChangePasswordModal === 'function') openChangePasswordModal();
    });
  }

  // ── v42.84 · Aviso de la ventana «Entrar» ──
  // Quien manda a la persona aquí (el enlace de confirmación del correo, o el botón «Ir a Entrar» tras registrarse) deja en Auth
  // el aviso que toca y el correo que debe traer escrito; se recoge una sola vez.
  if (document.getElementById('loginNotice') && typeof Auth !== 'undefined' && Auth.takeLoginNotice) {
    const n = Auth.takeLoginNotice();
    if (n) {
      const emailInp = document.getElementById('loginEmail');
      if (n.email && emailInp && !emailInp.value) emailInp.value = n.email;
      if (n.key) _authLoginNotice(n.key === 'confirmOk' ? 'ok' : 'warn', I18n.t(n.key), false, 'link');
    }
  }
  const noticeResend = document.getElementById('loginNoticeResend');
  if (noticeResend) {
    noticeResend.addEventListener('click', () => {
      const email = document.getElementById('loginEmail').value.trim();
      _authResend(noticeResend, email, (msg, isErr) => _authLoginNotice(isErr ? 'warn' : 'ok', msg, true, 'login'));
    });
  }

  // ── LOGIN ──
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    // Usar click en el botón submit en vez de submit del form
    // (más fiable en SPA con HTML inyectado)
    
    async function doLogin(e) {
      if (e) e.preventDefault();
      clearErrors();
      _authHideLoginNotice('login');   // v42.84: el aviso que dejó un intento anterior ya no vale (los que vienen del enlace se quedan)

      const email = document.getElementById('loginEmail').value.trim();
      const pass  = document.getElementById('loginPass').value;
      let valid = true;

      if (!email) {
        showError('emailError', I18n.t('errRequired')); valid = false;
      } else if (!isValidEmail(email)) {
        showError('emailError', I18n.t('errEmail')); valid = false;
      }
      if (!pass) {
        showError('passError', I18n.t('errRequired')); valid = false;
      }
      if (!valid) return;

      const submitBtn = loginForm.querySelector('button[type="submit"]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '…'; }

      const result = await Auth.login(email, pass);

      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = I18n.t('loginBtn') || 'Entrar'; }

      if (!result.ok) {
        // v42.84: la contraseña es correcta pero falta confirmar el correo → aviso claro con botón para reenviarlo, no «contraseña incorrecta»
        if (result.err === 'errEmailNotConfirmed') {
          _authLoginNotice('warn', I18n.t('errEmailNotConfirmed'), true, 'login');
          return;
        }
        showError('passError', I18n.t(result.err));
        return;
      }

      showToast(I18n.t('loginOk'));
      setTimeout(() => {
        // Retomar guardado en la nube pendiente de cuando el usuario era
        // anónimo (ver ed_confirmLoginCloud en editor.js) — v38.30, Alberto:
        // la petición original era guardar en la nube, así que debe
        // completarse ahora, no quedar solo disponible en local. Reabrimos
        // la obra con el mismo mecanismo que usa "Mis obras" para editar
        // (cx_edit_id) y EditorView_init dispara el guardado en la nube en
        // cuanto la obra termine de cargar (ver window._edFullyLoadedPromise).
        const _pendingCloud = sessionStorage.getItem('cx_pendingCloudSave');
        sessionStorage.removeItem('cx_pendingCloudSave');
        if (_pendingCloud) {
          sessionStorage.setItem('cx_edit_id', _pendingCloud);
          sessionStorage.setItem('cx_resumeCloudSave', _pendingCloud);
          Router.go('editor');
          requestAnimationFrame(() => Header.refresh());
          return;
        }
        // T7: ir a ruta pendiente si existe (ej: "Crear" sin sesión)
        const _pending = sessionStorage.getItem('pendingRoute');
        sessionStorage.removeItem('pendingRoute');
        Router.go(_pending || 'home');
        requestAnimationFrame(() => Header.refresh());
      }, 600);
    }

    loginForm.addEventListener('submit', doLogin);
    // Solo un listener: form submit cubre tanto teclado (Enter) como click en el botón
  }

  // ── REGISTRO ──
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {

    async function doRegister(e) {
      if (e) e.preventDefault();
      clearErrors();

      const username = document.getElementById('regUsername').value.trim();
      const email    = document.getElementById('regEmail').value.trim();
      const pass     = document.getElementById('regPass').value;
      const passConf = document.getElementById('regPassConf').value;
      let valid = true;

      if (!username) { showError('usernameError', I18n.t('errRequired')); valid = false; }
      if (!email)    { showError('emailError', I18n.t('errRequired')); valid = false; }
      else if (!isValidEmail(email)) { showError('emailError', I18n.t('errEmail')); valid = false; }
      if (!pass)     { showError('passError', I18n.t('errRequired')); valid = false; }
      else if (pass.length < CX_MIN_PASSWORD_LENGTH) { showError('passError', I18n.t('errPassLen')); valid = false; }
      if (pass !== passConf) { showError('passConfError', I18n.t('errPassMatch')); valid = false; }
      if (!valid) return;

      const submitBtn = registerForm.querySelector('button[type="submit"]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '…'; }

      const result = await Auth.register(username, email, pass);

      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = I18n.t('registerBtn') || 'Crear cuenta'; }

      if (!result.ok) {
        const msg = result.detail ? `${I18n.t(result.err)} (${result.detail})` : I18n.t(result.err);
        // errUsernameExists → señalar el campo username, no el email
        const errField = result.err === 'errUsernameExists' ? 'usernameError' : 'emailError';
        showError(errField, msg);
        return;
      }

      // v42.84: con la confirmación de correo activada la cuenta aún no sirve para entrar → aviso que se queda en pantalla
      if (result.confirm) { _authShowRegConfirm(result.email || email); return; }

      showToast(I18n.t('registerOk'));
      setTimeout(() => Router.go('login'), 1000);
    }

    registerForm.addEventListener('submit', doRegister);
    // Solo un listener: form submit cubre tanto teclado (Enter) como click en el botón
  }
}

// ── v42.84 · Confirmación de la cuenta por correo ──
const _CX_RESEND_COOLDOWN_S = 60;   // Supabase solo deja un correo de confirmación cada 60 s por dirección

// Aviso de la ventana «Entrar». kind: 'ok' (verde) o 'warn' (amarillo) · withResend: enseña «Reenviar correo» ·
// src: 'link' (viene del enlace del correo: se queda) o 'login' (lo ha provocado un intento de entrar: se quita en el siguiente).
function _authLoginNotice(kind, text, withResend, src) {
  const box = document.getElementById('loginNotice');
  const txt = document.getElementById('loginNoticeText');
  const btn = document.getElementById('loginNoticeResend');
  if (!box || !txt) return;
  txt.textContent = text;              // siempre textContent: nada de lo que se muestre aquí pasa por innerHTML
  box.dataset.kind = kind;
  box.dataset.src  = src || '';
  box.hidden = false;
  if (btn) btn.hidden = !withResend;
}
function _authHideLoginNotice(onlySrc) {
  const box = document.getElementById('loginNotice');
  if (!box || (onlySrc && box.dataset.src !== onlySrc)) return;
  box.hidden = true;
}

// Cuenta atrás del botón «Reenviar correo»: mientras corre no se puede pulsar (Supabase contestaría 429).
function _authCooldown(btn, seconds) {
  if (!btn) return;
  if (btn._cxTimer) clearInterval(btn._cxTimer);
  let left = seconds;
  btn.disabled = true;
  btn.textContent = I18n.t('resendConfirmWait', { n: left });
  btn._cxTimer = setInterval(() => {
    if (!btn.isConnected) { clearInterval(btn._cxTimer); btn._cxTimer = null; return; }   // la vista ya se cerró
    left -= 1;
    if (left <= 0) {
      clearInterval(btn._cxTimer); btn._cxTimer = null;
      btn.disabled = false;
      btn.textContent = I18n.t('resendConfirm');
    } else {
      btn.textContent = I18n.t('resendConfirmWait', { n: left });
    }
  }, 1000);
}

// Pide a Supabase otro correo de confirmación. say(texto, esError) enseña el resultado donde toque (aviso de «Entrar» o panel del registro).
async function _authResend(btn, email, say) {
  if (!btn || btn.disabled) return;
  if (!isValidEmail(email)) { say(I18n.t('errEmail'), true); return; }
  btn.disabled = true;
  const res = await Auth.resendConfirmation(email);
  if (res.ok) { say(I18n.t('resendOk'), false); _authCooldown(btn, _CX_RESEND_COOLDOWN_S); return; }
  say(I18n.t(res.err), true);
  if (res.err === 'errMailLimit') _authCooldown(btn, _CX_RESEND_COOLDOWN_S);   // el límite de correos pide esperar: no insistir
  else btn.disabled = false;                                                   // sin red o fallo puntual: se puede reintentar ya
}

// Pantalla «Revisa tu correo» que sustituye al formulario de registro cuando la cuenta se ha creado pero falta confirmar el correo.
function _authShowRegConfirm(email) {
  const form  = document.getElementById('registerForm');
  const panel = document.getElementById('regConfirm');
  const txt   = document.getElementById('regConfirmText');
  const msg   = document.getElementById('regConfirmMsg');
  const resend = document.getElementById('regConfirmResend');
  const goBtn  = document.getElementById('regConfirmGo');
  if (!panel || !txt) return;
  // El correo va en negrita dentro de la frase. La frase se parte por {email} y el correo entra como texto (nunca innerHTML):
  // lo ha escrito la persona.
  const parts = I18n.t('regConfirmText').split('{email}');
  txt.textContent = '';
  txt.append(parts[0]);
  if (parts.length > 1) {
    const b = document.createElement('strong');
    b.textContent = email;
    txt.append(b, parts.slice(1).join('{email}'));
  }
  const say = (m, isErr) => {
    if (!msg) return;
    msg.textContent = m;
    msg.classList.add('visible');
    msg.classList.toggle('ok', !isErr);
  };
  if (resend) resend.addEventListener('click', () => _authResend(resend, email, say));
  if (goBtn) goBtn.addEventListener('click', () => {
    if (typeof Auth !== 'undefined' && Auth.setLoginNotice) Auth.setLoginNotice(null, email);   // «Entrar» con el correo ya escrito
    Router.go('login');
  });
  if (form) form.hidden = true;
  const sw = document.querySelector('.auth-switch');
  if (sw) sw.hidden = true;                      // «¿Ya tienes cuenta?» sobra: el panel trae su propio «Ir a Entrar»
  panel.hidden = false;
  _authCooldown(resend, _CX_RESEND_COOLDOWN_S);  // el correo acaba de salir: pedir otro ahora solo daría 429
  // Arriba del todo, solo en vertical: scrollIntoView movería también en horizontal (la franja del título es más ancha que la tarjeta)
  const am = document.querySelector('.auth-main');
  if (am) am.scrollTop = 0;
}

// ── Helpers ──
function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.classList.add('visible'); }
}
function clearErrors() {
  document.querySelectorAll('.form-error').forEach(el => {
    el.textContent = '';
    el.classList.remove('visible');
  });
}
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
