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
   auth.js  v6.0 — Autenticación híbrida
   - Login/Registro: Supabase Auth (JWT, seguro, multi-dispositivo)
   - Sesión: cacheada en localStorage para acceso síncrono
   - Sin usuarios de repuesto: admin y macario son cuentas reales de
     Supabase (v6.0 — el mecanismo FIXED_USERS se retiró tras confirmar
     que ambas funcionan con email/contraseña propios). Sin conexión,
     la app sigue siendo usable en modo invitado.

   v42.26 — LOCAL PRIMERO («offline first»). Las obras guardadas en el dispositivo
   son del dispositivo: no pueden depender de que la nube esté viva.
   Caso real (oct 2026): Supabase restringió el proyecto por cuota (todas las
   peticiones respondían 402); al intentar renovar el token, la app tomaba
   cualquier respuesta no-OK por «sesión inválida» y BORRABA la sesión (y el
   refresh token), y sin sesión «Mis creaciones» solo enseña obras de invitado:
   las obras de la cuenta, intactas en el dispositivo, dejaron de verse y no se
   podía volver a entrar porque el login también devolvía 402.
   · Un error del SERVIDOR (402, 408, 429, 5xx, red caída, tiempo agotado) NO
     cierra la sesión: solo la rechazo explícito del refresh token (400/401/403
     con error de token) lo hace — mismo criterio que supabase-js y Firebase Auth.
   · Si aun así no hay sesión (o ya se perdió con una versión anterior) y en el
     dispositivo hay obras de una cuenta, se recupera una IDENTIDAD LOCAL
     (`offline:true`, sin token): sirve para listar/editar/guardar en local
     (carpeta OPFS e índice por userId, como siempre) pero NO cuenta como sesión
     de nube (`isLogged()` es false). Al iniciar sesión de verdad la sustituye.
   · Cerrar sesión a propósito (`cs_loggedout`) NO recupera nada solo: ahí manda
     la decisión de la persona; «Mis creaciones» ofrece «Abrir sin conexión».
   ============================================================ */

