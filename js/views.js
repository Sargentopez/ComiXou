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
   views.js — Registro de todas las vistas de la SPA
   Cada vista define: bodyClass, css[], html(), init(), destroy()
   ============================================================ */

// ══════════════════════════════════════════════
// VISTA: HOME
// ══════════════════════════════════════════════
Router.register('home', {
  bodyClass: 'home-page',
  css: ['css/home.css'],
  html: () => `
<nav class="page-nav" id="pageNav">
      <div class="dropdown page-nav-item">
        <button class="page-nav-btn" id="filtrosBtn" data-i18n="filterBtn">Filtros ▾</button>
        <div class="dropdown-menu page-nav-dropdown" id="filtrosMenu"></div>
      </div>
      <span class="page-nav-sep"></span>
      <button class="page-nav-btn" id="novedadesBtn" data-i18n="novedades">Publicados</button>
      <span class="page-nav-sep"></span>
      <button class="page-nav-btn" id="createBtn" data-i18n="create">Mis obras</button>
    </nav>
    <div class="home-empty hidden" id="emptyState">
        <span id="emptyStateIcon">📚</span>
        <p id="emptyStateTitle" data-i18n="noComics">Aún no hay obras publicadas.</p>
        <p id="emptyStateSub" data-i18n="beFirst">¡Sé el primero en crear una!</p>
      </div>
    <main class="home-list" id="worksGrid">
    </main>
    <footer class="app-version">v43.28</footer>
  `,
  init: () => { HomeView_init(); },
  destroy: () => { if (window._homeStoreCleanup) { window._homeStoreCleanup(); window._homeStoreCleanup = null; } }
});

// ══════════════════════════════════════════════
// VISTA: LOGIN
// ══════════════════════════════════════════════
Router.register('login', {
  bodyClass: 'auth-page',
  css: ['css/auth.css'],
  html: () => `
    <main class="auth-main">
      <div class="auth-card">
        <div class="auth-card-header">
          <h1 class="auth-title" data-i18n="pageLogin">Iniciar sesión</h1>
        </div>
        <div id="loginNotice" class="auth-notice" role="status" aria-live="polite" hidden>
          <p class="auth-notice-text" id="loginNoticeText"></p>
          <button type="button" class="btn btn-outline auth-notice-btn" id="loginNoticeResend" data-i18n="resendConfirm" hidden>Reenviar correo</button>
        </div>
        <form id="loginForm" class="auth-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="loginEmail" data-i18n="email">Email</label>
            <input type="email" id="loginEmail" class="form-input" autocomplete="email" inputmode="email" enterkeyhint="next" required>
            <span class="form-error" id="emailError"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="loginPass" data-i18n="password">Contraseña</label>
            <div class="pass-wrap">
              <input type="password" id="loginPass" class="form-input" autocomplete="current-password" inputmode="text" enterkeyhint="done" required>
              <button type="button" class="pass-toggle" id="passToggle">👁</button>
            </div>
            <span class="form-error" id="passError"></span>
          </div>
          <div class="form-group forgot-row">
            <a href="#" class="forgot-link" id="forgotPassLink" data-i18n="forgotPass">¿Olvidaste tu contraseña?</a>
          </div>
          <button type="submit" class="btn btn-primary btn-full" data-i18n="submitLogin">Entrar</button>
        </form>
        <p class="auth-switch">
          <span data-i18n="noAccount">¿No tienes cuenta?</span>
          <a href="#register" onclick="Router.go('register');return false;" data-i18n="register">Regístrate</a>
        </p>
      </div>
    </main>
  `,
  init: () => AuthView_init(),
  destroy: () => {}
});

// ══════════════════════════════════════════════
// VISTA: REGISTER
// ══════════════════════════════════════════════
Router.register('register', {
  bodyClass: 'auth-page',
  css: ['css/auth.css'],
  html: () => `
    <main class="auth-main">
      <div class="auth-card">
        <div class="auth-card-header">
          <h1 class="auth-title" data-i18n="pageRegister">Crear cuenta</h1>
        </div>
        <form id="registerForm" class="auth-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="regUsername" data-i18n="username">Nombre de usuario</label>
            <input type="text" id="regUsername" class="form-input" autocomplete="username" inputmode="text" enterkeyhint="next" required>
            <span class="form-error" id="usernameError"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="regEmail" data-i18n="email">Email</label>
            <input type="email" id="regEmail" class="form-input" autocomplete="email" inputmode="email" enterkeyhint="next" required>
            <span class="form-error" id="emailError"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="regPass" data-i18n="password">Contraseña</label>
            <div class="pass-wrap">
              <input type="password" id="regPass" class="form-input" autocomplete="new-password" inputmode="text" enterkeyhint="next" required>
              <button type="button" class="pass-toggle" id="passToggle">👁</button>
            </div>
            <span class="form-error" id="passError"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="regPassConf" data-i18n="passwordConf">Confirmar contraseña</label>
            <input type="password" id="regPassConf" class="form-input" autocomplete="new-password" inputmode="text" enterkeyhint="done" required>
            <span class="form-error" id="passConfError"></span>
          </div>
          <button type="submit" class="btn btn-primary btn-full" data-i18n="submitRegister">Crear cuenta</button>
        </form>
        <div id="regConfirm" class="auth-confirm" role="status" aria-live="polite" hidden>
          <div class="auth-confirm-icon" aria-hidden="true">✉</div>
          <h2 class="auth-confirm-title" data-i18n="regConfirmTitle">Revisa tu correo</h2>
          <p class="auth-confirm-text" id="regConfirmText"></p>
          <p class="auth-confirm-hint" data-i18n="regConfirmHint">¿No lo ves? Mira también en spam o correo no deseado.</p>
          <span class="form-error" id="regConfirmMsg"></span>
          <button type="button" class="btn btn-outline btn-full" id="regConfirmResend" data-i18n="resendConfirm">Reenviar correo</button>
          <button type="button" class="btn btn-primary btn-full" id="regConfirmGo" data-i18n="regConfirmGo">Ir a Entrar</button>
        </div>
        <p class="auth-switch">
          <span data-i18n="hasAccount">¿Ya tienes cuenta?</span>
          <a href="#login" onclick="Router.go('login');return false;" data-i18n="login">Entrar</a>
        </p>
      </div>
    </main>
  `,
  init: () => AuthView_init(),
  destroy: () => {}
});

// ══════════════════════════════════════════════
// VISTA: CONDICIONES DE USO
// El texto real vive en legal/terms-es.md y legal/terms-en.md — archivos de
// texto plano (editables con cualquier editor) que Alberto puede actualizar
// sin tocar el código. Esta vista los carga con fetch() en tiempo de
// ejecución y los convierte a HTML con un parser mínimo (ver _termsMdToHtml).
// sw.js trata los .md como network-first (igual que HTML/JS/CSS), y el
// fetch de aquí usa cache:'no-store' — así una edición del archivo se ve de
// inmediato, sin depender del número de versión de la app.
// ══════════════════════════════════════════════
Router.register('terms', {
  bodyClass: 'auth-page',
  css: ['css/auth.css'],
  html: () => `
    <main class="auth-main">
      <div class="auth-card" style="max-width:640px">
        <div class="auth-card-header">
          <h1 class="auth-title" data-i18n="intro_termsTitle">Condiciones de uso</h1>
        </div>
        <div style="padding:24px 40px;text-align:left">
          <div id="termsContent"><p style="text-align:center;color:var(--gray-600)">…</p></div>
          <a href="#" class="btn btn-outline btn-full" data-i18n="intro_back" id="termsBackBtn">Volver</a>
        </div>
      </div>
    </main>
  `,
  init: () => _termsViewInit(),
  destroy: () => {}
});

// Parser mínimo a propósito para el formato exacto de legal/terms-*.md:
// "# " título, "## " apartado, líneas "- " consecutivas como lista, una
// línea sola envuelta en *asteriscos* como nota en cursiva, y el resto en
// párrafos separados por línea en blanco. Cualquier [placeholder entre
// corchetes] se resalta en rojo, para que Alberto vea de un vistazo qué
// datos le faltan por rellenar en el propio archivo.
function _termsMdToHtml(md) {
  const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const withPh = s => esc(s).replace(/\[([^\]]+)\]/g, '<span style="color:#B00020;font-style:italic">[$1]</span>');
  const blocks = md.replace(/\r\n/g,'\n').split(/\n\s*\n/);
  let html = '';
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines[0].startsWith('# ')) {
      html += `<h1 style="font-family:var(--font-comic);margin:0 0 8px;font-size:1.6rem">${withPh(lines[0].slice(2))}</h1>`;
    } else if (lines[0].startsWith('## ')) {
      html += `<h2 style="margin:24px 0 8px;font-size:1.1rem">${withPh(lines[0].slice(3))}</h2>`;
    } else if (lines[0].startsWith('- ')) {
      html += '<ul style="margin:0 0 16px;padding-left:22px">' +
        lines.map(l => `<li style="margin-bottom:6px;line-height:1.5">${withPh(l.replace(/^-\s+/, ''))}</li>`).join('') +
        '</ul>';
    } else if (lines.length === 1 && lines[0].startsWith('*') && lines[0].endsWith('*')) {
      html += `<p style="font-style:italic;color:var(--gray-600);margin:0 0 16px">${withPh(lines[0].slice(1, -1))}</p>`;
    } else {
      html += `<p style="line-height:1.6;margin:0 0 16px">${withPh(lines.join(' '))}</p>`;
    }
  }
  return html;
}

async function _termsViewInit() {
  // Franja blanca tras el título — misma función ya usada por login/registro
  // (ver _winFitTitlePill en auth-pages.js), reutilizada aquí sin cambios.
  if (typeof _winFitTitlePill === 'function') _winFitTitlePill();

  // Botón "Volver". Se llega a esta vista de dos maneras:
  //  · desde el menú ⋮ de dentro de la app (Router.go('terms'), header.js): ya hay historial (Router.go usa pushState) y
  //    volver a la app es lo normal;
  //  · desde el enlace del diálogo «Antes de crear tu primera obra» (cxAskTerms, js/utils.js), que la abre en PESTAÑA NUEVA
  //    (target=_blank): esa pestaña solo tiene esta entrada de historial y no hay a dónde volver en ella — la persona debe seguir
  //    en la pestaña original, donde el diálogo espera a que marque la casilla.
  // v42.90: hasta la v42.89 el segundo caso era el enlace de la ventana de bienvenida y, sin condiciones aceptadas, «Volver»
  // solo intentaba cerrar la pestaña. Ahora las condiciones no se piden al abrir la app, así que «sin aceptar» también puede
  // llegar desde el menú ⋮ (dentro de la app instalada, donde cerrar la ventana sería un error): solo se intenta cerrar cuando
  // la pestaña no tiene más historial (history.length <= 1), y si el navegador no la cierra se vuelve a la app tras un instante.
  const backBtn = document.getElementById('termsBackBtn');
  if (backBtn) {
    backBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if ((typeof cxTermsAccepted === 'function' && cxTermsAccepted()) || history.length > 1) { Router.go('home'); return; }
      try { window.close(); } catch (_) {}
      setTimeout(() => { if (!window.closed) Router.go('home'); }, 250);
    });
  }

  const el = document.getElementById('termsContent');
  if (!el) return;
  const lang = (typeof I18n !== 'undefined' && I18n.getLang && I18n.getLang() === 'en') ? 'en' : 'es';
  try {
    const res = await fetch(`legal/terms-${lang}.md`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const md = await res.text();
    el.innerHTML = _termsMdToHtml(md);
  } catch (e) {
    console.error('Error cargando condiciones de uso:', e);
    el.innerHTML = `<p style="color:var(--red)">${I18n.t('intro_termsLoadError')}</p>`;
  }
}

// ══════════════════════════════════════════════
// VISTA: EDITOR
// ══════════════════════════════════════════════
// ══════════════════════════════════════════════
// VISTA: MIS CREACIONES (my-works)
// ══════════════════════════════════════════════

Router.register('my-works', {
  bodyClass: 'home-page',
  css: ['css/home.css'],
  html: () => `
    <!-- Barra de nav igual que home pero con sólo 2 opciones -->
    <nav class="page-nav" id="myWorksNav">
      <div class="page-nav-item">
        <button class="page-nav-btn" id="mcBackBtn" data-i18n="mc_backToHome">← Publicados</button>
      </div>
      <div class="page-nav-sep"></div>
      <div class="page-nav-item">
        <button class="page-nav-btn" id="mcCloudLoadBtn" data-i18n="mc_cloudLoadBtnLabel" data-i18n-title="mc_cloudLoadBtnTitle" title="Cargar borradores guardados en la nube">☁️ Mis obras</button>
      </div>
      <div class="page-nav-sep"></div>
      <div class="page-nav-item">
        <button class="page-nav-btn" id="mcNewBtn" data-i18n="mc_createNewBtn">✚ Nueva obra</button>
      </div>
      <div class="page-nav-sep"></div>
      <div class="page-nav-item">
        <button class="page-nav-btn" id="mcOpenFileBtn" data-i18n="mc_openFileBtn" data-i18n-title="mc_openFileTitle" title="Abrir una obra recibida como archivo">📂 Abrir</button>
        <input type="file" id="mcOpenFileInput" accept=".html,text/html" hidden>
      </div>
    </nav>

    <div class="home-list" id="myWorksList">
      <div id="mcContent"></div>
    </div>

  `,
  init: () => MyWorksView_init(),
  destroy: () => { if(typeof MyWorksView_destroy==='function') MyWorksView_destroy(); }
});

Router.register('editor', {
  bodyClass: 'editor-page',
  hideHeader: true,
  css: ['css/editor.css', 'css/trix.css'],
  html: () => `
    <div id="editorShell">

      <!-- v42.92 (Alberto): ya NO hay banner de «tamaño máximo superado» encima de la barra de menús (era un
           bloque rojo opaco a 52 px del borde que tapaba todos los menús mientras la obra pasara de 60 MB, y con
           ellos todo lo que permite reducirla). Ahora el estado se marca con la clase «ed-size-over» en #editorShell
           (ver _edSizeCheck en editor.js): marca roja en 💾 y en «Proyecto» (css/editor.css), aviso emergente al
           cruzar el límite y una nota en la ventana de guardar. Nada de eso tapa menús ni intercepta toques. -->

      <!-- CANVAS (fondo, ocupa todo) -->
      <div id="editorCanvasWrap">
        <canvas id="editorCanvas"></canvas>
        <!-- Canvas GIF: superpuesto, al 100% de opacidad, solo visible en modo animación -->
        <canvas id="gcpCanvas" style="display:none;position:absolute;touch-action:none;z-index:10;opacity:1;pointer-events:none"></canvas>
        <!-- Barras de navegación PC (solo visibles en no-touch cuando el lienzo no cabe) -->
        <div id="ed-hscroll" style="display:none;position:absolute;bottom:0;left:0;right:12px;height:12px;background:rgba(0,0,0,0.08);cursor:pointer">
          <div id="ed-hscroll-thumb" style="position:absolute;top:2px;height:8px;background:rgba(0,0,0,0.35);border-radius:4px;cursor:grab"></div>
        </div>
        <div id="ed-vscroll" style="display:none;position:absolute;top:0;right:0;bottom:12px;width:12px;background:rgba(0,0,0,0.08);cursor:pointer">
          <div id="ed-vscroll-thumb" style="position:absolute;left:2px;width:8px;background:rgba(0,0,0,0.35);border-radius:4px;cursor:grab"></div>
        </div>

        <div id="edToast"></div>
        <div id="edCofHint" style="display:none;position:fixed;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.78);color:#fff;padding:8px 18px;border-radius:14px;font-size:0.78rem;font-weight:700;line-height:1.6;text-align:center;pointer-events:none;z-index:61;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.4)"></div>

        <!-- Menú contextual del botón secundario del ratón en PC (o segundo
             toque táctil sobre un objeto/grupo ya seleccionado) — Copiar/
             Editar/Bloquear/Panel de propiedades/Eliminar sobre un objeto,
             Pegar en vacío. Ver _edShowContextMenu y
             _edShowContextMenuTouch en editor.js. -->
        <div class="ed-dropdown" id="edContextMenu">
          <button class="ed-dropdown-item" id="ctx-copy" data-i18n="ed_copy">📋 Copiar</button>
          <button class="ed-dropdown-item" id="ctx-edit" data-i18n="ed_ctxEditBtn">✏️ Editar</button>
          <button class="ed-dropdown-item" id="ctx-lock" data-i18n="ed_ctxLockBtn">🔒 Bloquear objeto</button>
          <button class="ed-dropdown-item" id="ctx-props" data-i18n="ed_ctxPropsBtn">⚙️ Panel de propiedades</button>
          <button class="ed-dropdown-item" id="ctx-delete" style="color:#c00" data-i18n="ed_ctxDeleteBtn">✕ Eliminar</button>
          <button class="ed-dropdown-item" id="ctx-paste" data-i18n="ed_paste">Pegar</button>
        </div>

      </div>

      <!-- ── BARRA SUPERIOR ── -->
      <div id="edTopbar">
        <div id="edTitlePill" aria-hidden="true"></div>
        <button id="edBackBtn" data-i18n-title="ed_backToMyWorks" title="Volver a Mis obras">◀</button>
        <span id="edProjectTitle" data-i18n="noWork">Sin título</span>
        <span class="ed-top-spacer"></span>
        <div class="ed-top-pagnav">
          <div id="edPageNavPill" aria-hidden="true"></div>
          <button class="ed-top-pagebn" id="edPagePrev" data-i18n-title="td_prevPage" title="Página anterior">&#9664;</button>
          <span id="edPageNum">1</span>
          <button class="ed-top-pagebn" id="edPageNext" data-i18n-title="td_nextPage" title="Página siguiente">&#9654;</button>
        </div>
        <button class="ed-top-action" id="edFsBtn" data-i18n-title="header_fullscreenTitle" title="Pantalla completa" aria-pressed="false">⛶</button>
        <button class="ed-top-action" id="edPreviewBtn" data-i18n-title="ed_previewTitle" title="Vista previa">▶</button>
        <!-- v42.54 (petición de Alberto): el botón ya NO se comenta y descomenta según la investigación. Lleva la clase «cx-diag-only»
             y solo se ve en los dispositivos donde se activó Administración → Diagnóstico (js/diag.js, css/main.css); en los demás no se ve
             y el editor tampoco registra nada para él. Lo que sigue es la historia de cuándo estuvo oculto o visible.
             Botón de diagnóstico — VISIBLE de nuevo en v42.47 (petición de Alberto) para comprobar las capas pesadas
             en R2: la línea «capas pesadas en R2» (sección «Último guardado en la nube: tiempos») dice si el
             interruptor estaba activado y cuántas capas llevaron referencia; la línea «capas pesadas bajadas de R2»
             (sección «Calidad de dibujos», última descarga) cuántas se bajaron al abrir con «Editar». Al cerrar esa
             investigación se vuelve a comentar la línea del <button> (NO se borra).
             Antes: OCULTO de nuevo en v41.83 (petición de Alberto), tras revisar un diagnóstico
             sin anomalías. Había estado VISIBLE desde v41.77 para la investigación «los trazos a mano guardados en
             la nube vuelven grises y difusos al reeditar» (sección «CALIDAD DE DIBUJOS» del informe: píxeles,
             colocación, atenuado y pantalla de cada trazo + última descarga de la nube). Para volver a mostrarlo,
             descomentar la línea siguiente (está entre marcadores de comentario); el <button> NO se borra.
             Antes: OCULTO en v41.69 (petición de Alberto), cerradas las investigaciones
             para las que se reactivó en v41.47: tiempos del guardado en la nube (sección «Último guardado en la
             nube» del informe, v41.46), papel cebolla y nodos.
             Historial anterior: OCULTO de nuevo en v40.85 (petición de Alberto),
             cerrada la investigación para la que se reactivó en v40.80: el falso
             positivo de "cambios sin guardar" al salir tras usar "Convertir hojas
             en animación" y descartar sin guardar. Causa raíz encontrada y
             corregida en v40.83 (reparenting de los dropdowns del menú a
             document.body, ver _ED_TICK_EXCLUDE_SELECTOR en editor.js), con
             limpieza adicional en v40.84. Antes de esta ronda había estado oculto
             desde v40.44 (investigación de giro del dispositivo / botón de
             restaurar cabecera, v40.41→v40.43). Mismo criterio de siempre: se
             descomenta para cada investigación y se vuelve a comentar al
             cerrarse; el <button> NO se borra. Para reactivarlo, volver a sacarlo
             de estos marcadores de comentario. El informe (_edRunDiag en
             editor.js) y sus registros siguen en el código: secciones "GIRO DEL
             DISPOSITIVO MIENTRAS SE ESCRIBE" (v40.42), "SEGUIMIENTO DE CÁMARA AL
             ESCRIBIR", "DECISIÓN DE OCULTAR CABECERA", "SECUENCIA DE RESTAURAR" e
             "INTEGRIDAD DE PÁGINAS" — esta última incluye desde v40.82 el
             "REGISTRO DE CONTEO" (window._edTickLog), la herramienta que permitió
             encontrar la causa raíz de la investigación v40.80→v40.83.
             El listener de editor.js usa $('edDiagBtn')?. — sin el botón no hace
             nada ni da error mientras esté oculto. -->
        <button class="ed-top-action cx-diag-only" id="edDiagBtn" title="Diagnóstico guardado">🩺</button>
        <button class="ed-top-action" id="edSaveBtn" data-i18n-title="ed_saveTitle" title="Guardar">💾</button>
      </div>

      <!-- ── BARRA DE MENÚ ── -->
      <div id="edMenuBar">

        <!-- BOTÓN OCULTAR — fijo, no scrollable, siempre al 100% de opacidad -->
        <button id="edMinimizeBtn" class="ed-menu-pin ed-hide-btn"><span style="font-size:1.05rem">▼</span><b style="font-size:.68rem;letter-spacing:.02em" data-i18n="ed_hideMenu">OCULTAR</b></button>
        <div class="ed-menu-sep"></div>

        <!-- ZONA DESLIZABLE -->
        <div class="ed-menu-scroll-wrap">
        <div id="edMenuScroll">


          <!-- INSERTAR -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="insert" data-i18n="ed_menuInsert">Insertar ▾</button>
            <div class="ed-dropdown" id="dd-insert">
              <div class="ed-dropdown-submenu">
                <button class="ed-dropdown-item ed-has-submenu" id="dd-imagen-btn" data-i18n="ed_menuImage">Imágenes y animaciones ▸</button>
                <div class="ed-submenu" id="dd-imagen-sub">
                  <button class="ed-dropdown-item" id="dd-gallery" data-i18n="ed_gallery">Galería</button>
                  <button class="ed-dropdown-item" id="dd-camera" data-i18n="ed_camera">Cámara</button>
                </div>
                <button class="ed-dropdown-item" id="dd-paste" data-i18n="ed_paste">Pegar</button>
              </div>

            </div>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- DIBUJAR -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="draw" data-i18n="ed_menuDraw">Dibujar ▾</button>
            <div class="ed-dropdown" id="dd-draw">
              <button class="ed-dropdown-item" id="dd-pen" data-i18n="ed_drawTools">Herramientas de dibujo</button>
              <div class="ed-dropdown-submenu">
                <button class="ed-dropdown-item ed-has-submenu" id="dd-vectorial-btn" data-i18n="ed_vectorDraw">Dibujo vectorial ▸</button>
                <div class="ed-submenu" id="dd-vectorial-sub">
                  <button class="ed-dropdown-item" id="dd-shape-rect" data-i18n="ed_shapeRect">▭ Rectángulo</button>
                  <button class="ed-dropdown-item" id="dd-shape-ellipse" data-i18n="ed_shapeEllipse">◯ Elipse</button>
                  <button class="ed-dropdown-item" id="dd-shape-line"><svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 22'><g transform='translate(11.796 10.646)'><path d='M -5.009 8.486 L -9.796 0.801 L -1.447 -8.486 L 9.796 -2.082 L 5.566 8.806 L -5.009 8.486 Z' fill='none' stroke='currentColor' stroke-width='1' stroke-linecap='round' stroke-linejoin='round'/></g></svg> <span data-i18n="ed_shapePolygon">Polígonos</span></button>
                  <button class="ed-dropdown-item" id="dd-shape-segment"><svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 22 20'><g transform='translate(10.698 9.656)'><path d='M -8.698 7.656 L -2.588 -1.867 L 2.308 3.613 L 8.698 -7.656' fill='none' stroke='currentColor' stroke-width='1' stroke-linecap='round' stroke-linejoin='round'/></g><g transform='translate(8.123 7.544)'><path d='M 1.383 0.000 L 1.357 0.248 L 1.278 0.487 L 1.150 0.707 L 0.978 0.900 L 0.768 1.059 L 0.529 1.176 L 0.270 1.249 L 0.000 1.273 L -0.270 1.249 L -0.529 1.176 L -0.768 1.059 L -0.978 0.900 L -1.150 0.707 L -1.278 0.487 L -1.357 0.248 L -1.383 0.000 L -1.357 -0.248 L -1.278 -0.487 L -1.150 -0.707 L -0.978 -0.900 L -0.768 -1.059 L -0.529 -1.176 L -0.270 -1.249 L -0.000 -1.273 L 0.270 -1.249 L 0.529 -1.176 L 0.768 -1.059 L 0.978 -0.900 L 1.150 -0.707 L 1.278 -0.487 L 1.357 -0.248 L 1.383 0.000 Z' fill='currentColor' stroke='none'/></g><g transform='translate(13.073 13.298)'><path d='M 1.383 0.000 L 1.357 0.248 L 1.278 0.487 L 1.150 0.707 L 0.978 0.900 L 0.768 1.059 L 0.529 1.176 L 0.270 1.249 L 0.000 1.273 L -0.270 1.249 L -0.529 1.176 L -0.768 1.059 L -0.978 0.900 L -1.150 0.707 L -1.278 0.487 L -1.357 0.248 L -1.383 0.000 L -1.357 -0.248 L -1.278 -0.487 L -1.150 -0.707 L -0.978 -0.900 L -0.768 -1.059 L -0.529 -1.176 L -0.270 -1.249 L 0.000 -1.273 L 0.270 -1.249 L 0.529 -1.176 L 0.768 -1.059 L 0.978 -0.900 L 1.150 -0.707 L 1.278 -0.487 L 1.357 -0.248 L 1.383 0.000 Z' fill='currentColor' stroke='none'/></g></svg> <span data-i18n="ed_shapeSegments">Segmentos</span></button>
                  <button class="ed-dropdown-item" id="dd-shape-free"><svg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 22 20'><path d='M2.5 15 C5 3 9.5 3 11 10 S16.5 17 19.5 5' fill='none' stroke='currentColor' stroke-width='1.4' stroke-linecap='round'/><circle cx='2.5' cy='15' r='1.5' fill='currentColor'/><circle cx='11' cy='10' r='1.5' fill='currentColor'/><circle cx='19.5' cy='5' r='1.5' fill='currentColor'/></svg> <span data-i18n="ed_shapeFree">Libre</span></button>
                </div>
              </div>
            </div>
          </div>

          <div class="ed-menu-sep"></div>
          <!-- ESCRIBIR -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="escribir" data-i18n="ed_menuWrite">Escribir ▾</button>
            <div class="ed-dropdown" id="dd-escribir">
              <button class="ed-dropdown-item" id="dd-textdoc" data-i18n="td_docTitle">Editor de textos</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="dd-textbox" data-i18n="ed_textbox">Caja de texto</button>
              <button class="ed-dropdown-item" id="dd-bubble" data-i18n="ed_bubble">Bocadillo</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- ANIMAR -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" id="edAnimacionesBtn" data-menu="animar" data-i18n="ed_animateBtn">Animar ▾</button>
            <div class="ed-dropdown" id="dd-animar">
              <button class="ed-dropdown-item" id="dd-convertPages" data-i18n="ed_convertPagesToAnim">Convertir hojas en animación...</button>
              <button class="ed-dropdown-item" id="dd-animEditor" data-i18n="ed_animEditorBtn">Editor de Animaciones</button>
              <div class="ed-dropdown-sep"></div>
              <label class="ed-dropdown-item" id="dd-onionskin-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none">
                <input type="checkbox" id="dd-onionskin-check" style="width:16px;height:16px;accent-color:#1a8cff;cursor:pointer;flex-shrink:0">
                <span data-i18n="ed_onionSkin">Transparencia hojas contiguas</span>
              </label>
              <!-- v41.47: intensidad del fantasma (preferencia global, se recuerda). Solo activo si la hoja en vigor
                   tiene el papel cebolla activado. NO es un <button>/<label>: tocarlo no cierra el menú. -->
              <div class="ed-dropdown-item" id="dd-onionskin-alpha-row" style="cursor:default;user-select:none;opacity:.45">
                <span data-i18n="ed_onionOpacity" style="flex-shrink:0">Opacidad</span>
                <input type="range" id="dd-onionskin-alpha" min="10" max="60" step="5" value="40" disabled
                       style="flex:1;min-width:80px;accent-color:#1a8cff;cursor:pointer" data-i18n-aria="ed_onionOpacity" aria-label="Opacidad">
                <span id="dd-onionskin-alpha-val" style="min-width:36px;text-align:right;font-variant-numeric:tabular-nums">40%</span>
              </div>
              <div class="ed-dropdown-sep"></div>
              <!-- v41.60: «Ver control de animaciones» — muestra bajo el canvas una botonera ◀ reloj ▶ para ver la hoja en
                   cualquier instante de su reproducción (ver js/editor-animctl.js). Estado solo de sesión, no se guarda. -->
              <label class="ed-dropdown-item" id="dd-animctl-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none">
                <input type="checkbox" id="dd-animctl-check" style="width:16px;height:16px;accent-color:#1a8cff;cursor:pointer;flex-shrink:0">
                <span data-i18n="ed_animCtlShow">Ver control de animaciones</span>
              </label>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" id="edMultiSelBtn" data-menu="select" data-i18n="ed_menuSelection">Selección ▾</button>
            <div class="ed-dropdown" id="dd-select">
              <button class="ed-dropdown-item" id="_sel-all" data-i18n="ed_selectAll">Seleccionar todo</button>
              <button class="ed-dropdown-item" id="_sel-none" data-i18n="ed_selectNone">Deseleccionar todo</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="_sel-copy" data-i18n="ed_copy">📋 Copiar</button>
              <button class="ed-dropdown-item" id="_sel-dup" data-i18n="op_duplicateBtn">⧉ Duplicar</button>
              <div class="ed-dropdown-sep"></div>
              <div class="ed-dropdown-submenu" id="dd-export-sel-wrap">
                <button class="ed-dropdown-item ed-has-submenu" id="dd-exportselbtn" data-i18n="ed_downloadSelection">⬇ Descargar selección ▸</button>
                <div class="ed-submenu" id="dd-export-sel-sub">
                  <label class="ed-dropdown-item" id="dd-exportsel-insert-wrap" style="display:flex;align-items:center;gap:6px;cursor:pointer">
                    <input type="checkbox" id="dd-exportsel-insert-chk" style="margin:0">
                    <span data-i18n="ed_insertInCanvas">Insertar en el canvas</span>
                  </label>
                  <div class="ed-dropdown-sep"></div>
                  <button class="ed-dropdown-item" id="dd-exportselpng" data-i18n="ed_pngTransparent">PNG (transparencias)</button>
                  <button class="ed-dropdown-item" id="dd-exportseljpg" data-i18n="ed_jpgWhiteBg">JPG (fondo blanco)</button>
                  <button class="ed-dropdown-item" id="dd-exportselsvg">SVG</button>
                </div>
              </div>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="_sel-group" data-i18n="ed_group">⊞ Agrupar</button>
              <button class="ed-dropdown-item" id="_sel-ungroup" data-i18n="ed_ungroup">⊟ Desagrupar</button>
              <div class="ed-dropdown-submenu" id="dd-align-wrap">
                <button class="ed-dropdown-item ed-has-submenu" id="dd-alignbtn" data-i18n="ed_arrangeBtn">↕ Ordenar ▸</button>
                <div class="ed-submenu" id="dd-align-sub">
                  <button class="ed-dropdown-item" id="dd-align-left"    data-i18n="ed_alignLeft">⇤ Alinear izquierda</button>
                  <button class="ed-dropdown-item" id="dd-align-centerH" data-i18n="ed_alignCenterH">↔ Centrado horizontal</button>
                  <button class="ed-dropdown-item" id="dd-align-right"   data-i18n="ed_alignRight">⇥ Alinear derecha</button>
                  <div class="ed-dropdown-sep"></div>
                  <button class="ed-dropdown-item" id="dd-align-top"     data-i18n="ed_alignTop">⤒ Alinear arriba</button>
                  <button class="ed-dropdown-item" id="dd-align-centerV" data-i18n="ed_alignCenterV">↕ Centrado vertical</button>
                  <button class="ed-dropdown-item" id="dd-align-bottom"  data-i18n="ed_alignBottom">⤓ Alinear abajo</button>
                  <div class="ed-dropdown-sep"></div>
                  <button class="ed-dropdown-item" id="dd-align-center"  data-i18n="ed_alignCenter">＋ Centrar</button>
                </div>
              </div>
              <button class="ed-dropdown-item" id="_sel-mirror" data-i18n="ed_selMirror">⇋ Reflejar</button>
              <button class="ed-dropdown-item" id="_sel-merge" data-i18n="ed_merge">⊕ Unir</button>
              <button class="ed-dropdown-item" id="_sel-unmerge" data-i18n="ed_unmerge">⊖ Desunir</button>
              <button class="ed-dropdown-item" id="_sel-bib-save" data-i18n="ed_saveToLibrary">📥 Guardar en biblioteca</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="_sel-delete" style="color:#c00" data-i18n="ed_deleteSelection">✕ Eliminar selección</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>

          <!-- REGLAS -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="rules" data-i18n="ed_menuGuides">Guías ▾</button>
            <div class="ed-dropdown" id="dd-rules">
              <label class="ed-dropdown-item" id="dd-grid-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none">
                <input type="checkbox" id="dd-grid-check" style="width:16px;height:16px;accent-color:#1a8cff;cursor:pointer;flex-shrink:0">
                <span data-i18n="ed_grid">Cuadrícula</span>
              </label>
              <button class="ed-dropdown-item" id="dd-rule-add" data-i18n="ed_addGuide">＋ Añadir guía</button>
              <button class="ed-dropdown-item" id="dd-rule-toggle"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" style="vertical-align:middle;margin-right:5px"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" fill="none"/></svg><span id="dd-rule-toggle-txt" data-i18n="ed_hideGuides">Ocultar guías</span></button>
              <button class="ed-dropdown-item" id="dd-rule-lock-all" data-i18n="ed_lockGuides">🔒 Bloquear guías</button>
              <button class="ed-dropdown-item" id="dd-rule-clear" style="color:#c00" data-i18n="ed_clearGuides">✕ Borrar guías</button>
            </div>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- BIBLIOTECA -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="biblioteca" data-i18n="ed_menuLibrary">Biblioteca ▾</button>
            <div class="ed-dropdown" id="dd-biblioteca">
              <button class="ed-dropdown-item" id="dd-bib-save" data-i18n="ed_saveToLibrary">📥 Guardar en biblioteca</button>
              <button class="ed-dropdown-item" id="dd-bib-open" data-i18n="ed_openLibrary">📂 Abrir biblioteca</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="dd-bib-export" data-i18n="ed_exportLibrary">⬆ Exportar biblioteca</button>
              <button class="ed-dropdown-item" id="dd-bib-import" data-i18n="ed_importLibrary">⬇ Importar biblioteca</button>
            </div>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- CAPAS (placeholder — se desarrollará) -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="layers" data-i18n="ed_menuLayers">Capas ▾</button>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- HOJA -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="nav" data-i18n="ed_menuSheet">Hoja ▾</button>
            <div class="ed-dropdown" id="dd-nav">
              <div class="ed-dropdown-label" data-i18n="ed_goToPage">Ir a página</div>
              <div id="ddNavPages" style="padding:4px 8px 6px;display:flex;flex-wrap:wrap;gap:5px;max-width:220px"></div>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="dd-addpage" data-i18n="ed_newPage">Nueva página</button>
              <button class="ed-dropdown-item" id="dd-delpage" data-i18n="ed_deleteThisPage">Eliminar esta página</button>
              <div class="ed-dropdown-sep"></div>
              <div class="ed-dropdown-label" data-i18n="ed_orientation">Orientación</div>
              <button class="ed-dropdown-item" id="dd-orientv">Vertical</button>
              <button class="ed-dropdown-item" id="dd-orienth">Horizontal</button>
            </div>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- PROYECTO -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="project" data-i18n="ed_menuProject">Proyecto ▾</button>
            <div class="ed-dropdown" id="dd-project">
              <button class="ed-dropdown-item" id="dd-editproject" data-i18n="ed_editProjectData">Editar datos de la obra</button>
              <div class="ed-dropdown-submenu" id="dd-export-page-wrap">
                <button class="ed-dropdown-item ed-has-submenu" id="dd-exportpagebtn" data-i18n="ed_downloadCurrentPage">⬇ Descargar hoja actual ▸</button>
                <div class="ed-submenu" id="dd-export-page-sub">
                  <button class="ed-dropdown-item" id="dd-exportpng" data-i18n="ed_pngTransparent">PNG (transparencias)</button>
                  <button class="ed-dropdown-item" id="dd-exportjpg" data-i18n="ed_jpgWhiteBg">JPG (fondo blanco)</button>
                </div>
              </div>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="dd-recoverlocal" style="display:none" data-i18n="ed_recoverLocalVersion">↩ Recuperar versión del dispositivo</button>
              <div class="ed-dropdown-sep"></div>
              <div id="dd-project-size" style="padding:7px 14px 8px;font-family:var(--font-body);font-size:.75rem;color:var(--gray-500);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
                  <span style="font-weight:700;" data-i18n="ed_projectSize">Tamaño de la obra</span>
                  <span id="dd-project-size-pct" style="font-weight:900;color:var(--black);">—</span>
                </div>
                <div style="height:6px;background:var(--gray-200);border-radius:3px;overflow:hidden;">
                  <div id="dd-project-size-bar" style="height:100%;width:0%;background:var(--black);border-radius:3px;transition:width .3s ease;"></div>
                </div>
                <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:.68rem;">
                  <span id="dd-project-size-used">— MB</span>
                  <span id="dd-project-size-max">máx. 60 MB</span>
                </div>
              </div>
            </div>
          </div>

          <div class="ed-menu-sep"></div>

          <!-- AYUDA -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-menu="help" data-i18n="ed_menuHelp">Ayuda ▾</button>
            <div class="ed-dropdown" id="dd-help">
              <button class="ed-dropdown-item" id="dd-help-editor" data-i18n="ed_helpEditorTitle">Editor</button>
              <button class="ed-dropdown-item" id="dd-shortcuts" data-i18n="ed_shortcuts">Atajos de teclado</button>
              <button class="ed-dropdown-item" id="dd-anim-tutorial" data-i18n="ed_createAnimations">Crear Animación</button>
              <button class="ed-dropdown-item" id="dd-help-draw-tools" data-i18n="ed_drawTools">Herramientas de dibujo</button>
              <button class="ed-dropdown-item" id="dd-help-vector" data-i18n="ed_helpVectorTitle">Dibujo vectorial</button>
              <button class="ed-dropdown-item" id="dd-help-bubbles" data-i18n="ed_helpBubbleTitle">Bocadillos</button>
              <button class="ed-dropdown-item" id="dd-help-textbox" data-i18n="ed_helpTextboxTitle">Cajas de texto</button>
            </div>
          </div>

        </div><!-- /edMenuScroll -->

        <!-- Flechas de scroll — solo visibles (ver .visible en editor.css)
             cuando queda contenido oculto a ese lado; _edSetupScrollArrows
             en editor.js las conecta y las mantiene sincronizadas. El
             arrastre manual de la barra se conserva tal cual, esto es un
             atajo adicional, no un reemplazo. -->
        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-l" id="edMenuArrowL" data-i18n-title="ed_scrollLeftTitle" title="Desplazar a la izquierda">◀</button>
        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-r" id="edMenuArrowR" data-i18n-title="ed_scrollRightTitle" title="Desplazar a la derecha">▶</button>
        </div><!-- /ed-menu-scroll-wrap -->

      </div>

      <!-- ── BARRA VERTICAL DESHACER / REHACER / LUPA — fija, fuera de
           edMenuBar (hermana suya dentro de editorShell) para que siga
           visible incluso al pulsar OCULTAR, que oculta edTopbar+edMenuBar
           por completo. Petición de Alberto: en táctil había que desplazar
           mucho edMenuScroll para llegar a estos tres botones, los de uso
           más frecuente. Mismos id que antes (edUndoBtn/edRedoBtn/
           edZoomResetBtn) — solo cambia su posición en el HTML/CSS, toda
           la lógica JS que los referencia sigue funcionando igual. ── -->
      <div id="edQuickTools">
        <button class="ed-undo-redo-btn" id="edUndoBtn" data-i18n-title="td_undo" title="Deshacer" disabled>${ICON_UNDO_SVG}</button>
        <button class="ed-undo-redo-btn" id="edRedoBtn" data-i18n-title="td_redo" title="Rehacer" disabled>${ICON_REDO_SVG}</button>
        <button class="ed-undo-redo-btn" id="edZoomResetBtn" data-i18n-title="ed_zoomResetTitle" title="Ver lienzo completo / workspace">🔍</button>
        <!-- NUEVO: botón "ir a hoja" — barra flotante, adicional a edPagePrev/
             edPageNext (topbar) y al desplegable ddNavPages, que no se tocan.
             Solo visible con más de 1 hoja (ver _edPageJumpUpdate). -->
        <button class="ed-undo-redo-btn ed-pagejump-toggle" id="edPageJumpToggle" style="display:none" data-i18n-title="reader_goToPageLabel" title="Ir a hoja">1/1</button>
      </div>

      <!-- Barra arrastrable "ir a hoja" (petición de Alberto: navegación
           rápida igual que en el lector externo). Independiente de
           edPagePrev/edPageNext y de ddNavPages — ver _edPageJump* en editor.js. -->
      <div id="edPageJumpScrim" class="ed-pagejump-scrim" style="display:none"></div>
      <div id="edPageJumpBar" class="ed-pagejump-bar" style="display:none">
        <div class="ed-pagejump-bar-label" id="edPageJumpLabel"></div>
        <input type="range" id="edPageJumpSlider" class="ed-pagejump-slider" min="1" max="1" value="1" step="1" data-i18n-aria="reader_selectPageLabel" aria-label="Seleccionar hoja">
      </div>

      <!-- v41.60 — Botonera «Ver control de animaciones» (checkbox del menú Animar): ◀ retroceder · reloj · ▶ avanzar.
           Mantener pulsado ▶/◀ mueve el tiempo a 10 fotogramas/s; el 0 es lo que se ve al iniciarse la reproducción de la
           hoja. Es DOM fuera del canvas: no entra en miniaturas, exportación ni guardado, y recoge sus propios toques
           (edStopCanvasLeak) para que no lleguen al canvas. Ver js/editor-animctl.js. -->
      <div id="edAnimCtlBar" class="ed-animctl-bar" role="group" data-i18n-aria="ed_animCtlTitle" aria-label="Control de animaciones">
        <button type="button" class="ed-animctl-btn" id="edAnimCtlBack" data-i18n-title="ed_animCtlBack" data-i18n-aria="ed_animCtlBack" title="Retroceder (mantén pulsado)" aria-label="Retroceder (mantén pulsado)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M17 5.5v13a1 1 0 0 1-1.55.83l-9.6-6.5a1 1 0 0 1 0-1.66l9.6-6.5A1 1 0 0 1 17 5.5z" fill="currentColor"/></svg></button>
        <div class="ed-animctl-clock" id="edAnimCtlClock" role="timer" data-i18n-aria="ed_animCtlClock" aria-label="Tiempo de la hoja">0:00.0</div>
        <button type="button" class="ed-animctl-btn" id="edAnimCtlFwd" data-i18n-title="ed_animCtlFwd" data-i18n-aria="ed_animCtlFwd" title="Avanzar (mantén pulsado)" aria-label="Avanzar (mantén pulsado)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5.5v13a1 1 0 0 0 1.55.83l9.6-6.5a1 1 0 0 0 0-1.66l-9.6-6.5A1 1 0 0 0 7 5.5z" fill="currentColor"/></svg></button>
      </div>

      <!-- ── PANEL DE OPCIONES CONTEXTUAL ── -->
      <div id="edOptionsPanel"></div>
      <div id="edPanelTab">▼</div>

      <!-- ── BOTÓN FLOTANTE (cuando está minimizado) ── -->
      <div id="edFloatBtn" data-i18n-title="ed_floatMenuTitle" title="Menú">☰</div>

      <!-- v43.09 — Botón «Ocultar marco y contenido del lienzo» (abajo a la derecha). Solo se ve durante una sesión de dibujo a mano o
           vectorial; pulsado, la vista deja de pintar el marco azul de la hoja y todo lo que la sesión atenúa (ver _edIsolated en
           editor.js). Solo vista: no toca capas, historial, miniaturas ni exportación. Es DOM fuera del canvas y recoge sus propios
           toques (edStopCanvasLeak) para que no lleguen al lienzo. -->
      <button type="button" id="edIsoBtn" class="ed-iso-btn" aria-pressed="false" data-i18n-title="ed_isoTitle" data-i18n-aria="ed_isoTitle" title="Ocultar marco y contenido del lienzo" aria-label="Ocultar marco y contenido del lienzo"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12C5 6.5 8.5 5 12 5s7 1.5 10 7c-3 5.5-6.5 7-10 7s-7-1.5-10-7z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg></button>

      <!-- ── BARRA HERRAMIENTAS DIBUJO (minimizado + draw activo) ── -->
      <div id="edDrawBar">
        <div class="edb-handle" data-i18n-title="ed_moveBar" title="Mover barra">⠿</div>
        <div class="edb-content">
          <button id="edb-pen"    class="edb-tool" data-i18n-title="ed_drawTool" title="Dibujar"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="26" viewBox="0 0 48 70"><g transform="translate(10.823 54.666)"><path d="M 5.726 5.124 L 7.133 0.079 L 6.731 -5.386 L 1.507 -6.542 L -5.124 -2.496 L -7.133 0.867 L -7.133 6.542 L 5.726 5.124 Z" fill="#aa6e6e" stroke="none" stroke-width="0"/></g><g transform="translate(9.532 55.352)"><path d="M -2.039 5.295 L -1.768 -0.655 L -4.747 7.279 L -6.102 3.312 L -5.435 -1.244 L -2.190 -4.450 L 3.217 -7.279 L 6.102 -6.336 L 2.496 -0.490 L 1.054 6.110 L -2.039 5.295 Z" fill="#f9cdcd" stroke="none" stroke-width="0"/></g><g transform="translate(9.881 62.884)"><path d="M -6.530 -4.099 L -5.274 -4.388 Q -4.018 -4.677 -2.779 -4.323 L -0.006 -3.532 Q 2.612 -2.785 5.124 -3.836 L 7.635 -4.887 L 6.077 -1.166 L -0.402 3.100 L -7.937 4.835 L -6.329 2.312 L -6.329 -0.841 L -6.530 -4.099 Z" fill="#321a1a" stroke="none" stroke-width="0"/></g><g transform="translate(29.239 24.586)"><path d="M -15.267 20.131 L -10.178 21.130 L -2.863 10.648 L 3.181 1.830 L 10.496 -8.652 L 14.631 -15.140 L 15.267 -19.133 L 14.313 -21.130 L 10.178 -19.965 L 3.817 -15.307 L -1.272 -7.154 L -6.997 3.327 L -11.132 12.312 L -15.267 20.131 Z" fill="#f2deba" stroke="none" stroke-width="0"/></g><g transform="translate(28.434 24.239)"><path d="M -14.421 19.989 L -10.816 20.744 L -0.000 -3.583 L 5.768 -11.503 L 14.060 -20.744 L 1.803 -11.315 L -3.245 -1.697 L -8.292 9.429 L -14.421 19.989 Z" fill="#ffffff" stroke="none" stroke-width="0"/></g><g transform="translate(31.689 24.598)"><path d="M -11.710 21.312 L -5.900 10.714 L 0.655 2.766 L 6.912 -6.274 L 13.795 -16.437 L 12.601 -21.312 L 10.450 -16.749 Q 8.299 -12.187 5.412 -8.051 L 5.148 -7.672 Q 1.996 -3.157 -1.295 1.258 L -2.145 2.399 Q -4.857 6.039 -7.539 9.701 L -7.895 10.188 Q -10.220 13.364 -12.008 16.870 L -13.795 20.377 L -11.710 21.312 Z" fill="#9f8484" stroke="none" stroke-width="0"/></g><g transform="translate(16.226 46.929)"><path d="M -1.812 -2.397 L 3.730 -1.059 L 1.428 2.700 L -3.844 1.666 L -1.812 -2.397 Z" fill="#ffe135" stroke="#000000" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(23.286 34.949)"><path d="M -20.214 30.952 L -19.812 29.954 Q -19.410 28.955 -19.534 27.886 L -19.611 27.221 Q -19.812 25.487 -19.677 23.746 L -19.587 22.604 Q -19.410 20.337 -18.004 18.550 L -18.004 18.550 Q -16.598 16.764 -14.643 15.601 L -10.526 13.152 L -7.010 6.168 Q -3.495 -0.815 -0.357 -7.976 L 0.819 -10.659 Q 3.495 -16.766 7.466 -22.121 L 8.164 -23.063 Q 11.437 -27.477 16.203 -30.213 L 17.987 -31.237 Q 20.969 -32.949 21.127 -29.515 L 21.127 -29.515 Q 21.286 -26.080 19.518 -23.131 L 18.109 -20.782 Q 14.932 -15.485 11.152 -10.600 L 7.727 -6.174 Q 2.859 0.116 -1.067 7.034 L -5.401 14.670 L -5.195 19.963 Q -5.083 22.820 -6.354 25.381 L -6.354 25.381 Q -7.625 27.943 -10.096 29.381 L -10.325 29.515 Q -13.026 31.086 -16.074 31.774 L -20.181 32.700 Q -21.286 32.949 -20.750 31.951 L -20.214 30.952 Z" fill="none" stroke="#000000" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></g></svg></button>
          <button id="edb-eraser" class="edb-tool" data-i18n-title="ed_eraseTool" title="Borrar"><img src="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHhtbG5zOnhsaW5rPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rIgogICAgIHdpZHRoPSIyMSIgaGVpZ2h0PSIyMCIgdmlld0JveD0iMCAwIDIxIDIwIj4KICA8aW1hZ2UgaHJlZj0iZGF0YTppbWFnZS9wbmc7YmFzZTY0LGlWQk9SdzBLR2dvQUFBQU5TVWhFVWdBQUFCVUFBQUFVQ0FZQUFBQmlTM1l6QUFBRUZVbEVRVlI0QWJTU2YweVVkUnpIUDkvbkYyZUFRQndKaG9hRnpybXhydkZqSWJVd0NZMVowOHdMYTVXTmlVNjNhblBKeWorNldFd2JZTG1BbEJoSktjZWdXb1dMTUptaXN3NEZzZFdKRUwrRy9EZzhQZTdoemp1T2U1N24yK2Q1NEc0bVRQL1I3ejd2NzgvUDkvVjlQOS92dzhBREtQY0xxbkxDQXY3VVFhQi8xN2ErSGxpckZRUktZYjQ5Q202V1VGck1sNkF0ekZiazlEZmJkTC9YRjBTOGtMb3gzT3ZOangwZmYxUC9WM04ycU1rMEJ6NDF1MmZPUW1BZU1nMlJrWjJkMnlJKy85NlNVMXgxcWlObDdZWFJyS3phZjFOVG12czM1RjA4VmwwZHR0dHFYU1VFTjl6V21jOHBhVy9QNSt0KzJ5ZHMzblNpNGcvTDJBOFpxdzJQSC8vdUU2R3o0eWd4bXd2NXJWdGZYQ2ZMUWtGYVd1L1BPZzR5NFk1eUo1UlFDdXoyN1QrK3VtTEZ4NTBaejZUa1hteXJwZ1VmdkVVTWhrUW1SaC9KR1o1Y3poY1Y3aEI2dWhvV3ZQM0crZ1NmVEtxUTJZcGFpTkxpZGlpVG1RbHNlQ2o3NVVDL3A3S2liRTljVmVWSHNIaXhucWlaRklCZ0FZWVF3SU1aUVFpTEtDa3RXbXF4RkI0QmdDZFFjU2d0Z3REdzhKQU41ODZScnVUVXBKeXVLM1U2NDVZc29LQVFoQUVnbGlVTTVUZ09XSTRIeW9TRFFxTVl4MFRQQXAxQTlnTkFMNjQ5aXEwV0twVG5lYWJNNTVNT0YzMjZ3LzlyWTBsb2RGUUVTeFdLbHJTY21Rb2RFcUpENkRKMEdnWDJHMVlReFI1MEx1T1JNQ3BKVXV4TUlvQUtyWStMMVNkZEd6eXRmLy9kM0NVY3h6K003b2pxTHBDazlVa0lBaDhEV2RhQi9mb2xFSjFYaWFKTWc5MCtPWUo1eWFpbEtDMVVxS0htNkh0SlFFUUVSZkU0UzdCUXdoQVU2eUhNd2dGQzlFRFlKZUNibG1IYzFncWkySTJmTDlIMjltRzZOcnZVaVh0T29BNmd0RkNoTGxHOEh1RndkTE1UNGhDbmdCNFlMZ0ZZUGhFNElaSGgrV1VQRWVZUmNMdWN4R1pySmE3SmJnQkZocnE2RHVtZHZLK244ZEhLa2JRSEZRd1Y2bTVwK2VlTUludXA0K2Jmek9CQU16aWRJMERJSWxSTWlDUXhNUTY4dnh2MlA0SHQ3c09OTWhRZlBLa2MrT3lYY1J6a3hNZkhmNHV0eXNGbUp0VEI1YktLbHFpZVhwdGRsdjNFTDdueG5pNFF1OTFDRkVVaEhxK05jVGc2WWNvM1JtWEpUL04zMWpqckd5em5FeEpDVmlQaS9QRHdzQmRiQlJVTUZib2JQK0hZcGxmSzlXWnptNkkrdVNTSklEcXQ0UEdNd0sxYi9mZzRMdHJkUFVvem55L3U2N295L0ZOTnpjYjFmWDNlYTBpWlJzMEpGWXFQRFFkNUh0S0tTNXJhc3RlVjJxOTJqZUhKVTVUUVVhcElOK254MmpZd3Z2YVZIMys5eXNPVkwrMDBHaHRVZDNOZ2dRa1Zxdlg5ZnJoVVcwdWZGU2M5aDNKZlB6THhkUG8rMTFQSlJ2dktWWG4waTBNbnorcjF3c3ZwNlN2TEVUaXZPdzB5V3dXaDZ0aG9CSG52WG1tLzJieDVrY3ZsZm01d2NHUkxkSFRJOHFhbWpLeGR1ejQ4MWRqWTRWSHo3cVgvUWRWa2t3a1VkQ09qODh1U0JHZUhoc1QrTld2T1NDYVRDYTlFemJpMy9nTUFBUC8vREM3b1R3QUFBQVpKUkVGVUF3QlRnYWc0d2ZFMDZnQUFBQUJKUlU1RXJrSmdnZz09IiB4PSIwIiB5PSIwIiB3aWR0aD0iMjEiIGhlaWdodD0iMjAiLz4KPC9zdmc+" width="21" height="20" style="image-rendering:pixelated;vertical-align:middle"/></button>
          <div class="edb-sep"></div>
          <button id="edb-color"  class="edb-swatch" title="Color"></button>
          <button id="edb-opacity" class="edb-tool" data-i18n-title="ed_opacityTool" title="Opacidad" style="font-size:.65rem;font-weight:900">Op</button>
          <button id="edb-pen-size"    class="edb-tool edb-sizebtn-fix" data-i18n-title="ed_penThickness" title="Grosor lápiz"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/></svg></button>
          <button id="edb-eraser-size" class="edb-tool edb-sizebtn-fix" data-edb-alt data-i18n-title="ed_eraserThickness" title="Grosor goma"   style="display:none"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/></svg></button>
          <div class="edb-sep"></div>
          <button id="edb-offset" class="edb-tool" data-i18n-title="ed_offsetCursor" title="Cursor desplazado"><img src="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHhtbG5zOnhsaW5rPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5L3hsaW5rIgogICAgIHdpZHRoPSI5MCIgaGVpZ2h0PSIzNCIgdmlld0JveD0iMCAwIDkwIDM0Ij4KICA8aW1hZ2UgaHJlZj0iZGF0YTppbWFnZS9wbmc7YmFzZTY0LGlWQk9SdzBLR2dvQUFBQU5TVWhFVWdBQUFGb0FBQUFpQ0FZQUFBRGYyYzZ1QUFBUDBVbEVRVlI0QWV5YUNYaE8xN3JIMzcyL1JDWkR6U2ROcFpXMjVxS1VLcHFXVzl4YlhPWDB0Tm9ldDZhVGxCcVBLY1FVQkEyQ2tsSVVOVk96b0VKRmhncmF0SlRUUXgyVUkyaU1TU1F5ZmQrK3YvY3ozRVM1RWlYNm5PZmtlZi9mR3ZZYS8rdGQ2MzMzMmpIbDMzK0ZZc0FTc1lIUzRDWFFCdnducUFMY2dlMXVqVDFNb2wzbzFBT1VBbVZCT1ZDMlZLbFNwZm5UdkJLa3ZZQ1djU04wQlRyUWh6a211cmcvZ1VSWFVJWGFFZUJINHJ2dElwdkFWdUtIeWRzUFJoS3ZCblF1SlA5UEh1U2tsTmpIeXBZdDYxT3NXTEZxSGg0ZWJSOS8vUEdSMWF0WGovVHo4enZtNit1YlZMVnExWjhxVmFyMHpSTlBQTEc5WnMyYXl5dFhyaHp1NCtNVFhMRml4UjdVNjFpeVpNbFdycTZ1RFJpZW43dTdlMlhnUzc1UDhlTEZ5NU5YRXJpREJ6bG1tcnUzUUZ3eFNuVUFVYmtpZ1JkRi92QVBFcnRCTFBoUnhQaEZwR3FXeUVnUldRcmVvSTZPbCtoMSthMkRWbkxMbFNoUm9wck5abXNKZ1NHUSttWHQyclcvZitXVlY1WjM3ZHExLy9qeDQ1c3VYNzY4MUpvMWE0b3RXYktrelB6NTg1K2VQbjE2Z3pGanhyUU9EZzRPNk4yNzkrQk9uVHFGdG0zYk5vSTZLeHMxYXJTcmJ0MjYvNmhWcTlhaE9uWHE3SG4yMldlM1ZLbFNaVGFMTklqRmVxdDgrZkpOMlJIUGVYdDdWK2VaWDQwYU5mN0Fnbm95SFFNOExHbEl3ek96Ulo3OGxzaGZEVVA4YmFhOENsNERUVUVYOGpid0xGbWtIbG8raGVnZklWdDNMRkdSK3lGYXlhM2c1ZVZWQjNKYlAvbmtrME1oWkV2ejVzMDNCQVlHZHA4MGFWS3R6WnMzdTIvZHV0VnQ3Tml4Ym0rODhZWTBiTmhRWG5qaEJTY2FOR2dnelpvMWt3NGRPa2kzYnQxa3lKQWhydFR4WExCZ1FZbU5HemNXajQyTmRVOU1URFMyYmR2bXljSjRUNTA2dGZidzRjUGI5K3paTStqTk45Lzg1TFhYWHR2aTcrLy9kZVBHamJmVnIxOS9FWXM2Z1lWNEJ6UjQ1cGxuOUFoeVR1eEIvVUNXYW5NSW1sd3VrVVo3bUlZc0FSQks2cnFrRW13anJ5ZUVUekJFVG9oVWNvZ01KcnN1OWZVNExCVFJwYW40UEdpSE52V3ZWNi9lNHRkZmYzMWw5KzdkZTB5Y09QR3BxS2dvRndqeFJDdWxRb1VLRkx0L01VMVR5cFFwSXhBbmFMaTBiOS9lNk5Pbmo4dVVLVk84bGkxYjVyVjY5ZW9TczJmUHJqUnMyTEFtN0pyTzdkcTErNWlGWE13eDAwWkVsQmlDL01LRURlQUMzSUFIS0E1S0FUVnM1UWdyQUcvd0JQQUZsY0hUdFBJS2FINlZuekRJL0FITkpYcEh1VXp1SE1hK0VyS3ZpRlFqK1JkUUN0eVRhTlg0aWhSc2hoRUxSQnNubzZFTG1Gd2Z0bjBOTk02TjBLTkpreVkwVGFraUVoY1hGeWxYcnB3ODk5eHowcUpGQytuWHI1OG5xT0ppbXBQMnVycDJoYUIzYjBDMzc5c2FaMmlkUUdmUURRU0FIcUFYNkF2K0NnYUJJQkFNOUt3TklSd0hRcWd2U3ZUTy80ZGt5amtsazkrbGxOTXpISzMrTDVMbHdGMkp0cm03dS90aTFOcFhxRkJoQU50MUd1UUdCd1VGdmZqcHA1OTZjcjU2dG1yVnlvYnhFc01vVW81MXpIY0VTaUM1MmRtVnkrVG16b0lZTlVpS3p5bXNXSHdqbkV1b1hzTTB3akNnUkk0aUhBb0dnajdnQTZDTG9RdlRrZmhMUUpSQUpWdmo5OElST0RsT29Sd1IzZHFWaVA2S2FGZklyWVZ4Nnd6Qkl6QlFFM3YxNnRWNzFLaFIxVUpDUW9wenJucVJiOU90clpWL1R6aDY5S2k0V0ZaYW1zZ1d4clVHZkFFaXdWcXdITndrZXo3eGVXQU9tQTArQVRQQngwQVhJSnh3TXRDRm1FZzRBNGdYUHo0V1MwaFlFRWxGL3pDS1dyUzQvcGo2QTlUQU5lVjRHTXgySE5tbFM1ZXhHS25PUTRjT3JUeGd3QUQzcGsyYkZvTjhpajFZc1JqNGdmMzdKUzR1VHZidDJ5Y0hEaHlRdzRjUHkrWExsMFdmWldkbnk3VnIxK1RxMWF1U2twSWlGeTllbE9Ua1pEbDc5cXljUG4xYVRwNDhLVXB3VEV5TXpKdzVNKzFhV3RxbktaWVZ6QnhWUTM4cmdtNjJRM2hRMldwWFFKNjFyQTlsTVJiWVVEbXJyQ25SM2hpUlVMUVZXelo4eU9qUm8vKzdmLy8rM25nUUxsaDFtNmVuZWs1YTlNRWpKeWRIRXIvN1RyWnMyaVNyVjYyU0pZc1d5Ynk1YzYySW1UUHRJMGVNc0JpSGZlREFnVGtzZWhhTGZtM0VpQkZYMlYwcElTRWhsL0Jvem84Yk4rNWNXRmpZaVlpSWlLOGlJeU5ERHljbGhUY1RPUUF4UjhFeGNBS2NCUDhFU2VBc1NBWVh3Q1Z3QmFqeVhTWE1BSmtnRytRQ3FCSWhUQmVSQ0Zod2RFSXgvQjNPYkxMdUx2NlVxOHBqdEhjL3dUK0JtQmlXR3MvWHJkc2RvL1pxUUVCQWlUWnQycmc5OWRSVGd1dW16eDhxOUFqQ2tBcDlpditMTDByamV2V2tVWjA2OHJTUGo1RjE5V3JLd3Zueko4eWJONjh6cmwrWGhRc1hkbG04ZUhHM0pVdVdkRis1Y3VWZlZxMWFGWUQzRVloLy9tRjBkUFNRNDhlUHo4ckl5RkR0dVRjVGhaL1ZPcHZJaWpyVUd3bUpmd1FsaWQ4dUVDdk5lUFloaStFandpa21uMUhtQ2hEbWFwYXZXYU9HQys2YW14bzN6U3dxc01oU3RXcFZlYWxKRTJtRXIvMWkvZnJTdUdGRHc3OXhZK1B0OXUzZFB1amE5WEdPajJVY0g4dkJTbzZRVldEMWxTdFgxb0wxWUNQSHpOWUxGeTZvaTZ2dTdNTWErbmthSG9lVC9sa1RrWXh4RUJuaGNFZ0FZUXVJVlhJN0V2K0l2SThJL1VWU3VWZFlRSjNOSUJNNGlmYXFXTDY4cVlsSEJkTm1jNTdKTi90bnV4cGxIbnZNdlU3dDJpK1M1N1RhaEk5TUdJL3VraU1NWUN6bmJtOHVQR0xmdENSbk9DUlBnOWdaSUpTNCtwWFBpM3pQTWFQdTRWVEtuN2xSVjB5TWptZVowcVZOaC8yR2plUnBVUXR1bWRnNXIvUDI2MkRnYUN3N1Z2UitJKytqUnhLSE1BYzRTZWZMUVRjSWI4ZnhNSXkza2xrUXUyNjdJYWVHRzNKb3ZBZ2k2dG1vYmJoRnFoTHQ1ZUhwYVRwUWV4b29jbEdDMHk5ZGt0djd6OHJNZEVUdDJzWDlqZndzdjZNL3lMNEc5SDFrTzhPYUNZWWZGT2tkWXBpUjh3ekRaN1RJWXp6UEFib0w1T2FmbnRGZW5oNGVwaU5YUFpHYjJVVVRabVZreU9Velp5UWpKVVU0TzI1MW1wdWJhKzNldCs5OGZFSkNDSm40L2Z6K3pnUWkxVE5KSTd6VVZpUXB5WEJFY1JpZnRreFRYOW05YngrdWFyUW5iNEdtVmNRYXJVZlZ3czgra3hadDIwcmJqaDJsNTRBQk1qNDhYRWFNSDIvdk8zVG8yYUNSSTkvRGQvN3E5Z0gvYnROMitSNWY4S2dsMXN1TThWZDJSWTJndTd1Ym0wMG5Ub0VpRTlObWsvYmM3SDArZTdhTURRNlcxcTFhU2RuU3BXWDNuajNHK3NqSUpoZFRVbll5R0s0TCtDMjhvR2pPdDk0cWJObkJoczNZbFJmazZSbUt5KzA4LzQzQ04zL0hHcWNzdTZWamRxWDk1cFFvQTI2SjZXS3plZUl6RzQ1SFlBeExsQ29sRmJucHExT3JsclJ1MlZJQ3UzU1JoWFBtR0x4QVRibzF3c0pIUEtqU3hUQ01OWVpwN0VmRHhvZ2w5Y0h6TjFDUHZMZDVGZ241VVdLVExwVDNBYXAwQkw5SmpsRTcyVEtzaG9SbHdTMHhiUzR1N3E3Y2hqMEtvZzIwV296OEN1WHI0eVBwNmVtNi9aU3dXd010UUVTSktvY2VoMEZpaEJpaWJaeUExSTh0aC9WbjBQSUcrTTVuQlVINlBsRERzSXpKYU9CWTJxOEYxTXNodUcvNUcvM3k5bW5Vb3dXOVZpYTRMdlJodXJ1NHVzb2pJZm8ya25WSXVkZHRoUnJBYTVvdUJHb3l5Ym1HR084UkhvVFVYcUNaT0VRdjREZlF6dDRiaUNWdkJtN3RuOUM4dnM2eVlyMXJHSVlhM2hjbzg2dnZmZVFWVk02eGNGaDIwUmZIZk8yWWhtRzRjWHlJbzRpOURpWXEyWGdkZVJkWWZlZk5PM1k0T0RwMkZYUm1OOHFWUlpNSE14Y3V4bzBObHQxNm4vd1ZJTytIRUpKNVJPU0MyR1VwWlVNaE94NjBwTDVxZGcxSzZlNGdLTFNVWWw0ZTdCUjkvYzdueHBrMDdpUTZKeXRMN0VWSXRpNXNOamR6MW5VTmxvek1USW5iczhjeExqUTBNU2twYVZRaHB1aEcyWGZSNVA5Z2dydnh4d2VRL2pzb3FFUkI5bWlJamdVdnMyQjZGMTJtb0pWdksxZVcrbnFqcWtUcnJyejFXRmZPRFdQb0pEbWQ2OG1pSUR1ZGE4KzlDUWtTdld1WDRDdEx3amZmV0R0aVlwTDdEeG15TmVuczJmNk1UdS9OQ1Fva05URnFmNkprRHRxazl3czZTWktGa25qSURvZm9BNmFZUFNDckE3WGRRV0dsT292OU9PUFFOMGk5OWJ0Vlh6WGFYWWxXelZLaUZicWxIeVRoZEN3T3ZKb2N0RGFUcS9tTDU4N0oxOXhCNzlpNVUzYkd4a3JjN3QyTzhJaUluYitjUC84aEk5T3YrQVFGRWh1a3ZNN2txcUhSbTZueE5jaW5TYVFMS3RzdHV6WE5FaXNKc2tkUTZXMVFHTExMWS9CYU1JN1NuUDM2d1VGdkVtbml1cGlRNEdiYWJNNlVrMnhlaDFQUG41ZXJoRnlrU3pia09DREpXYUNBUDdUcHZMdlFvMEhiU0w5eVJkSXVYSkJVa01MRnZZMGpxb1cvdjd6L3pqdE92UGZXVzZhZnI2OEhIMlBQRmJDTG04V2U0T2hyeE9RWXV1TkxNdFVRRWR5M3JJRG95Y0JobU1ab1d0SFBXUlVKN3lVVldmQk9sbGl0bVBzUmNZajYwL2x1RTAxRHBOZzFqSkxkc29SQjh5WnNpUktVempHU0NpbHBrSzdFSzFHYXA2L0xtV3o5elBSMHlRc2xORU1KNVN2SXpUck9ldFRYdE5ibGp0bTVBUFFwRmNxWGx5ZDlmWjN3OGZZMm52SHplL1VsUHorWGU4M290dWROME9hcVRPNTc4ZytCKzlWbXF0NFFoM3dDWWFHa3NpQTcyTFNaWTRpM0FPcEpFT1FUZFVGclFuSlhRd3pkalZtTVpSRWxUb0I4WW1McGR5NVl0T2hZMkxScDZST21UblZzMmJFajY2Zmp4KzJwYlBGc0RHUVdoTjRpRUkxVXd2TVNxQ1RlaEdyc1ZjbzRkME5xcXVnUnBEZHpxRnUrVHUrVXdNWE05SERUL3dTNDA5TTc1cFZrcXpabGd0NXMxUmhLNkFVVXdXOFdoemprYzh0aGZVUkxGeUN1R3paZ1BHU09GSnY4bVR3bHZUNWhhL0tHOGl5TU1lZ1g5VFRxVENGL1BjaW56YVRGdE52dDRTdldyT205WU9uU0FOQnZ5YXBWMCtjdFhyeGgycXhaUDNMdmtCWTZaWXA5MDdadE9VZVBIWE9rUUw1Nko3a3NnSjYzZWFHRXFpZkJ3TFRkUW1IUHQ5L2FqLy84ODRMRU0yY0tvNUZWSWJnbTJwY0VNUWwwV05DUDFCUzlwMlJSNGd1SUd3Q0pIN05yWEFrL3dFY2VoWlpQZ054d3dsRHlBbmpteDBrUVIxbTlIdFdQd3ZydkhWVFBMMlpxYXVyUjgrZlBiK1Z0YkJsZkwrYkV4TVdGZjdGMjdmQlY2OVlGcmxpOSt0MjFrWkhkVnF4ZEcvckovUGtyeDRhRi9lM0RRWU15cDgyZW5aMlFtR2puUHNLeURDTi9pL2RJNVhBK1grSzI3dGlKRTQ3NHZYdnRpMWFzeUdDaDF4ODRkR2h1WW1KaVlZaE90dXpXRGlhb1g3Ri9wRnM3ZUpDaUN4ZmpjRGpDNktPWElVWTRpQlpEenRDSkNjSDYxam1lWjRFT3UyTWtlWkhncmpiQzVHRmUwWlg4SlRzNysrOThJb3JQeXNxS1BIZnUzTEpkc2JFek4yN2VIQno1NVpmdmI0bUthcmQreTVhK00rZk1tVHMwSk9UQS93UUdadllOQ2tyZkdCV1ZkZlRrU2JuQ1VaT09BYjNHRit3TU5QOEM1L2FSNDhjZEc5a1Y3SkNzQWNPSG53NmRQSG43akxselo2emR0S2tmMnR6aHU0TUhnMDZkT25VeTcwQUtFRDlObVRsZ0NiZ0lIcGFvZ1k2SDhPbGdESXM3RVBSazV3NFNoK2psVkN3ZDZ4MUhCdUZkNVhhaTcxUlF0ZXhpWm1ibUNhNHRFM056YzdmemlYOHg1SWZFeHNlL0U3ZDc5OHRSMGRFQnN5QnVXRWhJWk05Ky9mWUg5dXQzR0J3SjZOUG5oNzZEQis4SW1UQmgzdWZMbGdYRnhjZTNqVXRJYUwxMSsvWVB2bGkzYnZ6S05Xc1diTmk4T2VyWXNXTjZrVjVZamRUeXZ6QmdKVm5qUkIrcWFEKzZ1RC9SQzNmOW9tTldyU2Q1YnlrSTBiZTNZcEdoenZpNXRMUzB3ems1T2Q5eS9Dejc0ZENoUWJzVEV0ckd4TWMvSHgwVFUvMnI2T2hxMGJHeGRYYkZ4YlVnTDNEUHZuM2hSMCtjMko2Y25Qd0RDNll2Sk1rMzJ0SDJpUDVyeS84Q0FBRC8vL0Y4NUo4QUFBQUdTVVJCVkFNQWkwVVBya3lkaDE4QUFBQUFTVVZPUks1Q1lJST0iIHg9IjAiIHk9IjAiIHdpZHRoPSI5MCIgaGVpZ2h0PSIzNCIvPgo8L3N2Zz4=" width="40" height="15" style="image-rendering:pixelated;vertical-align:middle"/></button>
          <div class="edb-sep"></div>
          <button id="edb-undo"   class="edb-tool" data-i18n-title="td_undo" title="Deshacer">${ICON_UNDO_SVG}</button>
          <button id="edb-redo"   class="edb-tool" data-i18n-title="td_redo" title="Rehacer">${ICON_REDO_SVG}</button>
          <button id="edb-zoom"   class="edb-tool" title="Zoom">🔍</button>
          <div class="edb-sep"></div>
          <button id="edb-ok"     class="edb-ok" data-i18n-title="ed_finishTool" title="Finalizar">✓</button>
        </div>
      </div>
      <!-- ── v43.14 · BARRA FLOTANTE DEL ÓLEO (solo con la herramienta Óleo activa; ver «BARRA FLOTANTE DEL ÓLEO» en js/editor.js) ──
           Dos botones: «Húmedo / Seco» (cada toque cambia de modo) y «Carga · Arrastre» (abre una ventana con los dos deslizadores). Se mueve con el asa ⠿ con el panel
           abierto o plegado. Es DOM fuera del canvas y recoge sus propios toques (edStopCanvasLeak) para que no lleguen al lienzo. -->
      <div id="edOilBar" class="horiz" role="toolbar" data-i18n-aria="eob_title" aria-label="Barra del óleo">
        <div class="edb-handle" data-i18n-title="ed_moveBar" title="Mover barra">⠿</div>
        <div class="edb-content">
          <button type="button" id="eob-wet" class="eob-btn" data-mode="wet" title=""><span class="eob-ico" aria-hidden="true"></span><span class="eob-lbl" id="eob-wet-lbl"></span></button>
          <button type="button" id="eob-set" class="eob-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="eob-pop" data-i18n-title="eob_setTitle" title="Carga y arrastre del pincel"><span class="eob-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 7h17M3.5 12h17M3.5 17h17"/><circle cx="9" cy="7" r="2.3" fill="#505050"/><circle cx="15.5" cy="12" r="2.3" fill="#505050"/><circle cx="8" cy="17" r="2.3" fill="#505050"/></svg></span><span class="eob-lbl" data-i18n="eob_set">Carga · Arrastre</span></button>
        </div>
      </div>
      <div id="eob-pop" role="dialog" data-i18n-aria="eob_setTitle" aria-label="Carga y arrastre del pincel">
        <div class="eob-row" id="eob-row-load">
          <label id="eob-load-lbl" for="eob-load" data-i18n="op_oilLoad" data-i18n-title="op_oilLoadTitle" title="">Carga</label>
          <input type="range" id="eob-load" min="0" max="100" step="1" value="10">
          <span class="eob-val" id="eob-load-val">10 %</span>
        </div>
        <div class="eob-row" id="eob-row-drag">
          <label id="eob-drag-lbl" for="eob-drag" data-i18n="op_oilDrag" data-i18n-title="op_oilDragTitle" title="">Arrastre</label>
          <input type="range" id="eob-drag" min="0" max="100" step="1" value="100">
          <span class="eob-val" id="eob-drag-val">100 %</span>
        </div>
        <div class="eob-note" id="eob-note" data-i18n="eob_loadOff" hidden>El pincel seco no lleva pintura: la carga no se usa</div>
      </div>
      <!-- Popover orientación cursor offset (position:fixed igual que edb-size-pop) -->
      <div id="edb-offset-pop" style="display:none;position:fixed;z-index:1200;
        background:rgba(20,20,20,0.93);border:1px solid rgba(255,255,255,.15);
        border-radius:12px;padding:8px 10px;box-shadow:0 4px 18px rgba(0,0,0,.6);
        flex-direction:row;align-items:flex-start;gap:6px;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="font-size:0.55rem;font-weight:700;color:rgba(255,255,255,0.6);letter-spacing:.03em" data-i18n="ed_leftHanded">Zurda</span>
          <button id="edb-offset-pop-l" style="border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:5px 7px;background:transparent;cursor:pointer;" data-i18n-title="ed_tiltLeft" title="Inclinado izquierda">
            <svg width="22" height="28" viewBox="0 0 22 28"><line x1="15" y1="4" x2="7" y2="24" stroke="rgba(255,255,255,0.9)" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="font-size:0.55rem;font-weight:700;color:rgba(255,255,255,0.6);letter-spacing:.03em" data-i18n="ed_rightHanded">Diestra</span>
          <button id="edb-offset-pop-r" style="border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:5px 7px;background:transparent;cursor:pointer;" data-i18n-title="ed_tiltRight" title="Inclinado derecha">
            <svg width="22" height="28" viewBox="0 0 22 28"><line x1="7" y1="4" x2="15" y2="24" stroke="rgba(255,255,255,0.9)" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
        </div>
      </div>
      <!-- Popover iluminar/oscurecer (position:fixed igual que edb-offset-pop) -->
      <div id="edb-dodge-pop" style="display:none;position:fixed;z-index:1200;
        background:rgba(20,20,20,0.93);border:1px solid rgba(255,255,255,.15);
        border-radius:12px;padding:8px 10px;box-shadow:0 4px 18px rgba(0,0,0,.6);
        flex-direction:row;align-items:flex-start;gap:6px;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="font-size:0.55rem;font-weight:700;color:rgba(255,255,255,0.6);letter-spacing:.03em" data-i18n="ed_dodgeLighten">Iluminar</span>
          <button id="edb-dodge-pop-light" style="border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:0;overflow:hidden;cursor:pointer;width:34px;height:34px;background:#fff;color:#111;font-size:18px;font-weight:900;line-height:1;display:flex;align-items:center;justify-content:center" data-i18n-title="ed_dodgeLighten" title="Iluminar">+</button>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="font-size:0.55rem;font-weight:700;color:rgba(255,255,255,0.6);letter-spacing:.03em" data-i18n="ed_dodgeDarken">Oscurecer</span>
          <button id="edb-dodge-pop-dark" style="border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:0;overflow:hidden;cursor:pointer;width:34px;height:34px;background:#111;color:#fff;font-size:18px;font-weight:900;line-height:1;display:flex;align-items:center;justify-content:center" data-i18n-title="ed_dodgeDarken" title="Oscurecer">−</button>
        </div>
      </div>
      <!-- Popover paleta (hijo de editorShell para z-index correcto) -->
      <div id="edb-palette-pop"></div>
      <!-- Popup sub-herramienta: selección lápiz/tinta y capas borrador -->
      <div id="edb-brush-pop"></div>
      <!-- Panel grosor anclado a la barra flotante de dibujo -->
      <div id="edb-size-pop" style="display:none;position:fixed;z-index:1200;background:rgba(20,20,20,0.93);border:1px solid rgba(255,255,255,.15);border-radius:12px;padding:12px 14px;box-shadow:0 4px 18px rgba(0,0,0,.6);flex-direction:column;align-items:center;gap:10px;min-width:170px">
        <!-- Preview: número a la izquierda + círculo a la derecha -->
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:48px">
          <input type="number" id="edb-size-num" min="1" max="80" value="8"
            style="width:46px;text-align:center;font-size:1rem;font-weight:700;
                   border:1px solid rgba(255,255,255,0.4);border-radius:8px;
                   background:rgba(0,0,0,.4);color:#fff;padding:4px 6px;
                   -moz-appearance:textfield;">
          <span style="color:#ccc;font-size:.75rem">px</span>
          <span id="edb-size-preview" style="display:inline-block;border-radius:50%;background:#fff;transition:width .12s,height .12s,background .12s"></span>
        </div>
        <!-- Slider -->
        <input type="range" id="edb-size-slider" min="1" max="48" value="8"
          style="width:100%;accent-color:#FFE135;cursor:pointer">
      </div>

      <!-- Panel slider adjunto a edShapeBar (grosor, opacidad, curva) -->
      <div id="esb-slider-panel" style="display:none;position:fixed;z-index:1199;background:rgba(20,20,20,.40);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:8px;box-shadow:0 2px 10px rgba(0,0,0,.25);align-items:center;justify-content:center;">
        <input type="range" id="esb-slider-input" min="0" max="100" value="0"
          style="accent-color:#FFE135;cursor:pointer;touch-action:none;">
      </div>

      <!-- Barra flotante Shape/Line -->
      <div id="edShapeBar">
        <div class="edb-handle" data-i18n-title="ed_moveBar" title="Mover barra">⠿</div>
        <div class="edb-content">
          <button id="esb-shapes"   class="edb-tool" data-i18n-title="ed_objectType" title="Tipo de objeto" style="min-width:28px;font-size:1rem;font-weight:900">▭</button>
          <div class="edb-sep"></div>
          <button id="esb-color"    class="edb-swatch" data-i18n-title="ed_borderColor" title="Color borde"></button>
          <button id="esb-fill-on"  class="edb-tool"   data-i18n-title="ed_fillTool" title="Relleno">▣</button>
          <button id="esb-fill"     class="edb-swatch" data-i18n-title="ed_fillColor" title="Color relleno"></button>
          <div class="edb-sep"></div>
          <button id="esb-eyedrop"  class="edb-tool"   data-i18n-title="ed_eyedropTool" title="Cuentagotas">💧</button>
          <div class="edb-sep"></div>
          <button id="esb-size"     class="edb-tool edb-sizebtn-fix" data-i18n-title="ed_thickness" title="Grosor"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/></svg></button>
          <button id="esb-opacity"  class="edb-tool"    data-i18n-title="ed_opacityTool" title="Opacidad" style="font-size:.65rem;font-weight:900">Op</button>
          <div class="edb-sep"></div>
          <button id="esb-curve"    class="edb-tool" data-i18n-title="ed_convertToCurve" title="Convertir vértice a curva" style="font-size:calc(.65rem * var(--edb-fit, 1));font-weight:900" data-i18n="ed_nodesLabel">NODOS</button>
          <button id="esb-offset"   class="edb-tool edb-hide" data-i18n-title="ed_offsetCursor" title="Cursor desplazado"><svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" style="pointer-events:none"><circle cx="7" cy="4" r="4" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="7" y1="8" x2="7" y2="16" stroke="currentColor" stroke-width="1.5"/><rect x="3" y="16" width="8" height="6" rx="1" fill="currentColor" opacity="0.7"/></svg></button>
          <div class="edb-sep"></div>
          <button id="esb-undo"     class="edb-tool" data-i18n-title="td_undo" title="Deshacer">${ICON_UNDO_SVG}</button>
          <button id="esb-redo"     class="edb-tool" data-i18n-title="td_redo" title="Rehacer">${ICON_REDO_SVG}</button>
          <div id="esb-fuse-sep" class="edb-sep" style="display:none"></div>
          <button id="esb-fuse" class="edb-tool" data-i18n-title="ed_fuseObjects" title="Fusionar objetos cerrados en uno solo con huecos" style="display:none;padding:0;border:none;background:white;border-radius:50%;overflow:hidden;line-height:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26" width="20" height="20"><circle cx="13" cy="13" r="13" fill="white"/><path d="M13,1 A12,12,0,0,0,13,25 Z" fill="black"/><circle cx="13" cy="7" r="6" fill="black"/><circle cx="13" cy="19" r="6" fill="white"/><circle cx="13" cy="13" r="12" fill="none" stroke="#444" stroke-width="1"/><circle cx="13" cy="7" r="3" fill="white"/><circle cx="13" cy="19" r="3" fill="black"/></svg></button>
          <div class="edb-sep"></div>
          <button id="esb-ok"       class="edb-ok"   data-i18n-title="ed_finishTool" title="Finalizar">✓</button>
        </div>
      </div>

      <!-- ── BARRA TRAYECTORIA DE ANIMACIÓN ── -->
      <div id="edMotionBar" style="display:none;position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:200;align-items:center;gap:8px;background:rgba(20,20,20,0.92);border:1px solid rgba(255,255,255,0.15);border-radius:14px;padding:8px 14px;box-shadow:0 4px 20px rgba(0,0,0,.55);color:#fff;font-size:.82rem;font-weight:700;white-space:nowrap;-webkit-tap-highlight-color:transparent;flex-wrap:wrap;max-width:calc(100vw - 24px);user-select:none">
        <span id="mpb-drag" data-i18n-title="ed_moveBar" title="Mover barra" style="cursor:grab;opacity:0.55;font-size:.95rem;padding:0 2px;touch-action:none;line-height:1">⠿⠿</span>
        <span style="font-size:1rem">🛤️</span>
        <span style="color:rgba(255,255,255,0.3)">│</span>
        <span style="font-size:.78rem;opacity:.8">⏱</span>
        <!-- Velocidad (px/s) — solo capas no animadas. mpb-speed-val es editable
             a mano (petición de Alberto): permite valores fuera del rango del
             slider (10-1000) — validado/acotado en JS (ver el listener 'change'). -->
        <span id="mpb-speed-wrap" style="display:inline-flex;align-items:center;gap:4px">
          <input type="range" id="mpb-speed" min="10" max="1000" step="10" value="100" style="width:80px;accent-color:#FFE135;cursor:pointer;vertical-align:middle">
          <input type="text" id="mpb-speed-val" value="100" inputmode="numeric" style="width:52px;font-size:.78rem;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);border-radius:5px;color:#fff;padding:3px 4px;text-align:center">
          <span style="font-size:.78rem;opacity:.8">px/s</span>
        </span>
        <!-- Ciclos — capas animadas (GIF/APNG): slider con burbuja flotante -->
        <span id="mpb-cycles-wrap" style="display:none;align-items:center;gap:6px;min-width:130px">
          <span style="font-size:.78rem;opacity:.8;white-space:nowrap" data-i18n="ed_cyclesLabel">ciclos</span>
          <div class="ed-slider-wrap inv" style="flex:1;min-width:80px">
            <input type="range" id="mpb-cycles" min="1"   max="20" step="1"   value="1"
              data-suffix="×"
              style="flex:1;accent-color:#FFE135;cursor:pointer;width:100%">
            <span class="ed-slider-bubble"></span>
          </div>
          <span id="mpb-cycles-dur" style="font-size:.75rem;color:#FFE135;min-width:36px;white-space:nowrap"></span>
        </span>
        <span style="color:rgba(255,255,255,0.3)">│</span>
        <button id="mpb-play" style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.25);border-radius:7px;padding:5px 13px;color:#fff;cursor:pointer;font-size:1rem;font-weight:900" data-i18n-title="ed_previewTitle" title="Vista previa">▶</button>
        <span style="color:rgba(255,255,255,0.3)">│</span>
        <button id="mpb-undo" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);border-radius:7px;padding:5px 11px;color:#fff;cursor:pointer;font-size:.9rem;font-weight:900" data-i18n-title="ed_eraseTrailRedraw" title="Borrar trayectoria y redibujar">🗑</button>
        <span style="color:rgba(255,255,255,0.3)">│</span>
        <button id="mpb-behaviour" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);border-radius:7px;padding:5px 8px;color:#fff;cursor:pointer;font-size:1.35rem;line-height:1" data-i18n-title="ed_pathBehaviorTitle" title="Comportamiento de la trayectoria">⚙️</button>
        <span style="color:rgba(255,255,255,0.3)">│</span>
        <button id="mpb-ok" style="background:#16a34a;border:none;border-radius:7px;padding:5px 13px;color:#fff;cursor:pointer;font-weight:900;font-size:.88rem">✓ OK</button>
        <button id="mpb-cancel" style="background:rgba(220,38,38,0.25);border:1px solid rgba(220,38,38,0.4);border-radius:7px;padding:5px 11px;color:#ff9999;cursor:pointer;font-size:.88rem;font-weight:900" data-i18n-title="cancel" title="Cancelar">✕</button>
      </div>

    </div>

    <!-- Modales de confirmación (gcpInterpModal/edBtnModal/edConfirmModal/
         edLayerPickModal), movidos aquí FUERA de editorShell (v39.89,
         bug Android: pointerdown llegaba pero click nunca se sintetizaba).
         editorShell recibe touch-action:none por JS para que el lienzo
         dibuje sin interferencia del navegador — la spec de touch-action
         computa el valor efectivo por INTERSECCIÓN con TODOS los
         ancestros (MDN: "the browser intersects the touch-action values
         of the touched element and its ancestors"), así que un
         touch-action distinto puesto en el propio modal NO basta para
         escapar del none del antecesor — hay que sacarlo del árbol de
         editorShell de verdad, como ya asumía (por error, estaban dentro)
         el comentario original de _shell.style.touchAction en editor.js.
         Posición fixed + editorShell sin transform/filter/perspective:
         cambiar de padre no mueve nada visualmente. -->
      <!-- Modal de interpolación de frames GCP -->
      <div id="gcpInterpModal" class="ed-confirm-overlay">
        <div class="ed-confirm-box" style="max-width:320px;">
          <p class="ed-confirm-msg" style="margin-bottom:12px;">Interpolación de frames</p>
          <p style="font-size:0.8rem;color:var(--gray-500);text-align:center;margin:0 0 16px;line-height:1.5;">
            Frames intermedios a insertar entre el fotograma <strong id="gcpInterpF1"></strong> y el <strong id="gcpInterpF2"></strong> de esta fila:
          </p>
          <div style="display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:20px;">
            <button id="gcpInterpMinus" class="ed-modal-btn cancel" style="flex:0 0 40px;padding:10px 0;font-size:1.2rem;">−</button>
            <span id="gcpInterpCount" style="font-size:2rem;font-weight:900;min-width:40px;text-align:center;">1</span>
            <button id="gcpInterpPlus"  class="ed-modal-btn ok"     style="flex:0 0 40px;padding:10px 0;font-size:1.2rem;">+</button>
          </div>
          <div class="ed-modal-actions">
            <button id="gcpInterpCancel" class="ed-modal-btn cancel">Cancelar</button>
            <button id="gcpInterpOk"     class="ed-modal-btn ok">Interpolar</button>
          </div>
        </div>
      </div>

      <!-- Modal de acción de botón (navegación a hoja o URL externa) -->
      <div id="edBtnModal" class="ed-confirm-overlay">
        <div class="ed-confirm-box" style="max-width:340px;width:92vw;gap:0">
          <p class="ed-confirm-msg" style="font-size:1rem;margin-bottom:14px">🔗 Acción al tocar</p>
          <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px">
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;font-size:.9rem">
              <input type="radio" name="bamType" id="bam-none" value="none" style="accent-color:var(--black);width:18px;height:18px">
              Sin acción
            </label>
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;font-size:.9rem">
              <input type="radio" name="bamType" id="bam-page" value="page" style="accent-color:var(--black);width:18px;height:18px">
              Navegar a hoja…
            </label>
            <div id="bam-page-list" style="display:none;max-height:160px;overflow-y:auto;border:1.5px solid var(--gray-300);border-radius:8px;padding:4px;background:var(--white)"></div>
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;font-size:.9rem">
              <input type="radio" name="bamType" id="bam-url" value="url" style="accent-color:var(--black);width:18px;height:18px">
              Abrir URL externa
            </label>
            <div id="bam-url-row" style="display:none">
              <input id="bam-url-input" type="url" placeholder="https://… · mailto:…" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false"
                style="width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid var(--gray-300);border-radius:8px;font-size:.9rem;font-family:var(--font-body)">
              <p id="bam-url-error" role="alert" style="display:none;margin:6px 2px 0;color:#C62828;font-size:.82rem;font-weight:700;line-height:1.3"></p>
            </div>
          </div>
          <div class="ed-modal-actions" style="gap:8px">
            <button id="bam-cancel" class="ed-modal-btn cancel">Cancelar</button>
            <button id="bam-ok" class="ed-modal-btn ok">✓ OK</button>
          </div>
        </div>
      </div>
      <!-- Modal de confirmación (evita confirm() nativo que sale de fullscreen) -->
      <div id="edConfirmModal" class="ed-confirm-overlay">
        <div class="ed-confirm-box">
          <p id="edConfirmMsg" class="ed-confirm-msg"></p>
          <div class="ed-modal-actions">
            <button id="edConfirmCancel" class="ed-modal-btn cancel" data-i18n="cancel">Cancelar</button>
            <button id="edConfirmOk" class="ed-modal-btn ok" data-i18n="delete">Eliminar</button>
          </div>
        </div>
      </div>
      <!-- Modal selección de capa (barra flotante) -->
      <div id="edLayerPickModal" class="ed-confirm-overlay">
        <div class="ed-confirm-box">
          <p id="edLayerPickMsg" class="ed-confirm-msg"></p>
          <div class="ed-modal-actions">
            <button id="edLayerPickDraw" class="ed-modal-btn cancel">Capa de dibujo</button>
            <button id="edLayerPickFill" class="ed-modal-btn ok">Capa de relleno</button>
          </div>
        </div>
      </div>

    <!-- VISOR: canvas fullscreen + controles flotantes -->
    <div id="editorViewer">
      <canvas id="viewerCanvas"></canvas>
      <!-- Contenedor scroll para modos horizontal/vertical -->
      <div id="viewerScroll"></div>
      <!-- Pastilla desktop: ◀ contador ▶ ✕ — oculta en táctil via CSS -->
      <div class="viewer-controls" id="viewerControls">
        <button class="viewer-btn" id="viewerPrev">◀</button>
        <span id="viewerCounter">1 / 1</span>
        <button class="viewer-btn" id="viewerNext">▶</button>
        <button class="viewer-btn viewer-close-inline" id="viewerClose">✕</button>
      </div>
      <!-- Botón ✕ solo táctil: centrado abajo, siempre visible en Android/iOS -->
      <button class="viewer-btn viewer-close-touch" id="viewerCloseMobile">✕</button>
      <!-- Aviso «toca la pantalla para girarla» del giro nativo (v42.10): el toast general (#edToast) queda por debajo del visor -->
      <div id="viewerRotHint" aria-live="polite"></div>
    </div>

    <!-- MODAL COMPORTAMIENTO DE LA TRAYECTORIA -->
    <div id="edMpBehaviourModal" class="ed-fulloverlay" style="z-index:2200">
      <div class="ed-fulloverlay-box" style="max-width:480px">
        <div class="ed-fulloverlay-header">
          <h2 class="ed-fulloverlay-title" data-i18n="gcp_behaviorTitle">⚙ Comportamiento</h2>
          <button class="ed-fulloverlay-close" id="mpbeh-close">✕</button>
        </div>
        <div style="padding:14px 16px 6px;overflow-y:auto;flex:1">

          <!-- Sección: Al final de la trayectoria -->
          <div class="mpbeh-section">
            <button class="mpbeh-header" id="mpbeh-end-toggle">
              <span class="mpbeh-header-label" data-i18n="gcp_endOfPath">Al final de la trayectoria…</span>
              <span class="mpbeh-arrow">▾</span>
            </button>
            <div class="mpbeh-options" id="mpbeh-end-options">
              <button class="mpbeh-opt" data-mpbeh-end="restart" id="mpbeh-end-restart" data-i18n="gcp_restart">🔄 Reiniciar</button>
              <button class="mpbeh-opt" data-mpbeh-end="stop"    id="mpbeh-end-stop" data-i18n="gcp_stop">⏹ Detener</button>
              <button class="mpbeh-opt" data-mpbeh-end="rewind"  id="mpbeh-end-rewind" data-i18n="gcp_rewind">⏮ Rebobinar</button>
            </div>
          </div>

          <!-- Sección: Aceleraciones -->
          <div class="mpbeh-section" style="margin-top:10px">
            <button class="mpbeh-header" id="mpbeh-accel-toggle">
              <span class="mpbeh-header-label" data-i18n="gcp_accelerations">Aceleraciones</span>
              <span class="mpbeh-arrow">▾</span>
            </button>
            <div class="mpbeh-options" id="mpbeh-accel-options">
              <button class="mpbeh-opt" data-mpbeh-accel="none"   id="mpbeh-accel-none" data-i18n="gcp_noAcceleration">▷ Sin aceleración</button>
              <button class="mpbeh-opt" data-mpbeh-accel="start"  id="mpbeh-accel-start" data-i18n="gcp_accelStart">⏩ Al inicio</button>
              <button class="mpbeh-opt" data-mpbeh-accel="middle" id="mpbeh-accel-middle" data-i18n="gcp_accelMiddle">↔ Al medio</button>
              <button class="mpbeh-opt" data-mpbeh-accel="end"    id="mpbeh-accel-end" data-i18n="gcp_accelEnd">⏪ Al final</button>
            </div>
          </div>

          <!-- Sección: Orientación del objeto -->
          <div class="mpbeh-section" style="margin-top:10px">
            <button class="mpbeh-header" id="mpbeh-orient-toggle">
              <span class="mpbeh-header-label" data-i18n="gcp_objectOrientation">Orientación del objeto</span>
              <span class="mpbeh-arrow">▾</span>
            </button>
            <div class="mpbeh-options" id="mpbeh-orient-options">
              <button class="mpbeh-opt" data-mpbeh-orient="fixed" id="mpbeh-orient-fixed" data-i18n="gcp_fixedOrientation">🧭 Fija</button>
              <button class="mpbeh-opt" data-mpbeh-orient="path"  id="mpbeh-orient-path" data-i18n="gcp_rotateAlongPath">🔄 Girar según trayectoria</button>
            </div>
          </div>

          <!-- Sección: Animación (v42.21) — solo cuando el objeto de la trayectoria es una animación (o el conjunto
               —grupo o multiselección— contiene una): casillas excluyentes. «Ejecutar continuamente» = como siempre
               (predeterminada); «Ejecutar una sola vez» = la animación se reproduce una vez, se queda en su último
               fotograma y la trayectoria sigue ejecutándose. v43.19: «Ejecutar antes de trayectoria» (primero la animación y
               luego la trayectoria con la animación en su último fotograma) y «Ejecutar después de trayectoria» (primero la
               trayectoria con la animación en su primer fotograma y luego la animación). El JS la muestra/oculta al abrir
               el modal (_edMpAnimAvailable). -->
          <div class="mpbeh-section" id="mpbeh-anim-section" style="margin-top:10px;display:none">
            <button class="mpbeh-header" id="mpbeh-anim-toggle">
              <span class="mpbeh-header-label" data-i18n="gcp_pathAnimation">Animación</span>
              <span class="mpbeh-arrow">▾</span>
            </button>
            <div class="mpbeh-options" id="mpbeh-anim-options">
              <label class="mpbeh-check active"><input type="checkbox" id="mpbeh-anim-loop" checked><span data-i18n="gcp_pathAnimLoop">Ejecutar continuamente</span></label>
              <label class="mpbeh-check"><input type="checkbox" id="mpbeh-anim-once"><span data-i18n="gcp_pathAnimOnce">Ejecutar una sola vez</span></label>
              <label class="mpbeh-check"><input type="checkbox" id="mpbeh-anim-before"><span data-i18n="gcp_pathAnimBefore">Ejecutar antes de trayectoria</span></label>
              <label class="mpbeh-check"><input type="checkbox" id="mpbeh-anim-after"><span data-i18n="gcp_pathAnimAfter">Ejecutar después de trayectoria</span></label>
              <div class="mpbeh-timer-hint mpbeh-anim-hint" data-i18n="gcp_pathAnimSeqHint">«Antes»: primero la animación y luego la trayectoria, con la animación en su último fotograma. «Después»: primero la trayectoria, con la animación en su primer fotograma, y luego la animación. Solo se ejecutan a la vez si los temporizadores lo exigen</div>
              <div class="mpbeh-timer-hint mpbeh-anim-hint" data-i18n="gcp_pathAnimHint">Con «una sola vez» la animación se reproduce una vez y se queda en su último fotograma; la trayectoria sigue ejecutándose</div>
            </div>
          </div>

          <!-- Sección: Temporizador — espera desde que se accede a la hoja hasta que
               empieza la trayectoria. v43.19: también para animaciones (y conjuntos con una): sin «antes/después»,
               animación y trayectoria arrancan juntas cuando se cumplen este temporizador y el de la animación. -->
          <div class="mpbeh-section" id="mpbeh-timer-section" style="margin-top:10px">
            <button class="mpbeh-header" id="mpbeh-timer-toggle">
              <span class="mpbeh-header-label" data-i18n="gcp_pathTimer">Temporizador</span>
              <span class="mpbeh-arrow">▾</span>
            </button>
            <div class="mpbeh-options" id="mpbeh-timer-options">
              <div class="mpbeh-timer-hint" data-i18n="gcp_pathTimerHint">Tiempo desde que se accede a la hoja hasta que empieza la trayectoria</div>
              <div class="mpbeh-timer-hint mpbeh-anim-hint" id="mpbeh-timer-anim-hint" data-i18n="gcp_pathTimerAnimHint" style="display:none">Con una animación: animación y trayectoria arrancan juntas cuando se cumplen este temporizador y el de la animación. Con «antes / después de trayectoria», cada una va a su hora</div>
              <div class="mpbeh-timer-row">
                <div class="ed-slider-wrap">
                  <input type="range" id="mpbeh-timer-slider" min="0" max="60" step="0.5" value="0" data-suffix="s">
                  <span class="ed-slider-bubble"></span>
                </div>
                <span class="mpbeh-timer-val"><input id="mpbeh-timer-input" type="text" inputmode="decimal" maxlength="5" value="0" autocomplete="off" data-i18n-title="gcp_pathTimerTitle" title="Espera antes de iniciar la trayectoria (segundos)">s</span>
              </div>
            </div>
          </div>

        </div>
        <div class="ed-fulloverlay-actions">
          <button class="ed-btn-sec" id="mpbeh-cancel" data-i18n="cancel">Cancelar</button>
          <button class="ed-btn-pri" id="mpbeh-ok" data-i18n="gcp_saveBehavior">Guardar ✓</button>
        </div>
      </div>
    </div>

    <!-- MODAL DATOS DEL PROYECTO -->
    <div id="edProjectModal">
      <div class="ed-modal-sheet">
        <div class="ed-modal-handle"></div>
        <div class="ed-modal-header">
          <h3 class="ed-modal-title" data-i18n="ed_projectDataTitle">Datos del proyecto</h3>
        </div>
        <div class="ed-modal-body">
        <p id="edMFirstHint" style="display:none;font-size:.78rem;color:var(--gray-500);margin:0 0 12px;line-height:1.4" data-i18n="ed_firstSaveHint">Antes de guardar, puedes cambiar estos datos o dejarlos así. Podrás editarlos cuando quieras desde «Editar datos de la obra».</p>
        <div class="ed-modal-field"><label data-i18n="comicTitle">Título</label><input type="text" id="edMTitle" inputmode="text" enterkeyhint="next" autocomplete="off"></div>
        <div class="ed-modal-field"><label data-i18n="ed_authorLabel">Autor</label><input type="text" id="edMAuthor" inputmode="text" enterkeyhint="next" autocomplete="off"></div>
        <div class="ed-modal-field"><label data-i18n="comicGenre">Género</label><input type="text" id="edMGenre" inputmode="text" enterkeyhint="done" autocomplete="off"></div>
        <div class="ed-modal-field"><label data-i18n="mc_navModeLabel">Modo de lectura</label>
          <select id="edMNavMode">
            <option value="fixed" data-i18n="ed_navModeFixedSheet">Hoja fija (botones)</option>
            <option value="horizontal" data-i18n="mc_navModeHorizontal">Deslizamiento horizontal</option>
            <option value="vertical" data-i18n="mc_navModeVertical">Deslizamiento vertical</option>
          </select></div>
        <div class="ed-modal-field"><label data-i18n="mc_socialLabel">Redes y comentarios</label> <span style="font-weight:400;font-size:.75rem;opacity:.6" data-i18n="ed_finalSheetHint">(hoja final)</span>
          <textarea id="edMSocial" maxlength="300" rows="3" style="resize:none;overflow-y:auto;font-family:var(--font-body);font-size:.88rem;padding:8px 10px;border:1.5px solid var(--gray-200);border-radius:8px;width:100%;box-sizing:border-box;line-height:1.5" data-i18n-placeholder="ed_socialPlaceholderShort" placeholder="Instagram: @miperfil · Web: misite.com"></textarea></div>
        <div class="ed-modal-actions">
          <button class="ed-modal-btn cancel" id="edMCancel" data-i18n="cancel">Cancelar</button>
          <button class="ed-modal-btn ok" id="edMSave" data-i18n="gcp_saveBehavior">Guardar ✓</button>
        </div>
        </div>
      </div>
    </div>

    <!-- MODAL CONVERTIR HOJAS EN ANIMACIÓN -->
    <div id="edAnimRangeModal">
      <div class="ed-modal-sheet">
        <div class="ed-modal-handle"></div>
        <div class="ed-modal-header">
          <h3 class="ed-modal-title" data-i18n="ed_animRangeTitle">Convertir hojas en animación</h3>
        </div>
        <div class="ed-modal-body">
          <p style="font-size:.78rem;color:var(--gray-500);margin:0 0 14px;line-height:1.4" data-i18n="ed_animRangeHint">Cada hoja del rango se convertirá en un fotograma, con los objetos que tiene ahora mismo en el lienzo.</p>
          <div class="ed-modal-field"><label data-i18n="ed_animRangeFrom">Hoja inicial</label><input type="number" id="edArFrom" inputmode="numeric" enterkeyhint="next" min="1" autocomplete="off"></div>
          <div class="ed-modal-field"><label data-i18n="ed_animRangeTo">Hoja final</label><input type="number" id="edArTo" inputmode="numeric" enterkeyhint="done" min="1" autocomplete="off"></div>
          <div class="ed-modal-actions">
            <button class="ed-modal-btn cancel" id="edArCancel" data-i18n="cancel">Cancelar</button>
            <button class="ed-modal-btn ok" id="edArOk" data-i18n="ed_animRangeConfirm">Crear animación ✓</button>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL ELEGIR DÓNDE GUARDAR -->
    <div id="edSaveChoiceModal">
      <div class="ed-modal-sheet">
        <div class="ed-modal-handle"></div>
        <div class="ed-modal-header">
          <h3 class="ed-modal-title" data-i18n="ed_saveModalTitle">Guardar</h3>
        </div>
        <div class="ed-modal-body">
          <p class="ed-save-choice-note" data-i18n="ed_saveChoicePrivacyNote">Solo tú podrás acceder a las obras que guardes, no serán públicas si no las compartes o las envías a publicar.</p>
          <button class="ed-save-choice-opt" id="edSaveChoiceLocal">
            <span class="ed-save-choice-icon">💾</span>
            <span class="ed-save-choice-text"><strong data-i18n="ed_saveLocally">Guardar localmente</strong><small data-i18n="ed_onThisDevice">En este dispositivo</small></span>
          </button>
          <button class="ed-save-choice-opt" id="edSaveChoiceCloud">
            <span class="ed-save-choice-icon">☁️</span>
            <span class="ed-save-choice-text"><strong data-i18n="ed_saveToCloud">Guardar en la nube</strong><small data-i18n="ed_syncedToAccount">Sincronizado en tu cuenta</small></span>
          </button>
          <!-- v42.92: solo se ve si la obra supera el máximo de subida a la nube (ver _edSizeCheck / edOpenSaveChoiceModal).
               No cambia nada de lo que se puede pulsar: guardar localmente funciona siempre. -->
          <p class="ed-save-choice-note ed-save-choice-sizewarn" id="edSaveChoiceSizeWarn" style="display:none">⚠️ La obra supera el máximo para subirla a la nube. Reduce su tamaño o solicita la ampliación de tu cuota escribiendo a contacto@comxow.com. También puedes guardarla en el dispositivo.</p>
          <div class="ed-modal-actions">
            <button class="ed-modal-btn cancel" id="edSaveChoiceCancel" data-i18n="cancel">Cancelar</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Inputs ocultos -->
    <input type="file" id="edFileGallery" accept="image/*" style="display:none">
    <!-- Modal de atajos de teclado -->
    <div id="edShortcutsModal">
      <div class="sc-box">
        <div class="sc-header">
          <span class="sc-title" data-i18n="ed_shortcuts">Atajos de teclado</span>
          <button class="sc-close" id="edShortcutsClose">✕</button>
        </div>
        <div class="sc-body">

          <div class="sc-section" data-i18n="sc_history">Historial</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_undo">Deshacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Z</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_redo">Rehacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Y</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd></span></div>

          <div class="sc-section" data-i18n="sc_selectionObjects">Selección y objetos</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_moveObj1px">Mover objeto 1 px</span><span class="sc-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_moveObj10px">Mover objeto 10 px</span><span class="sc-keys"><kbd>Shift</kbd><kbd>↑↓←→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_duplicateObj">Duplicar objeto seleccionado</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>D</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_copyObj">Copiar objeto/grupo seleccionado</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>C</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="ed_paste">Pegar</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>V</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_deleteObj">Eliminar objeto seleccionado</span><span class="sc-keys"><kbd data-i18n="sc_del">Supr</kbd><kbd>/</kbd><kbd data-i18n="sc_backspace">Retroceso</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_deleteNodes">Eliminar los nodos seleccionados (con NODOS activado)</span><span class="sc-keys"><kbd data-i18n="sc_del">Supr</kbd><kbd>/</kbd><kbd data-i18n="sc_backspace">Retroceso</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_cancelSelClose">Cancelar selección / cerrar panel</span><span class="sc-keys"><kbd>Esc</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_confirmClose">Confirmar / cerrar panel (OK)</span><span class="sc-keys"><kbd>Enter</kbd></span></div>

          <div class="sc-section" data-i18n="sc_shapesSection">Formas (rectángulo / elipse)</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_forceSquareCircle">Forzar cuadrado / círculo al arrastrar</span><span class="sc-keys"><kbd>Ctrl</kbd> <span data-i18n="sc_plusDrag">+ arrastrar</span></span></div>

          <div class="sc-section" data-i18n="sc_layerOrder">Orden de capas</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_upLevel">Subir capa un nivel</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>]</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>↑</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_downLevel">Bajar capa un nivel</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>[</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>↓</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_bringFront">Traer al frente</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>]</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Alt</kbd><kbd>↑</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_sendBack">Enviar al fondo</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>[</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Alt</kbd><kbd>↓</kbd></span></div>

          <div class="sc-section" data-i18n="sc_zoomNav">Zoom y navegación</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_zoomIn">Zoom acercar</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd data-i18n="sc_wheelUp">Rueda ↑</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_zoomOut">Zoom alejar</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd data-i18n="sc_wheelDown">Rueda ↓</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_panCanvas">Desplazar canvas</span><span class="sc-keys"><kbd data-i18n="sc_wheel">Rueda</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_panDrawArrows">Mover cámara al editar dibujo/forma</span><span class="sc-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_panDrawArrowsFast">Mover cámara más rápido al editar dibujo/forma</span><span class="sc-keys"><kbd>Shift</kbd><kbd>↑↓←→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_switchPageNoSel">Pasar de hoja (sin nada seleccionado)</span><span class="sc-keys"><kbd>←</kbd><kbd>→</kbd></span></div>

          <div class="sc-section" data-i18n="sc_gcpSection">Editor de animaciones (GCP)</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_undo">Deshacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Z</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_redo">Rehacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Y</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_moveObjSel1px">Mover objeto seleccionado 1 px</span><span class="sc-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_moveObjSel10px">Mover objeto seleccionado 10 px</span><span class="sc-keys"><kbd>Shift</kbd><kbd>↑↓←→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_duplicateObj">Duplicar objeto seleccionado</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>D</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_deleteObj">Eliminar objeto seleccionado</span><span class="sc-keys"><kbd data-i18n="sc_del">Supr</kbd><kbd>/</kbd><kbd data-i18n="sc_backspace">Retroceso</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_navFramesNoSel">Navegar entre frames (sin selección)</span><span class="sc-keys"><kbd>←</kbd><kbd>→</kbd></span></div>

          <div class="sc-section" data-i18n="td_docTitle">Editor de textos</div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_undo">Deshacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Z</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_redo">Rehacer</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>Y</kbd> <small style="opacity:.6" data-i18n="sc_or">o</small> <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Z</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_boldTitle">Negrita</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>B</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="td_italicTitle">Cursiva</span><span class="sc-keys"><kbd>Ctrl</kbd><kbd>I</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_switchPageOutsideText">Pasar de página (cursor fuera del texto)</span><span class="sc-keys"><kbd>←</kbd><kbd>→</kbd></span></div>
          <div class="sc-row"><span class="sc-desc" data-i18n="sc_scrollText">Desplazar el texto</span><span class="sc-keys"><kbd data-i18n="sc_wheel">Rueda</kbd> <small style="opacity:.6" data-i18n="sc_orDragFinger">o arrastrar con el dedo</small></span></div>

        </div>
      </div>
    </div>

    <!-- Modal de ayuda de referencia (menú Ayuda): mismo contenido que las
         ventanas de ayuda emergentes, con el estilo común de "Atajos de
         teclado" — accesible siempre, aunque el usuario haya marcado
         "No volver a mostrar" en la ventana emergente correspondiente. -->
    <div id="edHelpRefModal">
      <div class="sc-box">
        <div class="sc-header">
          <span class="sc-title" id="edHelpRefTitle" data-i18n="ed_helpTitle">Ayuda</span>
          <button class="sc-close" id="edHelpRefClose">✕</button>
        </div>
        <div class="sc-body" id="edHelpRefBody"></div>
      </div>
    </div>

    <input type="file" id="edFileGif" accept=".gif,image/gif" style="display:none">
    <!-- Input oculto para Importar biblioteca (ver edBibImportFile en editor.js) -->
    <input type="file" id="edFileBibImport" accept=".cxbib" style="display:none">
    <!-- Overlay cámara in-app -->
    <div id="edCameraOverlay" class="hidden" role="dialog" aria-modal="true" data-i18n-aria="ed_camera">
      <video id="edCameraVideo" autoplay playsinline muted></video>
      <!-- v43.25: la foto hecha, a la espera de «Conservar» / «Repetir» -->
      <img id="edCameraPreview" alt="" data-i18n-alt="ed_cameraPhotoAlt">
      <div id="edCameraMsg" role="status" aria-live="polite"></div>
      <div id="edCameraControls">
        <button id="edCameraClose" type="button" data-i18n-title="mc_closeAria" data-i18n-aria="mc_closeAria" title="Cerrar">✕</button>
        <div class="cam-center">
          <button id="edCameraCapture" type="button" data-i18n-title="ed_cameraCaptureTitle" data-i18n-aria="ed_cameraCaptureTitle" title="Capturar"></button>
          <button id="edCameraRetake" type="button" hidden>↺ <span data-i18n="ed_cameraRetake">Repetir</span></button>
          <button id="edCameraKeep" type="button" hidden>✓ <span data-i18n="ed_cameraKeep">Conservar</span></button>
        </div>
        <button id="edCameraFlip" type="button" data-i18n-title="ed_cameraFlipTitle" data-i18n-aria="ed_cameraFlipTitle" title="Cambiar cámara" hidden>🔄</button>
      </div>
    </div>
    <!-- Bloqueante GIF: cubre toda la pantalla bajo gcpShell para absorber eventos -->
    <div id="gcpBlocker" style="display:none;position:fixed;inset:0;z-index:498;touch-action:none;-webkit-user-select:none;user-select:none;pointer-events:none"></div>

    <!-- Editor GIF: mismo diseño que el editor (mismas clases CSS) -->
    <div id="gcpShell">
      <div id="gcpTopbar">
        <div id="gcpTitlePill" aria-hidden="true"></div>
        <span id="gcpProjectTitle">Gif 1</span>
        <span class="ed-top-spacer"></span>
        <div class="ed-top-pagnav" id="gcpFrameNav" style="display:none">
          <div id="gcpFramePill" aria-hidden="true"></div>
          <button class="ed-top-pagebn" id="gcpFramePrev" data-i18n-title="gcp_prevKeyframe" title="Fotograma clave anterior">&#9664;</button>
          <span id="gcpFrameNum">1</span>
          <button class="ed-top-pagebn" id="gcpFrameNext" data-i18n-title="gcp_nextKeyframe" title="Fotograma clave siguiente">&#9654;</button>
        </div>
        <span class="ed-top-spacer"></span>
        <button class="ed-top-action" id="gcpPreviewBtn" data-i18n-title="gcp_previewVerb" title="Previsualizar">▶</button>
        <button id="gcpCloseBtn" data-i18n-title="td_backToEditor" title="Volver al editor">✕</button>
      </div>
      <div id="gcpMenuBar">
        <button class="ed-menu-pin ed-hide-btn" style="display:none"><span style="font-size:1.05rem">▼</span><b style="font-size:.68rem" data-i18n="ed_hideMenu">OCULTAR</b></button>
        <div class="ed-menu-sep"></div>
        <div class="ed-menu-scroll-wrap">
        <div id="gcpMenuScroll">
          <!-- Biblioteca -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" id="gcpBibBtn" data-i18n="ed_menuLibrary">Biblioteca ▾</button>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Guardar Frame + Añadir Frame -->
          <button class="ed-menu-btn" id="gcpSaveFrameBtn" data-i18n-title="gcp_saveCurrentFrameTitle" title="Guardar frame actual" style="font-weight:700">💾 Frame</button>
          <button class="ed-menu-btn" id="gcpAddFrameBtn" style="font-weight:900;font-size:1.5rem;line-height:1;padding:0 14px;min-height:36px">＋</button>
          <div class="ed-menu-sep"></div>
          <!-- Botón de diagnóstico de la Matriz. Estuvo comentado desde T31 (se reactivó temporalmente para depurar el bug de
               subir/bajar capas, ya resuelto y confirmado por Alberto). v42.54: vuelve a estar en el DOM pero con «cx-diag-only»:
               solo se ve en los dispositivos con el diagnóstico activado (Administración → Diagnóstico). -->
          <button class="ed-undo-redo-btn cx-diag-only" id="gcpSbDiagBtn" title="Diagnóstico scrollbars">🩺</button>
          <div class="ed-menu-sep"></div>
          <!-- Matriz (antes "Frames") — al tocar, elegir modo primero (petición
               de Alberto) en vez de abrir directamente. Mismo patrón visual
               que el resto de desplegables GCP (.ed-dropdown/.ed-dropdown-item,
               prefijo gdd-), aunque su apertura/cierre es propia (ver el
               listener de gcpFramesToggleBtn en editor.js) porque, a
               diferencia del resto, este botón también debe CERRAR la barra
               directamente cuando ya está abierta, no repetir el desplegable. -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" id="gcpFramesToggleBtn" data-i18n="gcp_matrixBtn">Matriz ▾</button>
            <div class="ed-dropdown" id="gdd-matrixMode">
              <button class="ed-dropdown-item" id="gcp-matrixmode-filmstrip"><span class="dd-icon">🎞️</span><span data-i18n="gcp_filmstripOption">Fila de fotogramas</span></button>
              <button class="ed-dropdown-item" id="gcp-matrixmode-objects"><span class="dd-icon">▦</span><span data-i18n="gcp_objectMatrixOption">Matriz de objetos</span></button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Comportamiento -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-gcpmenu="comportamiento" data-i18n="gcp_behaviorBtn">Comportamiento</button>
            <div class="ed-dropdown" id="gdd-comportamiento" style="min-width:210px;padding:6px 0">
              <!-- 3 botones de modo -->
              <div style="display:flex;gap:3px;padding:8px 10px 4px">
                <button id="gcpBtnVel"   class="gcp-behav-btn active" style="flex:1" data-i18n="gcp_velAbbr">Vel.</button>
                <button id="gcpBtnRep"   class="gcp-behav-btn" style="flex:1" data-i18n="gcp_repAbbr">Rep.</button>
                <button id="gcpBtnRei"   class="gcp-behav-btn" style="flex:1" data-i18n="gcp_restartBtn">Reinicio</button>
                <button id="gcpBtnTimer" class="gcp-behav-btn" style="flex:1">&#x23F1;</button>
              </div>
              <!-- Texto explicativo timer (visible solo en modo timer) -->
              <div id="gcpTimerLabel" style="display:none;padding:0 14px 2px;font-family:var(--font-body);font-size:.73rem;color:var(--gray-500);text-align:center;line-height:1.3" data-i18n="gcp_waitTimeLabel">Tiempo espera para inicio animación</div>
              <!-- Slider único adaptable -->
              <div style="padding:6px 14px 4px">
                <input type="range" id="gcpBehavSlider" min="1" max="24" value="12" step="1"
                  style="width:100%;accent-color:var(--black);cursor:pointer">
              </div>
              <!-- Sección invisibilidad (visible solo en modo timer) -->
              <div id="gcpInvisSection" style="display:none;padding:5px 14px 7px;border-top:1px solid var(--gray-200)">
                <div style="font-family:var(--font-body);font-size:.73rem;font-weight:700;color:var(--gray-500);margin-bottom:5px;text-align:center;letter-spacing:.03em" data-i18n="gcp_invisibility">Invisibilidad</div>
                <label style="display:flex;align-items:center;gap:7px;font-size:.8rem;font-family:var(--font-body);cursor:pointer;padding:2px 0">
                  <input type="checkbox" id="gcpInvisBeforeStart" style="cursor:pointer;accent-color:var(--black)"> <span data-i18n="gcp_beforeStart">Antes inicio</span>
                </label>
                <label style="display:flex;align-items:center;gap:7px;font-size:.8rem;font-family:var(--font-body);cursor:pointer;padding:2px 0;margin-top:2px">
                  <input type="checkbox" id="gcpInvisAtEnd" style="cursor:pointer;accent-color:var(--black)"> <span data-i18n="gcp_atEnd">Al final</span>
                </label>
                <label style="display:flex;align-items:center;gap:7px;font-size:.8rem;font-family:var(--font-body);cursor:pointer;padding:2px 0;margin-top:2px">
                  <input type="checkbox" id="gcpInvisGradual" checked style="cursor:pointer;accent-color:var(--black)"> <span data-i18n="gcp_gradual">Gradual</span>
                </label>
              </div>
              <!-- Resumen editable (teclado PC/Android además del slider) -->
              <div id="gcpBehaviourSummary" style="padding:2px 14px 8px;font-family:var(--font-body);font-size:.78rem;font-weight:700;color:var(--gray-500);text-align:center;display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap;gap:2px 5px;line-height:1.7">
                <span><input id="gcpSumVel" type="text" inputmode="numeric" maxlength="2" value="12" autocomplete="off" data-i18n-title="gcp_speedFpsTitle" title="Velocidad (fps)" style="width:20px;text-align:right;border:none;border-bottom:1px dashed var(--gray-300);background:transparent;color:inherit;font:inherit;font-weight:inherit;padding:0 1px"> fps</span>
                <span>·</span>
                <span><input id="gcpSumRep" type="text" inputmode="numeric" maxlength="3" value="∞" autocomplete="off" data-i18n-title="gcp_repetitionsTitle" title="Repeticiones (0 = ∞)" style="width:24px;text-align:center;border:none;border-bottom:1px dashed var(--gray-300);background:transparent;color:inherit;font:inherit;font-weight:inherit;padding:0 1px"></span>
                <span id="gcpSumTotalWrap" style="display:none">= <span id="gcpSumTotal" data-i18n-title="gcp_totalDurationTitle" title="Duración total de la animación"></span></span>
                <span id="gcpSumReiWrap" style="display:none">· R:<input id="gcpSumRei" type="text" inputmode="numeric" maxlength="2" value="0" autocomplete="off" data-i18n-title="gcp_restartSecondsTitle" title="Reinicio (segundos)" style="width:18px;text-align:right;border:none;border-bottom:1px dashed var(--gray-300);background:transparent;color:inherit;font:inherit;font-weight:inherit;padding:0 1px">s</span>
                <span id="gcpSumTimerWrap" style="display:none">· T:<input id="gcpSumTimer" type="text" inputmode="decimal" maxlength="4" value="0" autocomplete="off" data-i18n-title="gcp_waitStartSecondsTitle" title="Tiempo espera inicio (segundos)" style="width:30px;text-align:right;border:none;border-bottom:1px dashed var(--gray-300);background:transparent;color:inherit;font:inherit;font-weight:inherit;padding:0 1px">s</span>
              </div>
            </div>
            <!-- Burbuja flotante de valor para sliders de comportamiento -->
            <div id="gcpSliderBubble" style="display:none;position:fixed;z-index:10000;background:var(--black);border-radius:8px;padding:5px 10px;color:var(--white);font-size:.85rem;font-weight:900;pointer-events:none;text-align:center;transform:translateX(-50%) translateY(-100%);margin-top:-8px;font-family:var(--font-body)"></div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Visualizar contenido del Editor: el canvas GCP (#gcpCanvas) es
               transparente por diseño para poder ver el dibujo de fondo del
               editor general mientras se anima (ver comentario junto a
               #gcpCanvas en editor.css) — pero eso puede confundirse con el
               contenido del propio fotograma que se está editando aquí. Este
               checkbox (desactivado por defecto) le pone un fondo blanco
               opaco; al activarlo vuelve a verse transparente, como ahora. -->
          <label class="ed-menu-btn" id="gcpViewEditorLabel" style="cursor:pointer;gap:6px;user-select:none">
            <input type="checkbox" id="gcpViewEditorCheck" style="width:15px;height:15px;accent-color:#1a8cff;cursor:pointer;flex-shrink:0">
            <span data-i18n="gcp_viewEditor">Visualizar contenido del Editor</span>
          </label>
          <div class="ed-menu-sep"></div>
          <!-- Guardar -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-gcpmenu="guardar" style="font-weight:700" data-i18n="gcp_menuSave">Guardar ▾</button>
            <div class="ed-dropdown" id="gdd-guardar" style="min-width:220px">
              <button class="ed-dropdown-item" id="gcpSaveAppBtn"><span class="dd-icon">📥</span><span data-i18n="ed_insertInCanvas">Insertar en el canvas</span></button>
              <button class="ed-dropdown-item" id="gcpDownloadApngBtn"><span class="dd-icon">⬇️</span><span data-i18n="gcp_downloadApng">Descargar APNG</span> <small style="opacity:.6">(web)</small></button>
              <button class="ed-dropdown-item" id="gcpDownloadGifBtn"><span class="dd-icon">⬇️</span><span data-i18n="gcp_downloadGif">Descargar GIF</span> <small style="opacity:.6">(Windows)</small></button>
              <button class="ed-dropdown-item" id="gcpDownloadMp4Btn"><span class="dd-icon">⬇️</span><span data-i18n="gcp_downloadMp4">Descargar MP4</span> <small style="opacity:.6" data-i18n="gcp_whatsappSocialHint">(WhatsApp y redes)</small></button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Guías -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-gcpmenu="gcpRules" data-i18n="ed_menuGuides">Guías ▾</button>
            <div class="ed-dropdown" id="gdd-gcpRules">
              <label class="ed-dropdown-item" id="gcp-grid-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none">
                <input type="checkbox" id="gcp-grid-check" style="width:16px;height:16px;accent-color:#1a8cff;cursor:pointer;flex-shrink:0">
                <span data-i18n="ed_grid">Cuadrícula</span>
              </label>
              <button class="ed-dropdown-item" id="gcp-rule-add" data-i18n="ed_addGuide">＋ Añadir guía</button>
              <button class="ed-dropdown-item" id="gcp-rule-toggle"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" style="vertical-align:middle;margin-right:5px"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2" fill="none"/></svg><span id="gcp-rule-toggle-txt" data-i18n="ed_hideGuides">Ocultar guías</span></button>
              <button class="ed-dropdown-item" id="gcp-rule-lock-all" data-i18n="ed_lockGuides">🔒 Bloquear guías</button>
              <button class="ed-dropdown-item" id="gcp-rule-clear" style="color:#c00" data-i18n="ed_clearGuides">✕ Borrar guías</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Ordenar (alinear objetos) — botón propio en la barra, el GCP no
               tiene menú "Selección" como el editor general. Mismas 7
               opciones y mismas claves i18n que allí (ver dd-align-sub en el
               submenú Selección del editor general). -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-gcpmenu="align" data-i18n="gcp_arrangeBtn">↕ Ordenar ▾</button>
            <div class="ed-dropdown" id="gdd-align">
              <button class="ed-dropdown-item" id="gcp-align-left"    data-i18n="ed_alignLeft">⇤ Alinear izquierda</button>
              <button class="ed-dropdown-item" id="gcp-align-centerH" data-i18n="ed_alignCenterH">↔ Centrado horizontal</button>
              <button class="ed-dropdown-item" id="gcp-align-right"   data-i18n="ed_alignRight">⇥ Alinear derecha</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="gcp-align-top"     data-i18n="ed_alignTop">⤒ Alinear arriba</button>
              <button class="ed-dropdown-item" id="gcp-align-centerV" data-i18n="ed_alignCenterV">↕ Centrado vertical</button>
              <button class="ed-dropdown-item" id="gcp-align-bottom"  data-i18n="ed_alignBottom">⤓ Alinear abajo</button>
              <div class="ed-dropdown-sep"></div>
              <button class="ed-dropdown-item" id="gcp-align-center"  data-i18n="ed_alignCenter">＋ Centrar</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <!-- Ayuda — sistema nativo GCP (data-gcpmenu + gdd- prefix) -->
          <div class="ed-menu-item" style="position:relative">
            <button class="ed-menu-btn" data-gcpmenu="gcp-help" data-i18n="ed_menuHelp">Ayuda ▾</button>
            <div class="ed-dropdown" id="gdd-gcp-help">
              <button class="ed-dropdown-item" id="gcp-dd-shortcuts" data-i18n="ed_shortcuts">Atajos de teclado</button>
              <button class="ed-dropdown-item" id="gcp-dd-anim-tutorial" data-i18n="ed_createAnimations">Crear Animación</button>
            </div>
          </div>
        </div><!-- /gcpMenuScroll -->

        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-l" id="gcpMenuArrowL" data-i18n-title="ed_scrollLeftTitle" title="Desplazar a la izquierda">◀</button>
        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-r" id="gcpMenuArrowR" data-i18n-title="ed_scrollRightTitle" title="Desplazar a la derecha">▶</button>
        </div><!-- /ed-menu-scroll-wrap -->
      </div>

      <!-- ── BARRA VERTICAL DESHACER / REHACER / LUPA — misma solución que
           en edQuickTools del editor general (misma petición de Alberto,
           misma justificación: evitar el scroll horizontal para llegar a
           estos tres botones en táctil). Mismos id que antes (gcpUndoBtn/
           gcpRedoBtn/gcpZoomResetBtn), la lógica JS no cambia. ── -->
      <div id="gcpQuickTools">
        <button class="ed-undo-redo-btn" id="gcpUndoBtn" data-i18n-title="td_undo" title="Deshacer" disabled>${ICON_UNDO_SVG}</button>
        <button class="ed-undo-redo-btn" id="gcpRedoBtn" data-i18n-title="td_redo" title="Rehacer" disabled>${ICON_REDO_SVG}</button>
        <button class="ed-undo-redo-btn" id="gcpZoomResetBtn" data-i18n-title="ed_zoomResetTitle" title="Ver lienzo completo / workspace">🔍</button>
        <!-- NUEVO: botón "ir a fotograma" — barra flotante, adicional a
             gcpFramePrev/gcpFrameNext (topbar, solo fotogramas clave) y a la
             matriz gcpFramesBar, que no se tocan. Solo visible con más de 1
             frame (ver _gcpFrameJumpUpdate). -->
        <button class="ed-undo-redo-btn ed-pagejump-toggle" id="gcpFrameJumpToggle" style="display:none" data-i18n-title="gcp_goToFrameLabel" title="Ir a fotograma">1/1</button>
      </div>

      <!-- Barra arrastrable "ir a fotograma" (petición de Alberto: navegación
           rápida igual que en el lector externo). Independiente de
           gcpFramePrev/gcpFrameNext y de gcpFramesBar — ver _gcpFrameJump*
           en editor.js. Recorre TODO el timeline, no solo los fotogramas clave. -->
      <div id="gcpFrameJumpScrim" class="ed-pagejump-scrim" style="display:none"></div>
      <div id="gcpFrameJumpBar" class="ed-pagejump-bar" style="display:none">
        <div class="ed-pagejump-bar-label" id="gcpFrameJumpLabel"></div>
        <input type="range" id="gcpFrameJumpSlider" class="ed-pagejump-slider" min="1" max="1" value="1" step="1" data-i18n-aria="gcp_selectFrameLabel" aria-label="Seleccionar fotograma">
      </div>

      <!-- Panel de frames: toggle, deslizante horizontal, miniaturas 88×88 -->
      <div id="gcpFramesBar">
      </div>
      <!-- Panel de propiedades del objeto seleccionado (doble tap) -->
      <div id="gcpPropsPanel"></div>
    </div>

    <!-- Editor de textos: mismo diseño que edShell/gcpShell, cabecera violeta.
         Editor de texto enriquecido (Trix, MIT, https://trix-editor.org/) — ver
         créditos al inicio de este archivo. Al "Aplicar al lienzo" el contenido
         se pagina y se añade como hojas nuevas al final de la obra. -->
    <div id="tdShell">
      <!-- Sonda invisible: su alto CSS ES env(keyboard-inset-height), que el
           navegador mantiene actualizado sin depender de ningún evento JS —
           segunda señal independiente para _tdReadKeyboardH(), ver
           editor-textdoc.js. No ocupa espacio (visibility:hidden). -->
      <div id="tdKbProbe" aria-hidden="true" style="position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:env(keyboard-inset-height, 0px);"></div>
      <input type="file" id="tdFileGallery" accept="image/*" style="display:none">
      <div id="tdTopbar">
        <div id="tdTitlePill" aria-hidden="true"></div>
        <span id="tdProjectTitle" data-i18n="td_docTitle">Editor de textos</span>
        <span class="ed-top-spacer"></span>
        <div class="ed-top-pagnav">
          <div id="tdPageNavPill" aria-hidden="true"></div>
          <button class="ed-top-pagebn" id="tdPagePrev" data-i18n-title="td_prevPage" title="Página anterior">&#9664;</button>
          <span id="tdPageNum">1</span>
          <button class="ed-top-pagebn" id="tdPageNext" data-i18n-title="td_nextPage" title="Página siguiente">&#9654;</button>
        </div>
        <button class="ed-top-action" id="tdApplyBtn" data-i18n-title="td_applyToCanvas" title="Aplicar al lienzo">💾</button>
        <!-- Botón de diagnóstico — oculto de nuevo. Usado esta vez
             (heredado ya visible desde v39.36) hasta cerrar la saga de
             animaciones en flujos de texto que nunca se reproducían en el
             visor interno — ver CARTA_SIGUIENTE_INSTANCIA_v39_43.md para el
             detalle completo (causa raíz: pushLine en _tdLayoutPages no
             copiaba gifKey/animKey al reconstruir la línea). Antes, para el
             bug "salto de página del editor de textos no coincide con el
             editor general" (v37.32 — ver CARTA_SIGUIENTE_INSTANCIA_v37_32.
             md). Para volver a mostrarlo, descomentar la línea siguiente;
             toda la instrumentación (window._tdBreakLog, window._tdImgLog)
             sigue activa en editor-textdoc.js aunque el botón esté oculto. -->
        <!-- v42.54: ya no va comentado; «cx-diag-only» lo muestra solo en los dispositivos con el diagnóstico activado (Administración →
             Diagnóstico). Lo dicho arriba de que la instrumentación «sigue activa aunque el botón esté oculto» ya no vale: desde la v42.54
             window._tdBreakLog, _tdImgLog, _tdImeLog, _tdApplyLog y _tdScrollLog solo registran con el diagnóstico activado. -->
        <button class="ed-top-action cx-diag-only" id="tdDiagBtn" title="Diagnóstico acentos/IME/imágenes">🩺</button>
        <button id="tdCloseBtn" data-i18n-title="td_backToEditor" title="Volver al editor">✕</button>
      </div>
      <div id="tdMenuBar">
        <div class="ed-menu-scroll-wrap">
        <div id="tdMenuScroll">
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn" data-menu="tdInsert" data-i18n="ed_menuInsert">Insertar ▾</button>
            <div class="ed-dropdown" id="dd-tdInsert">
              <button type="button" class="ed-dropdown-item" id="tdGalleryBtn" data-i18n="ed_gallery">Galería</button>
              <button type="button" class="ed-dropdown-item" id="tdCameraBtn" data-i18n="ed_camera">Cámara</button>
              <button type="button" class="ed-dropdown-item" id="tdPasteBtn" data-i18n="ed_paste">Pegar</button>
            </div>
          </div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn" id="tdLibraryOpenBtn" data-i18n="ed_menuLibrary">Biblioteca ▾</button>
          </div>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-menu="tdFontFamily" data-i18n-title="td_fontTitle" data-i18n="td_fontBtn" title="Tipo de letra de la selección">Fuente ▾</button>
            <div class="ed-dropdown" id="dd-tdFontFamily">
              <button type="button" class="ed-dropdown-item" id="tdFontSearchBtn" data-i18n="ed_fontSearchOpenBtn">🔍 Buscar más fuentes…</button>
              <div class="ed-dropdown-sep"></div>
              <div class="ed-dropdown-scroll-list">
                <button class="ed-dropdown-item" data-value="Lora">Lora (serif)</button>
                <button class="ed-dropdown-item" data-value="Patrick Hand">Patrick Hand</button>
                <button class="ed-dropdown-item" data-value="Bangers">Bangers</button>
                <button class="ed-dropdown-item" data-value="Permanent Marker">Permanent Marker</button>
                <button class="ed-dropdown-item" data-value="Bebas Neue">Bebas Neue</button>
                <button class="ed-dropdown-item" data-value="Bungee Outline">Bungee Outline</button>
                <button class="ed-dropdown-item" data-value="Oswald">Oswald</button>
                <button class="ed-dropdown-item" data-value="Comic Neue">Comic Neue</button>
                <button class="ed-dropdown-item" data-value="Press Start 2P">Press Start 2P (8-bit)</button>
                <button class="ed-dropdown-item" data-value="Arial">Arial</button>
                <button class="ed-dropdown-item" data-value="Verdana">Verdana</button>
              </div>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-menu="tdFontSize" data-i18n-title="td_sizeTitle" data-i18n="td_sizeBtn" title="Tamaño de letra de la selección">Tamaño ▾</button>
            <div class="ed-dropdown" id="dd-tdFontSize">
              <button class="ed-dropdown-item" data-value="16px" data-i18n="td_sizeSmall">Pequeño</button>
              <button class="ed-dropdown-item" data-value="22px" data-i18n="td_sizeNormal">Normal</button>
              <button class="ed-dropdown-item" data-value="28px" data-i18n="td_sizeLarge">Grande</button>
              <button class="ed-dropdown-item" data-value="36px" data-i18n="td_sizeXLarge">Muy grande</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-menu="tdLineHeight" data-i18n-title="td_lineHeightTitle" data-i18n="td_lineHeightBtn" title="Interlineado de todo el texto">Interlineado ▾</button>
            <div class="ed-dropdown" id="dd-tdLineHeight">
              <button class="ed-dropdown-item" data-value="lineCompact" data-i18n="td_lineCompact">Compacto</button>
              <button class="ed-dropdown-item" data-value="lineNormal" data-i18n="td_lineNormal">Normal</button>
              <button class="ed-dropdown-item" data-value="lineAmplio" data-i18n="td_lineAmplio">Amplio</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-menu="tdAlign" data-i18n-title="td_alignTitle" data-i18n="td_alignBtn" title="Alineación del párrafo">Alineación ▾</button>
            <div class="ed-dropdown" id="dd-tdAlign">
              <button class="ed-dropdown-item" data-value="alignLeft" data-i18n="td_alignLeft">A la izquierda</button>
              <button class="ed-dropdown-item" data-value="alignCenter" data-i18n="td_alignCenter">Centrado</button>
              <button class="ed-dropdown-item" data-value="alignRight" data-i18n="td_alignRight">A la derecha</button>
              <button class="ed-dropdown-item" data-value="alignJustify" data-i18n="td_alignJustify">Justificado</button>
            </div>
          </div>
          <div class="ed-menu-sep"></div>
          <trix-toolbar id="tdToolbar">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-action="undo" data-trix-key="z" data-i18n-title="td_undo" title="Deshacer">${ICON_UNDO_SVG}</button>
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-action="redo" data-trix-key="shift+z" data-i18n-title="td_redo" title="Rehacer">${ICON_REDO_SVG}</button>
            <!-- Gemelo invisible del botón "Rehacer": Trix solo permite UN
                 data-trix-key por elemento, y por defecto solo trae
                 Ctrl+Shift+Z — este botón oculto registra Ctrl+Y como atajo
                 alternativo (mismo criterio que el resto de la app) sin
                 duplicar el botón visible. dispatchEvent no necesita que el
                 elemento sea visible, así que display:none es seguro aquí. -->
            <button type="button" data-trix-action="redo" data-trix-key="y" style="display:none" aria-hidden="true" tabindex="-1"></button>
            <div class="ed-menu-sep"></div>
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-attribute="bold" data-trix-key="b" data-i18n-title="td_boldTitle" title="Negrita"><b data-i18n="td_boldLetter">N</b></button>
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-attribute="italic" data-trix-key="i" data-i18n-title="td_italicTitle" title="Cursiva"><i data-i18n="td_italicLetter">K</i></button>
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-attribute="strike" data-i18n-title="td_strikeTitle" title="Tachado"><s data-i18n="td_strikeLetter">S</s></button>
            <div class="ed-menu-sep"></div>
            <button type="button" class="ed-menu-btn td-fmt-btn" data-trix-attribute="heading1" data-i18n-title="td_headingBtn" data-i18n="td_headingBtn" title="Título">Título</button>
          </trix-toolbar>
          <div class="ed-menu-sep"></div>
          <div class="ed-menu-item" style="position:relative">
            <button type="button" class="ed-menu-btn td-fmt-btn" data-menu="tdParrafo" data-i18n-title="td_paragraphTitle" data-i18n="td_paragraphBtn" title="Opciones de párrafo (cita y listas)">Párrafo ▾</button>
            <div class="ed-dropdown" id="dd-tdParrafo">
              <button type="button" class="ed-dropdown-item" data-value="quote" data-i18n="td_quote">&quot; Cita</button>
              <button type="button" class="ed-dropdown-item" data-value="bullet" data-i18n="td_bullet">• Lista de viñetas</button>
              <button type="button" class="ed-dropdown-item" data-value="number" data-i18n="td_numbered">1. Lista numerada</button>
            </div>
          </div>
        </div><!-- /tdMenuScroll -->

        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-l" id="tdMenuArrowL" data-i18n-title="ed_scrollLeftTitle" title="Desplazar a la izquierda">◀</button>
        <button class="ed-menu-scroll-arrow ed-menu-scroll-arrow-r" id="tdMenuArrowR" data-i18n-title="ed_scrollRightTitle" title="Desplazar a la derecha">▶</button>
        </div><!-- /ed-menu-scroll-wrap -->
      </div>
      <div id="tdPageArea">
        <div id="tdPage" class="td-page">
          <div id="tdSelTopSpacer" aria-hidden="true"></div>
          <input type="hidden" id="tdHiddenInput">
          <trix-editor id="tdEditor" toolbar="tdToolbar" input="tdHiddenInput" class="td-editor" data-i18n-placeholder="td_placeholder" placeholder="Escribe o pega aquí tu texto" virtualkeyboardpolicy="manual"></trix-editor>
          <div id="tdPageBreaks" aria-hidden="true"></div>
          <div id="tdBottomSpacer" aria-hidden="true"></div>
        </div>
      </div>
      <!-- Caja de redimensionado de imágenes insertadas en el texto — mismo
           estilo visual (marco discontinuo azul + tiradores circulares) que
           los objetos del canvas del editor general, ver _tdWireImageResize. -->
      <div id="tdImgResizeBox" aria-hidden="true">
        <div class="td-rz-handle td-rz-nw" data-corner="nw"></div>
        <div class="td-rz-handle td-rz-ne" data-corner="ne"></div>
        <div class="td-rz-handle td-rz-sw" data-corner="sw"></div>
        <div class="td-rz-handle td-rz-se" data-corner="se"></div>
      </div>
      <!-- Botón de tabulador táctil — ver _tdWireTabButton en
           editor-textdoc.js. Solo aparece pegado al cursor cuando está
           exactamente al principio de un párrafo; hace lo mismo que la
           tecla Tab (que el teclado de Android no tiene). -->
      <button type="button" id="tdTabBtn" aria-hidden="true" tabindex="-1" data-i18n-title="td_tabBtnTitle" title="Insertar tabulador">⇥</button>
    </div>

    <div id="edBrushCursor"></div>
  `,
  init: () => EditorView_init(),
  destroy: () => { if(typeof EditorView_destroy==='function') EditorView_destroy(); },
});