const Auth = (() => {
  const KEY_SESSION   = 'cs_session';
  const KEY_LOGGEDOUT = 'cs_loggedout';   // v42.26: '1' = la persona cerró sesión a propósito (no recuperar la identidad local sola)
  const SB_URL      = 'https://qqgsbyylaugsagbxsetc.supabase.co';
  const SB_KEY      = 'sb_publishable_1bB9Y8TtvFjhP49kwLpZmA_nTVsE2Hd';

  // ── Detección del enlace de recuperación de contraseña ──────────────────
  // Supabase redirige aquí con el token en el #hash tras el email de
  // recuperación. Se comprueba y se limpia el hash ya, de forma síncrona,
  // ANTES de que Router.start() (línea posterior en index.html) intente
  // interpretarlo como nombre de ruta.
  let _recoveryToken = null;
  let _recoveryError = false;
  // v42.84 — CONFIRMACIÓN de la cuenta: el enlace del correo que llega al registrarse. Es de la misma familia que el de recuperación
  // pero lleva type=signup en el #hash; y si ha caducado o ya se usó, devuelve el MISMO #error=… que el de recuperación. Por eso
  // register() y resendConfirmation() piden a Supabase volver a «index.html?confirm=1»: esa marca distingue un enlace de otro.
  // Este enlace NO inicia sesión: se descarta el token y se abre «Entrar» (ver _openLoginWhenReady). La persona puede haber abierto
  // el correo en otro navegador u otro dispositivo que el de la app, y un enlace reenviado, o abierto de antemano por un escáner de
  // correo, no debe dejar una sesión abierta a quien lo toque.
  let _confirmState = null;   // 'ok' = enlace de confirmación abierto · 'bad' = caducado o ya usado · null = no venimos de él
  let _confirmEmail = '';     // correo de la cuenta, tal como lo trae el enlace: solo para rellenar el campo, nunca para fiarse de él
  (function _detectPasswordRecovery() {
    const hash = window.location.hash;
    if (!hash) return;
    const fromConfirm = /[?&]confirm=1(?:&|$)/.test(window.location.search);
    const cleanConfirmUrl = () => {   // quita #hash y la marca ?confirm=1, y deja el resto (p. ej. ?lang=)
      const qs = new URLSearchParams(window.location.search); qs.delete('confirm');
      const rest = qs.toString();
      history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : ''));
    };
    // Caso de error: Supabase devuelve #error=...&error_code=otp_expired&...
    // (enlace caducado o ya usado — típico de probar "olvidé contraseña" varias
    // veces seguidas: el servicio de correo por defecto de Supabase solo manda
    // 2 emails/hora por proyecto, así que los intentos de más reutilizan el
    // mismo enlace ya consumido).
    if (hash.includes('error=') && hash.includes('error_code=')) {
      if (fromConfirm) { _confirmState = 'bad'; cleanConfirmUrl(); return; }
      _recoveryError = true;
      history.replaceState(null, '', window.location.pathname + window.location.search);
      return;
    }
    if (hash.includes('type=signup') && hash.includes('access_token=')) {
      _confirmState = 'ok';
      try {   // el correo va en el propio token (solo se lee para rellenar el campo; no se comprueba ni se guarda el token)
        const jwt = new URLSearchParams(hash.slice(1)).get('access_token') || '';
        const claims = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        const em = claims && claims.email;
        if (typeof em === 'string' && em.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) _confirmEmail = em;
      } catch (_) {}
      cleanConfirmUrl();
      return;
    }
    if (!hash.includes('type=recovery') || !hash.includes('access_token=')) return;
    const params = new URLSearchParams(hash.slice(1));
    const token = params.get('access_token');
    if (!token) return;
    _recoveryToken = token;
    history.replaceState(null, '', window.location.pathname + window.location.search);
  })();

  async function _completeRecoveryLogin(token) {
    try {
      const res = await fetch(`${SB_URL}/auth/v1/user`, {
        headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) return;
      const userData = await res.json();
      const profile  = await _fetchProfile(userData.id, token);
      const role     = profile?.role || userData.user_metadata?.role || 'user';
      const username = profile?.username || userData.user_metadata?.username || (userData.email || '').split('@')[0];
      _saveSession(_buildSession(userData.id, username, userData.email, role, token));
      _openPasswordModalWhenReady();
    } catch (_) { /* enlace caducado o inválido — el usuario tendrá que pedir otro */ }
  }

  function _openPasswordModalWhenReady(beforeOpen) {
    const _open = () => {
      if (typeof beforeOpen === 'function') beforeOpen();
      if (typeof openChangePasswordModal === 'function') openChangePasswordModal();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _open, { once: true });
    } else {
      _open();
    }
  }

  // v42.84 — aviso que la vista «Entrar» enseña al abrirse, y el correo que debe traer ya escrito. Lo deja aquí quien manda a la
  // persona a esa vista (el enlace de confirmación o el aviso tras registrarse) y AuthView_init (auth-pages.js) lo recoge una vez.
  let _loginNotice = null;
  function setLoginNotice(key, email) { _loginNotice = { key: key || null, email: email || '' }; }
  function takeLoginNotice() { const n = _loginNotice; _loginNotice = null; return n; }

  function _openLoginWhenReady(key, email) {
    setLoginNotice(key, email);
    // El setTimeout deja que Router.start() (otro DOMContentLoaded, registrado después en index.html) pinte antes la portada:
    // si «Entrar» se abriera antes, start() la sustituiría (nunca restaura login/register al arrancar).
    const _open = () => setTimeout(() => { if (typeof Router !== 'undefined' && Router.go) Router.go('login'); }, 0);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _open, { once: true });
    else _open();
  }

  function getSession()    { return JSON.parse(localStorage.getItem(KEY_SESSION) || 'null'); }
  // v42.97 — Última cuenta que tuvo sesión en este dispositivo (solo id y nombre). Si la sesión desaparece, deviceIdentity() elige ESTA
  // cuenta antes que la dueña de la obra guardada más recientemente (que con varias cuentas en el dispositivo puede ser otra).
  const KEY_LASTACC = 'cs_last_account';
  function _rememberAccount(s) {
    try {
      if (s && typeof s.id === 'string' && s.id) {
        const cur = JSON.parse(localStorage.getItem(KEY_LASTACC) || 'null');
        if (!cur || cur.id !== s.id || (s.username && cur.username !== s.username)) localStorage.setItem(KEY_LASTACC, JSON.stringify({ id: s.id, username: s.username || (cur && cur.id === s.id ? cur.username : '') || '' }));
      }
    } catch (_) {}
  }
  function _saveSession(s) {
    localStorage.setItem(KEY_SESSION, JSON.stringify(s));
    _rememberAccount(s);
    // Una sesión de verdad (no la identidad local sin conexión) anula la marca de «cerré sesión a propósito».
    if (!s || !s.offline) { try { localStorage.removeItem(KEY_LOGGEDOUT); } catch (_) {} }
  }
  function _clearSession() { localStorage.removeItem(KEY_SESSION); }

  // ── v42.26 — ¿rechaza el servidor de forma DEFINITIVA la sesión? ───────────────────────────────────────────────
  // Solo entonces se cierra la sesión. 402 (proyecto restringido por cuota), 408, 429, 5xx, red caída o tiempo agotado
  // son «el servidor no puede atender AHORA», no «tu sesión ya no vale»: borrarla dejaba sin identidad —y sin ver sus
  // obras locales— a quien justo en ese momento no podía volver a iniciar sesión. GoTrue responde a un refresh token
  // inválido con 400 {error:'invalid_grant'|error_code:'refresh_token_not_found'|'refresh_token_already_used'…} y a una
  // sesión revocada con 401/403 (session_not_found, bad_jwt…); un cuerpo que no sea ese error (HTML de un proxy o de un
  // portal cautivo, JSON desconocido) NO es un rechazo.
  function _isAuthRejection(status, body) {
    if (status !== 400 && status !== 401 && status !== 403) return false;
    let txt = '';
    try {
      txt = [body && body.error, body && body.error_code, body && body.code, body && body.msg,
             body && body.message, body && body.error_description].join(' ').toLowerCase();
    } catch (_) {}
    return /refresh_token|invalid_grant|session_not_found|session_expired|bad_jwt|invalid.{0,12}(token|jwt)|jwt.{0,12}(expired|invalid)/.test(txt);
  }

  // ── v42.26 — OBRAS DEL DISPOSITIVO SIN SESIÓN ──────────────────────────────────────────────────────────────────
  // El índice local (cs_comics) guarda el dueño de cada obra (userId + username). De él se deduce qué cuenta usa este
  // dispositivo: la dueña de la obra guardada más recientemente (las obras de invitado, '_anon_', y los registros de
  // obras que solo existen en la nube —sin datos aquí— no cuentan). Sin escribir nada.
  const _UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function deviceIdentity() {
    try {
      const list = JSON.parse(localStorage.getItem('cs_comics') || '[]');
      if (!Array.isArray(list)) return null;
      const by = new Map();
      list.forEach(c => {
        if (!c || c.cloudOnly === true || typeof c.userId !== 'string' || !_UUID_RE.test(c.userId)) return;
        const t = Date.parse(c.updatedAt || c.createdAt || '') || 0;
        let e = by.get(c.userId);
        if (!e) { e = { id: c.userId, username: '', count: 0, t: -1 }; by.set(c.userId, e); }
        e.count++;
        if (t >= e.t) { e.t = t; e.username = c.username || c.author || e.username; }
      });
      let best = null;
      by.forEach(e => { if (!best || e.t > best.t) best = e; });
      // v42.97: la última cuenta que tuvo sesión aquí, si tiene obras en el dispositivo, gana a «la de la obra más reciente»
      try {
        const last = JSON.parse(localStorage.getItem(KEY_LASTACC) || 'null');
        const e = last && by.get(last.id);
        if (e) return { id: e.id, username: e.username || last.username || '—', count: e.count };
      } catch (_) {}
      return best ? { id: best.id, username: best.username || '—', count: best.count } : null;
    } catch (_) { return null; }
  }

  // Identidad local: misma forma que una sesión (el resto de la app lee cs_session.id/username para el índice y la
  // carpeta OPFS), pero sin token ni refresh token y marcada `offline`.
  function _offlineSession(dev) {
    return { id: dev.id, username: dev.username, email: '', role: 'user', token: null, offline: true };
  }
  // Las obras de invitado se reasignan a la cuenta igual que al iniciar sesión (ver _claimGuestWorks): si no, al
  // activarse la identidad quedarían ocultas (la lista filtra por dueño) aunque sus datos estén intactos.
  function _claimWhenReady(dev) {
    const run = () => { window._authAdoptPromise = _claimGuestWorks(dev.id, dev.username).catch(() => {}); };
    // storage.js (WorkStore) se carga DESPUÉS de este archivo: en el arranque se espera a que estén todos los scripts.
    if (typeof WorkStore !== 'undefined' || document.readyState !== 'loading') run();
    else document.addEventListener('DOMContentLoaded', run, { once: true });
  }
  // Recuperación automática: sin sesión, sin salida voluntaria y con obras de una cuenta en el dispositivo.
  function _adoptDeviceIdentity() {
    try {
      if (localStorage.getItem(KEY_LOGGEDOUT) === '1') return null;
      const cur = getSession();
      if (cur) return cur;
      const dev = deviceIdentity();
      if (!dev) return null;
      const s = _offlineSession(dev);
      _saveSession(s);
      _claimWhenReady(dev);
      return s;
    } catch (_) { return null; }
  }
  // v42.97 — La sesión de nube ya no sirve (token caducado sin refresh token, o el servidor la rechaza) pero SIGUE SIENDO LA MISMA
  // CUENTA: pasa a ser la identidad local de ESA cuenta (misma id y nombre) en vez de borrarse y «adivinar» una por la obra guardada
  // más recientemente (deviceIdentity). Con varias cuentas en el dispositivo la adivinanza podía dar OTRA: sus obras quedaban ocultas y
  // la carpeta OPFS de los datos pesados —que se elige por cs_session.id, ver storage.js— cambiaba, así que sin red «Editar» no
  // encontraba la copia local. Solo si la cuenta tiene obras en el dispositivo; si no, queda lo de antes (sin sesión / adivinar).
  function _hasDeviceWorksOf(id) {
    try {
      const raw = JSON.parse(localStorage.getItem('cs_comics') || '[]');
      return Object.values(raw || {}).some(c => c && c.cloudOnly !== true && c.userId === id);
    } catch (_) { return false; }
  }
  function _keepAccountOffline(prev) {
    try {
      if (localStorage.getItem(KEY_LOGGEDOUT) === '1') { _clearSession(); return null; }
      if (prev && typeof prev.id === 'string' && prev.id && _hasDeviceWorksOf(prev.id)) {
        const s = _offlineSession({ id: prev.id, username: prev.username || '' });
        _saveSession(s);
        _claimWhenReady({ id: s.id, username: s.username });
        return s;
      }
    } catch (_) {}
    _clearSession();
    return _adoptDeviceIdentity();
  }
  // La misma recuperación, pedida a mano («Abrir sin conexión» en Mis creaciones): también tras cerrar sesión a propósito.
  async function useDeviceIdentity() {
    try { localStorage.removeItem(KEY_LOGGEDOUT); } catch (_) {}
    const cur = getSession();
    if (cur) return cur;
    const dev = deviceIdentity();
    if (!dev) return null;
    const s = _offlineSession(dev);
    _saveSession(s);
    try { await _claimGuestWorks(dev.id, dev.username); } catch (_) {}
    return s;
  }

  function _buildSession(id, username, email, role, token) {
    return { id, username, email, role: role || 'user', token: token || null };
  }

  async function _fetchProfile(userId, token) {
    try {
      const res = await fetch(
        `${SB_URL}/rest/v1/authors?id=eq.${userId}&select=id,username,email,role&limit=1`,
        { headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${token || SB_KEY}` } }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return rows[0] || null;
    } catch (_) { return null; }
  }


  // Versión que detecta conflicto de username único (constraint DB)
  async function _upsertProfileSafe(id, username, email, role, token) {
    try {
      const r = await fetch(`${SB_URL}/rest/v1/authors`, {
        method: 'POST',
        headers: {
          'apikey': SB_KEY,
          'Authorization': `Bearer ${token || SB_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify({ id, username, email, role })
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        // Código 23505 = unique_violation en PostgreSQL
        if (r.status === 409 || (d.code === '23505') ||
            (d.message || '').toLowerCase().includes('unique') ||
            (d.message || '').toLowerCase().includes('username')) {
          return 'duplicate_username';
        }
      }
    } catch (_) {}
    return 'ok';
  }

  async function login(email, password) {
    const key = email.toLowerCase().trim();
    // v42.26 — distinguir «contraseña incorrecta» de «el servidor no responde». Antes CUALQUIER fallo (sin red, cuota
    // agotada 402, 5xx…) se decía «Usuario o contraseña incorrectos»: con Supabase restringido por cuota la persona
    // creía haber olvidado su contraseña. Tope de 20 s: un servidor que no contesta no deja el botón en «…» para siempre.
    let res = null, data = {};
    const _ctl = new AbortController();
    const _tm  = setTimeout(() => _ctl.abort(), 20000);
    try {
      res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: key, password }),
        signal: _ctl.signal,
      });
      data = await res.json().catch(() => ({}));
    } catch (_) {
      return { ok: false, err: 'errNoNetwork' };      // red caída o tiempo agotado
    } finally { clearTimeout(_tm); }
    if (!res.ok && (res.status === 402 || res.status === 408 || res.status === 429 || res.status >= 500)) {
      return { ok: false, err: 'errServerDown' };     // el servidor no puede atender ahora: no es la contraseña
    }
    // v42.84 — con la confirmación de correo activada, una cuenta recién creada no deja entrar hasta tocar el enlace del correo.
    // Supabase solo lo dice cuando la contraseña es correcta; antes salía «Usuario o contraseña incorrectos», que no es verdad.
    if (!res.ok && (String(data.error_code || data.code || '').toLowerCase() === 'email_not_confirmed'
                    || /email not confirmed/i.test(data.msg || data.error_description || data.message || ''))) {
      return { ok: false, err: 'errEmailNotConfirmed' };
    }
    try {
      if (res.ok && data.access_token) {
        const profile  = await _fetchProfile(data.user.id, data.access_token);
        const role     = profile?.role || data.user.user_metadata?.role || 'user';
        const username = profile?.username || data.user.user_metadata?.username || key.split('@')[0];
        const session  = _buildSession(data.user.id, username, key, role, data.access_token);
        _saveSession(session);
        if (data.refresh_token) localStorage.setItem('cs_refresh', data.refresh_token);
        // Migrar obras locales del ID antiguo al nuevo UUID de Supabase
        _migrateLocalWorks(data.user.id);
        // Reclamar obras creadas en modo invitado para esta cuenta (ver
        // _claimGuestWorks) — awaited: incluye migrar su archivo OPFS
        // pesado, y login() no debe darse por completado hasta que la obra
        // reclamada sea de verdad accesible con la nueva sesión.
        await _claimGuestWorks(data.user.id, username);
        return { ok: true, user: session };
      }
    } catch (_) {}
    const errMsg = (data.error_description || data.msg || '').toLowerCase();
    if (errMsg.includes('invalid') || res.status === 400) {
      return { ok: false, err: 'errUserNotFound' };
    }

    return { ok: false, err: 'errUserNotFound' };
  }

  // v42.84 — adónde vuelve el enlace del correo de confirmación: a esta misma app, con la marca ?confirm=1 (ver _detectPasswordRecovery).
  function _confirmRedirect() {
    return window.location.origin + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') + '/index.html?confirm=1';
  }

  async function register(username, email, password) {
    const key = email.toLowerCase().trim();
    const uname = username.trim();
    // Verificar username único ANTES de crear la cuenta: llama a la función RPC
    // username_exists() (ver auditoría RLS) en vez de consultar la tabla authors
    // directamente. La tabla dejará de ser de lectura pública para proteger el
    // email de los usuarios — esta comprobación necesita su propia vía dedicada
    // que solo devuelve true/false, sin exponer ninguna otra columna de la fila.
    try {
      const uCheck = await fetch(
        `${SB_URL}/rest/v1/rpc/username_exists`,
        {
          method: 'POST',
          headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ uname }),
        }
      );
      const exists = await uCheck.json();
      if (exists === true) return { ok: false, err: 'errUsernameExists' };
    } catch (_) { /* sin red: dejar que el signup falle después */ }
    try {
      const res = await fetch(`${SB_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(_confirmRedirect())}`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: key, password, data: { username: uname, role: 'author' } }),
      });
      const data = await res.json().catch(() => ({}));
      // Supabase signup OK: res.ok y sin campo 'error' en la respuesta
      const userId = data.user?.id || data.id;
      const token  = data.session?.access_token || data.access_token;
      if (res.ok && !data.error && !data.error_description) {
        // v42.84 — con la confirmación de correo activada, registrar un correo que YA tiene cuenta no da error (Supabase no
        // quiere revelar qué correos existen): devuelve un usuario falso, con identities vacío, y no manda ningún correo.
        const u = data.user || data;
        if (Array.isArray(u.identities) && u.identities.length === 0) return { ok: false, err: 'errUserExists' };
        // Sin sesión (confirmación pendiente) el perfil ya lo ha creado el disparador de la base al crearse el usuario.
        if (userId && token) {
          const upRes = await _upsertProfileSafe(userId, uname, key, 'author', token);
          if (upRes === 'duplicate_username') return { ok: false, err: 'errUsernameExists' };
        }
        // Sin sesión = hay que confirmar el correo antes de poder entrar (la pantalla de registro lo avisa).
        return token ? { ok: true } : { ok: true, confirm: true, email: key };
      }
      if (res.status === 429) return { ok: false, err: 'errMailLimit' };   // v42.84: ahora cada alta manda un correo, y Supabase limita cuántos por hora
      const errMsg = (data.error_description || data.msg || data.message || '').toLowerCase();
      console.warn('Supabase signup error:', data);
      if (errMsg.includes('already') || errMsg.includes('exists')) return { ok: false, err: 'errUserExists' };
      if (errMsg.includes('password') || errMsg.includes('weak')) return { ok: false, err: 'errPassLen' };
      return { ok: false, err: 'errRegisterFail', detail: data.error_description || data.msg || data.message || JSON.stringify(data) };
    } catch (e) {
      console.warn('register fetch error:', e);
      return { ok: false, err: 'errNoNetwork' };
    }
  }

  async function logout() {
    const session = getSession();
    if (session?.token) {
      fetch(`${SB_URL}/auth/v1/logout`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${session.token}` }
      }).catch(() => {});
    }
    _clearSession();
    localStorage.removeItem('cs_refresh');
    // v42.26: cerrar sesión es una decisión de la persona → no se recupera sola la identidad local (ver _adoptDeviceIdentity)
    try { localStorage.setItem(KEY_LOGGEDOUT, '1'); } catch (_) {}
  }

  // ── v42.87 — ELIMINAR LA CUENTA DE VERDAD ────────────────────────────────────────────────────────────────────────────────────────
  // Hasta v42.86 «Eliminar mi cuenta» solo quitaba las obras de ESTE dispositivo y cerraba la sesión: la cuenta, sus obras en la nube y
  // sus archivos seguían ahí. Ahora, en este orden (cada paso se puede repetir sin daño si el siguiente falla):
  //   1. contraseña: se vuelve a pedir y se comprueba con el servidor (nadie borra una cuenta ajena desde un móvil que alguien dejó abierto);
  //   2. archivos: el Worker borra de R2 los de la cuenta, menos los que también usa otra (SupabaseClient.deleteAccountFiles). Va ANTES que
  //      lo demás porque el Worker identifica a la cuenta preguntando a Supabase, y cuando el usuario ya no existe no puede hacerlo;
  //   3. datos: la función SQL delete_my_account() borra de una vez todo lo de la base y el usuario de acceso, o nada;
  //   4. este dispositivo: sus obras con todo lo que cuelga de ellas y, al final, la sesión (la sesión va la última: el borrado de los
  //      archivos pesados la lee para saber en qué carpeta borrar).
  // Si algo falla, la cuenta sigue existiendo y se puede repetir; la sesión de la app NO se toca hasta que la cuenta ya no existe.
  // `onStep(clave)` avisa de cada paso ('check' | 'files' | 'data' | 'local') para enseñarlo en la ventana.
  // Devuelve {ok:true} o {ok:false, err:<clave de texto>}. Las cuentas de administración no se pueden eliminar (también lo rechaza el servidor).

  // ¿Es esta la contraseña de la cuenta? Se pide una sesión nueva con el correo y la contraseña SIN guardarla (a diferencia de login(): nada
  // de migrar ni reclamar obras). Devuelve {ok:true, token, id} o {ok:false, err}.
  async function _verifyPassword(email, password) {
    let res = null, data = {};
    const ctl = new AbortController();
    const tm  = setTimeout(() => ctl.abort(), 20000);
    try {
      res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(email || '').toLowerCase().trim(), password }),
        signal: ctl.signal,
      });
      data = await res.json().catch(() => ({}));
    } catch (_) {
      return { ok: false, err: 'errNoNetwork' };
    } finally { clearTimeout(tm); }
    if (res.ok && data.access_token) return { ok: true, token: data.access_token, id: data.user && data.user.id };
    if (res.status === 402 || res.status === 408 || res.status === 429 || res.status >= 500) return { ok: false, err: 'deleteAccountServerDown' };
    return { ok: false, err: 'deleteAccountBadPassword' };
  }

  // Cierra SOLO la sesión que abrió la comprobación de la contraseña (si luego no se elimina la cuenta no debe quedar abierta).
  function _closeExtraSession(token) {
    if (!token) return;
    try { fetch(`${SB_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${token}` } }).catch(() => {}); } catch (_) {}
  }

  async function deleteAccount(password, onStep) {
    const step = k => { try { if (typeof onStep === 'function') onStep(k); } catch (_) {} };
    const user = currentUser();
    if (!user || user.offline || !user.token) return { ok: false, err: 'deleteAccountNeedLogin' };   // sin sesión de nube no hay cuenta que borrar
    if (user.role === 'admin') return { ok: false, err: 'deleteAccountAdmin' };
    if (!password) return { ok: false, err: 'deleteAccountBadPassword' };

    // 1. contraseña
    step('check');
    let email = user.email;
    if (!email) {            // sesiones antiguas sin correo guardado: se lo pedimos al servidor de cuentas
      try {
        const r = await fetch(`${SB_URL}/auth/v1/user`, { headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${user.token}` } });
        if (r.ok) email = (await r.json()).email;
      } catch (_) {}
    }
    if (!email) return { ok: false, err: 'deleteAccountFail' };
    const v = await _verifyPassword(email, password);
    if (!v.ok) return v;
    if (v.id && user.id && v.id !== user.id) { _closeExtraSession(v.token); return { ok: false, err: 'deleteAccountFail' }; }   // no es la cuenta de esta sesión: no se toca nada

    // 2. archivos de R2
    step('files');
    let r = await SupabaseClient.deleteAccountFiles(v.token);
    if (!r.ok) { _closeExtraSession(v.token); return r; }

    // 3. base de datos y usuario de acceso
    step('data');
    r = await SupabaseClient.deleteAccountData(v.token);
    if (!r.ok) { _closeExtraSession(v.token); return r; }

    // 4. este dispositivo. La cuenta YA no existe: pase lo que pase aquí, se termina cerrando la sesión.
    step('local');
    try { if (typeof WorkStore !== 'undefined' && WorkStore.removeAllOfUser) await WorkStore.removeAllOfUser(user.id); } catch (_) {}
    _clearSession();
    localStorage.removeItem('cs_refresh');
    try { localStorage.setItem(KEY_LOGGEDOUT, '1'); } catch (_) {}
    return { ok: true };
  }

  async function changePassword(newPassword) {
    const session = getSession();
    if (!session || !session.token) return { ok: false, err: 'errNoAuth' };
    try {
      const res = await fetch(`${SB_URL}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          'apikey': SB_KEY,
          'Authorization': `Bearer ${session.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password: newPassword })
      });
      if (res.ok) return { ok: true };
      const data = await res.json().catch(() => ({}));
      return { ok: false, err: data.error_description || data.msg || 'errUnknown' };
    } catch (_) {
      return { ok: false, err: 'errNetwork' };
    }
  }

  // Solicita el email de recuperación de contraseña. Supabase redirige al
  // enlace del correo de vuelta a esta misma URL, con el token en el #hash
  // (ver _detectPasswordRecovery más abajo). Siempre responde {ok:true} si
  // la petición se envía correctamente, exista o no esa cuenta — es el
  // comportamiento de Supabase, para no revelar qué emails están registrados.
  async function requestPasswordReset(email) {
    const key = email.toLowerCase().trim();
    const redirectTo = window.location.origin
      + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') + '/index.html';
    try {
      const res = await fetch(`${SB_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: key }),
      });
      if (res.ok) return { ok: true };
      return { ok: false, err: 'errNetwork' };
    } catch (_) {
      return { ok: false, err: 'errNetwork' };
    }
  }

  // v42.84 — vuelve a mandar el correo de confirmación de la cuenta (botón «Reenviar correo»). Supabase solo deja uno cada 60 s por
  // correo y limita los correos por hora de todo el proyecto: los dos casos llegan como 429. Si esa cuenta ya estaba confirmada
  // (o no existe) responde 200 sin mandar nada, igual que en el alta, para no revelar qué correos están registrados.
  async function resendConfirmation(email) {
    const key = String(email || '').toLowerCase().trim();
    try {
      const res = await fetch(`${SB_URL}/auth/v1/resend?redirect_to=${encodeURIComponent(_confirmRedirect())}`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'signup', email: key }),
      });
      if (res.ok) return { ok: true };
      if (res.status === 429) return { ok: false, err: 'errMailLimit' };
      return { ok: false, err: 'errResendFail' };
    } catch (_) {
      return { ok: false, err: 'errNoNetwork' };
    }
  }

  // Migra obras locales del ID antiguo al nuevo UUID de Supabase.
  // Cubre IDs generados localmente (u_TIMESTAMP, incluidos los legacy
  // u_admin/u_macario del extinto sistema FIXED_USERS — no hace falta un
  // mapa de correos hardcodeado aparte: al empezar por 'u_' ya caen dentro
  // del catch-all genérico de abajo). El mapa de correos que había aquí
  // antes se quitó a propósito (v36.84): exponía en texto plano, en un
  // archivo JS público, la dirección real de la cuenta admin — información
  // innecesaria para cualquiera que mirase el código fuente. La migración
  // ya se completó en todos los dispositivos de Alberto, así que no hacía
  // falta ni conservarlo ofuscado.
  function _migrateLocalWorks(newId) {
    try {
      const store = JSON.parse(localStorage.getItem('cs_comics') || '{}');
      // Obtener sesión previa para detectar el ID antiguo de este usuario
      const prevSession = JSON.parse(localStorage.getItem('cs_session_prev') || 'null');
      let changed = false;
      Object.values(store).forEach(comic => {
        const isLegacy = (prevSession && comic.userId === prevSession.id) ||
                         (comic.userId && comic.userId.startsWith('u_') && comic.userId !== newId);
        if (isLegacy) {
          comic.userId = newId;
          changed = true;
        }
      });
      if (changed) localStorage.setItem('cs_comics', JSON.stringify(store));
    } catch(_) {}
  }

  // Reclamar obras creadas en modo invitado al iniciar sesión (Alberto: "si
  // el usuario está como invitado... la obra no debe perderse, una vez
  // iniciada sesión la obra iniciada como invitado debe aparecer entre las
  // obras del autor en my-works, guardada localmente"). Las obras creadas
  // sin sesión llevan userId:'_anon_' y anonymous:true (ver _mcCreateBlankWork
  // en my-works.js) — "Mis obras" filtra estrictamente por
  // userId===user.id (ver my-works.js, varios sitios), así que sin esto se
  // quedaban huérfanas e invisibles tras iniciar sesión, aunque sus datos
  // siguieran intactos en local (WorkStore/OPFS) — parecían perdidas.
  // Reasociarlas a la cuenta recién autenticada, en local únicamente — no
  // se suben solas a la nube, el usuario decide cuándo, igual que con
  // cualquier otra obra local.
  async function _claimGuestWorks(newId, username) {
    let _toMigrate = [];
    try {
      const store = JSON.parse(localStorage.getItem('cs_comics') || '{}');
      const _anonLabel = (typeof I18n !== 'undefined') ? I18n.t('mc_anonymous') : null;
      let changed = false;
      Object.values(store).forEach(comic => {
        if (comic.userId === '_anon_' || comic.anonymous === true) {
          // Solo pisar 'author' si seguía en su valor por defecto de invitado —
          // si el usuario ya lo personalizó a mano, respetar lo que puso.
          if (!comic.author || comic.author === _anonLabel) comic.author = username;
          comic.userId    = newId;
          comic.username  = username;
          comic.anonymous = false;
          changed = true;
          _toMigrate.push(comic.id);
        }
      });
      if (changed) localStorage.setItem('cs_comics', JSON.stringify(store));
    } catch(_) {}
    // BUG CORREGIDO (v38.30) — lo de arriba solo reasigna los METADATOS
    // (userId/username/anonymous) en el índice ligero cs_comics. El archivo
    // pesado real (editorData con las capas/objetos) vive aparte, en OPFS,
    // en una subcarpeta por userId (ver storage.js _opfsRoot) — mientras la
    // obra se creó sin sesión, esa subcarpeta era '_anon_'. Sin este paso,
    // la obra aparecía en "Mis obras" (los metadatos ya apuntaban al nuevo
    // usuario) pero se abría vacía, porque _opfsRead buscaba en la carpeta
    // del usuario YA autenticado y el archivo seguía en '_anon_'.
    if (_toMigrate.length && typeof WorkStore !== 'undefined' && WorkStore.migrateAnonToUser) {
      await Promise.all(_toMigrate.map(id => WorkStore.migrateAnonToUser(id, newId).catch(() => {})));
    }
  }

  // Decodifica el payload de un JWT y devuelve el campo 'exp' (Unix timestamp)
  function _jwtExp(token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      return payload.exp || 0;
    } catch(_) { return 0; }
  }

  // Devuelve true si el token JWT ha caducado (o caduca en menos de 60s)
  function _tokenExpired(token) {
    if(!token) return true;
    const exp = _jwtExp(token);
    return exp > 0 && (exp - 60) < (Date.now() / 1000);
  }

  async function _tryRefresh() {
    const session = getSession();
    const refresh = localStorage.getItem('cs_refresh');

    // Si no hay sesión, nada que hacer
    if(!session) return;

    // v42.26: identidad local sin conexión (sin token ni refresh token): no hay nada que renovar
    if(session.offline) return;

    // Si el token no ha caducado, no hace falta refrescar
    if(session.token && !_tokenExpired(session.token)) return;

    // Token caducado — intentar refresh
    if(!refresh) {
      // Sin refresh token y token caducado → ya no hay sesión de nube
      _keepAccountOffline(session);   // v42.26/v42.97: las obras locales de la MISMA cuenta siguen siendo accesibles (sin nube)
      if(typeof Header !== 'undefined') Header.refresh();
      return;
    }
    try {
      // v42.26: tope de 15 s — un servidor que no contesta no debe dejar el arranque esperando (y esto NO cierra la sesión)
      const _ctl = new AbortController();
      const _tm  = setTimeout(() => _ctl.abort(), 15000);
      let res;
      try {
        res = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refresh }),
          signal: _ctl.signal,
        });
      } finally { clearTimeout(_tm); }
      if (!res.ok) {
        // v42.26: la sesión solo se cierra si el servidor RECHAZA el refresh token (ver _isAuthRejection). Con el proyecto
        // restringido por cuota (402), saturado (5xx) o limitando (429) se conserva: seguirá valiendo cuando vuelva.
        let body = null;
        try { body = await res.json(); } catch (_) {}
        if (_isAuthRejection(res.status, body)) {
          localStorage.removeItem('cs_refresh');
          _keepAccountOffline(session);   // v42.26/v42.97: sin sesión de nube, pero las obras locales de la misma cuenta siguen ahí
          if(typeof Header!=='undefined') Header.refresh();
        }
        return;
      }
      const data = await res.json();
      if (data.access_token) {
        const profile  = await _fetchProfile(data.user.id, data.access_token);
        const role     = profile?.role || data.user.user_metadata?.role || 'user';
        const username = profile?.username || data.user.user_metadata?.username || '';
        _saveSession(_buildSession(data.user.id, username, data.user.email, role, data.access_token));
        if (data.refresh_token) localStorage.setItem('cs_refresh', data.refresh_token);
        if (typeof Header !== 'undefined') Header.refresh();
      } else {
        // Respuesta sin access_token → refresh inválido
        localStorage.removeItem('cs_refresh');
        _keepAccountOffline(session);
        if(typeof Header !== 'undefined') Header.refresh();
      }
    } catch (_) {}
  }

  // v40.52 — UNA sola renovación de arranque, compartida. Antes se lanzaba dos veces (aquí y
  // más abajo, con el MISMO refresh token) y, sobre todo, nadie esperaba a que terminase: con el
  // token caducado (app reabierta pasada una hora) la portada y refreshRole() pedían datos con
  // el token viejo y PostgREST respondía 401 «JWT expired» aunque los datos fueran públicos.
  // Ahora quien lee espera a esta promesa (ver refreshRole, window._authTryRefresh y _get de
  // supabase-client.js). _authStartupDone permite no esperar nada una vez terminada.
  // v42.26 — sin sesión al arrancar (p. ej. la perdió una versión anterior cuando el servidor devolvió un error) pero con obras
  // de una cuenta en el dispositivo: se recupera la identidad local ANTES del primer pintado (cabecera, «Mis creaciones»…).
  try { const _s0 = getSession(); if (_s0) _rememberAccount(_s0); } catch (_) {}   // v42.97: instalaciones anteriores aún no la tienen anotada
  if (!getSession()) _adoptDeviceIdentity();

  const _startupRefresh = _tryRefresh();
  window._authStartupRefresh = _startupRefresh.catch(() => {});
  _startupRefresh.finally(() => { window._authStartupDone = true; });

  // ── Validación server-side de la sesión cacheada ───────────────────────────
  // Llama a /auth/v1/user para confirmar que el token sigue siendo válido en Supabase.
  // Si el servidor responde 401/403 el token fue revocado remotamente → limpiar sesión.
  // Se lanza en background sin bloquear la render inicial; si hay error de red se mantiene
  // la sesión (degradación elegante en modo offline).
  async function _validateServerSession() {
    const session = getSession();
    if (!session?.token) return;              // sin sesión (o identidad local sin conexión) → nada que validar
    if (_tokenExpired(session.token)) return; // caducado localmente → _tryRefresh ya lo maneja
    try {
      const res = await fetch(`${SB_URL}/auth/v1/user`, {
        headers: { 'apikey': SB_KEY, 'Authorization': `Bearer ${session.token}` }
      });
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('cs_refresh');
        _keepAccountOffline(session);   // v42.26/v42.97: sin sesión de nube, pero las obras locales de la misma cuenta siguen ahí
        if (typeof Header !== 'undefined') Header.refresh();
        return;
      }
      // 200 OK → sesión válida.
      //
      // NUEVO — Petición explícita de Alberto (bug: un usuario recién hecho
      // admin no podía entrar al panel hasta cerrar y volver a iniciar
      // sesión): _tryRefresh() de arriba SOLO vuelve a consultar el perfil
      // (rol incluido) cuando el token JWT ha caducado — con un token
      // todavía válido (puede durar bastante), un cambio de rol hecho por
      // otro admin no se reflejaba en la sesión YA ABIERTA de esa persona
      // hasta que su token expirase por su cuenta o volviera a iniciar
      // sesión a mano. Aquí, con la sesión ya confirmada válida en el
      // servidor, se aprovecha para refrescar también el perfil (rol y
      // nombre) por si ha cambiado desde el login — así el cambio se nota
      // en la siguiente carga de la app (recargar/reabrir), sin esperar a
      // que el token expire.
      if (res.ok) {
        const profile = await _fetchProfile(session.id, session.token);
        if (profile && (profile.role !== session.role || profile.username !== session.username)) {
          _saveSession(_buildSession(session.id, profile.username || session.username, session.email, profile.role, session.token));
          if (typeof Header !== 'undefined') Header.refresh();
        }
      }
    } catch (_) {
      // Error de red (offline) → mantener sesión cacheada
    }
  }

  // Ejecutar validación tras el intento de refresh para no solapar peticiones
  _startupRefresh.then(() => _validateServerSession());

  // Si veníamos de un enlace de recuperación de contraseña, completar el login
  // temporal y abrir el modal de "elegir contraseña nueva" en cuanto cargue la página.
  if (_recoveryToken) _completeRecoveryLogin(_recoveryToken);
  if (_recoveryError) _openPasswordModalWhenReady(() => {
    if (typeof showToast === 'function') showToast(I18n.t('resetLinkExpired'), 4500);
  });
  // v42.84 — si venimos del enlace del correo de CONFIRMACIÓN de la cuenta, abrir la ventana «Entrar» sola (con el correo ya escrito
  // y el aviso que toque). No se inicia sesión: la cuenta ya está confirmada y falta que la persona ponga su contraseña.
  if (_confirmState === 'ok')  _openLoginWhenReady('confirmOk', _confirmEmail);
  if (_confirmState === 'bad') _openLoginWhenReady('confirmLinkBad', '');

  function currentUser() {
    const s = getSession();
    if(!s) return null;
    // v42.26: identidad local sin conexión (token null a propósito): es el dueño de las obras de este dispositivo
    if(s.offline) return s;
    // Si el token está caducado y no hay refresh, sesión inválida
    if(_tokenExpired(s.token) && !localStorage.getItem('cs_refresh')) {
      return _keepAccountOffline(s);   // v42.26/v42.97: identidad local de la misma cuenta; null si salió a propósito o no hay obras suyas aquí
    }
    return s;
  }
  // v42.26: «con sesión de NUBE». La identidad local sin conexión (currentUser().offline) NO cuenta: sirve para ver y editar
  // las obras del dispositivo, no para hablar con el servidor (guardar en la nube, cambiar la contraseña…).
  function isLogged()    { const u = currentUser(); return !!u && !u.offline; }
  function isAdmin()     { const u = getSession(); return !!(u && u.role === 'admin'); }

  // Vuelve a comprobar el ROLE real en el servidor y actualiza la sesión en
  // caché si ha cambiado — NUEVO (pedido explícito de Alberto): getSession()
  // guarda el role tal cual estaba AL INICIAR SESIÓN; si el admin asciende a
  // alguien a administrador mientras esa persona sigue con la sesión ya
  // iniciada, su caché local seguía diciendo 'user' hasta que volvía a
  // iniciar sesión desde cero — no podía ni ver el enlace "Panel de
  // administrador" en el menú, ni entrar al panel aunque escribiera #admin a
  // mano. Se llama una vez al arrancar la app (Router.start(), vía
  // router.js) y, como red de seguridad adicional para quien navegue
  // directamente a #admin sin haber recargado, justo antes de decidir si se
  // deja entrar al panel (ver AdminView_init en admin.js). Devuelve true si
  // el role ha cambiado de verdad (para que quien llame sepa si merece la
  // pena refrescar algo más, p.ej. el enlace del menú).
  async function refreshRole() {
    // v40.52: esperar a la renovación de arranque y leer la sesión DESPUÉS. Con el token
    // caducado esta lectura salía con el token viejo → 401 y el rol no se refrescaba.
    try { await _startupRefresh; } catch(_) {}
    const s = getSession();
    if (!s || !s.token) return false;
    const profile = await _fetchProfile(s.id, s.token);
    if (profile && profile.role && profile.role !== s.role) {
      s.role = profile.role;
      _saveSession(s);
      return true;
    }
    return false;
  }

  function canManage(comic) {
    const u = currentUser();
    if (!u) return false;
    if (u.role === 'admin') return true;
    // Compatibilidad: obras antiguas tienen userId='u_macario', nuevas tienen UUID
    return comic.userId === u.id || comic.username === u.username;
  }

  return { login, register, logout, deleteAccount, changePassword, requestPasswordReset, resendConfirmation, setLoginNotice, takeLoginNotice,
           currentUser, isLogged, isAdmin, canManage, refreshRole,
           deviceIdentity, useDeviceIdentity };
})();

// Exponer _tryRefresh globalmente para que supabase-client pueda refrescar el token antes de escribir
window._authTryRefresh = (function() {
  // Reimplementación mínima: lee cs_session y cs_refresh, refresca si el token está caducado
  const SB_URL = 'https://qqgsbyylaugsagbxsetc.supabase.co';
  const SB_KEY = 'sb_publishable_1bB9Y8TtvFjhP49kwLpZmA_nTVsE2Hd';
  function _jwtExp(t) { try { return JSON.parse(atob(t.split('.')[1])).exp || 0; } catch(e) { return 0; } }
  function _expired(t) { if(!t) return true; const e=_jwtExp(t); return e>0 && (e-60)<(Date.now()/1000); }
  let _inflight = null; // v40.52: renovación compartida entre llamadas simultáneas
  async function _refreshNow() {
    try {
      const s = JSON.parse(localStorage.getItem('cs_session')||'null');
      if (!s || !_expired(s.token)) return; // no expirado, nada que hacer
      const refresh = localStorage.getItem('cs_refresh');
      if (!refresh) return;
      const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.access_token) {
        s.token = data.access_token;
        localStorage.setItem('cs_session', JSON.stringify(s));
        if (data.refresh_token) localStorage.setItem('cs_refresh', data.refresh_token);
      }
    } catch(e) {}
  }
  return async function() {
    // v40.52 — Durante el arranque, esperar a la renovación que YA está en curso (Auth._tryRefresh)
    // en vez de lanzar otra con el mismo refresh token; tope de 8 s por si algo se colgara.
    if (window._authStartupRefresh && !window._authStartupDone) {
      let t;
      try { await Promise.race([window._authStartupRefresh, new Promise(r => { t = setTimeout(r, 8000); })]); } catch(_) {}
      clearTimeout(t);
    }
    // ...y varias lecturas/escrituras simultáneas con el token caducado comparten UNA sola renovación
    if (!_inflight) _inflight = _refreshNow().finally(() => { _inflight = null; });
    return _inflight;
  };
})();