Router.register('reader', {
  bodyClass: 'reader-page',
  css: ['css/reader.css'],
  html: () => `
    <div class="reader-topbar" id="readerTopbar">
      <div id="readerTitlePill" aria-hidden="true"></div>
      <div class="home-logo-area" style="flex-direction:row;align-items:center;gap:6px">
        <a href="#home" onclick="Router.go('home');return false;" class="logo-link logo-img-link">
          <img src="logo.svg" alt="Comxow" class="logo-img" style="height:22px;width:auto;">
        </a>
      </div>
      <div class="reader-info">
        <span class="reader-work-title" id="readerWorkTitle"></span>
        <span class="reader-panel-num" id="readerPanelNum">1 / 1</span>
      </div>
    </div>
    <div class="reader-stage" id="readerStage"></div>
    <button class="reader-arrow reader-arrow-left"  id="prevBtn" title="Anterior">‹</button>
    <button class="reader-arrow reader-arrow-right" id="nextBtn" title="Siguiente">›</button>
    <div class="reader-end-overlay hidden" id="endOverlay">
      <div class="end-card">
        <div class="end-icon">🎉</div>
        <h2>¡Fin de la obra!</h2>
        <div class="end-actions">
          <button class="btn btn-outline" id="restartBtn">↩ Volver al inicio</button>
          <button class="btn btn-primary" onclick="Router.go('home')">🏠 Salir</button>
        </div>
      </div>
    </div>
    <div class="swipe-hint" id="swipeHint">👉 Desliza para avanzar</div>
  `,
  init: (params) => ReaderView_init(params),
  destroy: () => {
    if (typeof ReaderView_destroy === 'function') ReaderView_destroy();
  }
});

// ══════════════════════════════════════════════
// VISTA: ADMIN
// ══════════════════════════════════════════════
Router.register('admin', {
  bodyClass: 'admin-page',
  css: ['css/admin.css'],
  html: () => `
    <main class="admin-main">
      <div class="admin-tabs">
        <button class="admin-tab active" data-tab="pending" data-i18n="pendingTab">Pendientes</button>
        <div class="admin-tab-sep"></div>
        <button class="admin-tab" data-tab="published" data-i18n="publishedTab">Publicadas</button>
        <div class="admin-tab-sep"></div>
        <button class="admin-tab" data-tab="users" data-i18n="usersTab">Autores</button>
      </div>
      <div class="admin-panel" id="tabPending"></div>
      <div class="admin-panel hidden" id="tabPublished"></div>
      <div class="admin-panel hidden" id="tabUsers"></div>
    </main>
  `,
  init: () => AdminView_init(),
  destroy: () => {}
});
