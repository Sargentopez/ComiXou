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
   pwa.js — Service Worker, banner de instalación, toast post-install
   ============================================================ */

(function () {

  /* ── Registrar Service Worker y forzar actualización inmediata ── */
  if ('serviceWorker' in navigator) {
    const swPath = './sw.js';

    // Función para saber si el usuario está en el editor (editando una obra)
    const _inEditor = () => !!sessionStorage.getItem('cx_editing');

    // Activar SW esperando solo si no estamos en el editor
    const _activateWaiting = (reg) => {
      if (!reg.waiting) return false;
      if (_inEditor()) {
        // Posponer — se activará cuando el usuario salga del editor
        window._swPendingReg = reg;
        return false;
      }
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return true;
    };

    // controllerchange: NO recargar — JS/CSS son network-first, ya sirven la versión nueva.
    // Recargar aquí causaría interrupciones inesperadas durante la edición.
    // v42.96: tampoco se recarga sola, pero ahora SÍ se avisa (bloque «AVISO “HAY UNA VERSIÓN NUEVA”» de aquí abajo).

    // ── v42.96 · AVISO «HAY UNA VERSIÓN NUEVA» ──────────────────────────────────────────────────────────────────────────────────────
    // El service worker nuevo se activa solo (skipWaiting + clients.claim) y JS/CSS son network-first, pero una página que YA estaba abierta
    // sigue ejecutando el JS con el que arrancó hasta que se recarga, y hasta ahora no había forma de enterarse. Se hace lo que recomiendan
    // Workbox («Handling service worker updates») y Google («The service worker lifecycle»): avisar con un botón «Actualizar» y recargar SÓLO
    // cuando la persona lo pide —nunca sola: interrumpiría lo que se esté haciendo—.
    // Cómo se sabe que ESTA página va por detrás: cada entrega cambia el «?v=» de todos los ficheros de index.html, así que se compara el «?v=»
    // de este mismo script (el de la versión con la que arrancó la página) con el del index.html que sirve ahora el sitio (por el service worker:
    // con red el último, sin red el guardado). Así no hay avisos falsos: al abrir la app tras una actualización la página ya trae lo nuevo por
    // network-first y el service worker nuevo sólo toma el control después; entonces las dos versiones coinciden y no se dice nada.
    // Se comprueba cuando un service worker nuevo toma el control (controllerchange) y al volver a la app (visibilitychange: cubre una página
    // congelada por el sistema o restaurada de la caché de páginas). Durante una edición (cx_editing, igual que arriba) no se enseña nada:
    // el aviso aparece al salir del editor.
    const _pageVer = (() => {   // sólo se puede leer ahora, mientras se ejecuta el script
      try { const m = /[?&]v=(\d+(?:\.\d+)*)/.exec((document.currentScript && document.currentScript.src) || ''); return m ? m[1] : null; } catch (_) { return null; }
    })();
    const _verNewer = (a, b) => {   // ¿la versión «a» es posterior a «b»? («42.96» > «42.95»)
      const x = a.split('.').map(Number), y = b.split('.').map(Number);
      for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
      return false;
    };
    let _updShown = null;      // versión nueva de la que se avisa (o se avisará al salir del editor)
    let _updDismissed = null;  // versión por la que se pulsó «Más tarde»: de ella no se vuelve a avisar (de una posterior, sí)
    let _updWait = null;       // temporizador que espera a que se cierre el editor
    let _updBusy = false;
    const _siteVersion = async () => {
      const r = await fetch('./index.html', { cache: 'no-cache' });
      if (!r.ok) return null;
      const m = /js\/pwa\.js\?v=(\d+(?:\.\d+)*)/.exec(await r.text());
      return m ? m[1] : null;
    };
    const _drawUpdateNotice = () => {
      if (_updWait) { clearInterval(_updWait); _updWait = null; }
      if (!_updShown || typeof I18n === 'undefined') return;
      const msgTxt = I18n.t('pwa_updateMsg', { v: _updShown });
      const old = document.getElementById('updateToast');
      if (old) { const s = old.querySelector('.update-toast-msg'); if (s) s.textContent = msgTxt; return; }   // ya hay uno en pantalla: sólo se actualiza el número
      const el = document.createElement('div');
      el.id = 'updateToast';
      el.className = 'update-toast';
      el.setAttribute('role', 'status');
      const msg = document.createElement('span');
      msg.className = 'update-toast-msg';
      msg.textContent = msgTxt;
      const ok = document.createElement('button');
      ok.type = 'button'; ok.className = 'install-btn install-btn-ok'; ok.textContent = I18n.t('pwa_updateNow');
      ok.addEventListener('click', () => { ok.disabled = true; location.reload(); });
      const later = document.createElement('button');
      later.type = 'button'; later.className = 'install-btn install-btn-dismiss'; later.textContent = I18n.t('pwa_updateLater');
      later.addEventListener('click', () => {
        _updDismissed = _updShown; _updShown = null;
        el.classList.remove('visible');
        setTimeout(() => el.remove(), 400);
      });
      el.append(msg, ok, later);
      document.body.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('visible')));
    };
    const _checkUpdateNotice = async () => {
      if (!_pageVer || _updBusy) return;
      _updBusy = true;
      try {
        const latest = await _siteVersion();
        if (!latest || !_verNewer(latest, _pageVer)) return;                 // esta página ya está al día
        if (_updDismissed && !_verNewer(latest, _updDismissed)) return;      // ya se dijo «Más tarde» a esta versión
        _updShown = latest;
        if (_inEditor()) {                                                    // sin interrumpir una edición: se avisa en cuanto se salga del editor
          if (!_updWait) _updWait = setInterval(() => { if (!_inEditor()) _drawUpdateNotice(); }, 1500);
        } else {
          _drawUpdateNotice();
        }
      } catch (_) { /* sin red o respuesta inesperada: no se avisa */ }
      finally { _updBusy = false; }
    };
    navigator.serviceWorker.addEventListener('controllerchange', _checkUpdateNotice);

    navigator.serviceWorker.register(swPath)
      .then(reg => {
        // Si ya hay un SW esperando al cargar, activarlo si es seguro
        _activateWaiting(reg);

        // Cuando se instala una nueva versión durante la sesión
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed') {
              _activateWaiting(reg);
            }
          });
        });

        // Comprobar updates periódicamente (cada 60s)
        setInterval(() => { reg.update().catch(() => {}); }, 60000);

        // v42.94 — librerías pesadas que sólo usa el editor al importar PSD/TIFF (js/vendor/): con la app ya cargada y en reposo, el service worker las baja UNA vez
        // a su caché propia (sobrevive a las actualizaciones), para que importar también funcione sin conexión. Sin red o sin SW activo no hace nada.
        setTimeout(() => {
          try { if (navigator.onLine !== false && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'PRECACHE_OPTIONAL' }); } catch (_) {}
        }, 20000);

        // Al volver al foco: comprobar updates, activar si no editamos
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
            _checkUpdateNotice();   // v42.96: ¿esta página, que lleva tiempo abierta, ya va por detrás de lo que sirve el sitio?
            if (!_inEditor()) {
              setTimeout(() => _activateWaiting(reg), 500);
            }
          }
        });
      })
      .catch(err => console.warn('SW error:', err));
  }

  const DISMISSED_KEY  = 'cx_install_dismissed';
  const INSTALLED_KEY  = 'cx_app_installed';
  let deferredPrompt   = null;

  /* ── Detectar si ya estamos como PWA ── */
  function inApp() {
    return window.matchMedia('(display-mode: fullscreen)').matches
      || window.matchMedia('(display-mode: standalone)').matches
      || !!window.navigator.standalone;
  }

  /* ── Capturar evento de instalación ── */
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.__pwaPrompt = e;
    if (!inApp() && !localStorage.getItem(DISMISSED_KEY)) {
      showInstallBanner();
    }
  });

  /* ── Evento: app instalada con éxito ── */
  window.addEventListener('appinstalled', () => {
    localStorage.setItem(INSTALLED_KEY, '1');
    deferredPrompt = null;
    window.__pwaPrompt = null;
    hideInstallBanner();
    showInstalledToast();
    // Recargar para que el header muestre el botón "Abrir app"
    setTimeout(() => { window.location.reload(); }, 2200);
  });

  /* ══════════════════════════════════════
     BANNER DE INSTALACIÓN
     ══════════════════════════════════════ */
  function showInstallBanner() {
    if (document.getElementById('installBanner')) return;
    const lang = I18n.getLang();
    const msg  = lang === 'en'
      ? 'Install ComXow on your device — works offline and fullscreen'
      : 'Instala ComXow en tu dispositivo — funciona sin conexión y a pantalla completa';
    const installLabel = lang === 'en' ? 'Install' : 'Instalar';
    const laterLabel   = lang === 'en' ? 'Not now' : 'Ahora no';

    const banner = document.createElement('div');
    banner.id = 'installBanner';
    banner.className = 'install-banner';
    banner.innerHTML = `
      <div class="install-banner-icon">📲</div>
      <div class="install-banner-text">
        <img src="logo.svg" alt="Comxow" style="height:18px;width:auto;vertical-align:middle;">${msg}
      </div>
      <div class="install-banner-actions">
        <button class="install-btn install-btn-ok"      id="installBtnOk">${installLabel}</button>
        <button class="install-btn install-btn-dismiss" id="installBtnDismiss">${laterLabel}</button>
      </div>`;
    document.body.appendChild(banner);
    requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add('visible')));

    document.getElementById('installBtnOk').addEventListener('click', () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(choice => {
        // appinstalled event will fire on acceptance and handle the rest
        deferredPrompt = null; window.__pwaPrompt = null;
      });
    });

    document.getElementById('installBtnDismiss').addEventListener('click', () => {
      localStorage.setItem(DISMISSED_KEY, '1');
      hideInstallBanner();
    });
  }

  function hideInstallBanner() {
    const b = document.getElementById('installBanner');
    if (!b) return;
    b.classList.remove('visible');
    setTimeout(() => b.remove(), 400);
  }

  /* ══════════════════════════════════════
     TOAST "APP INSTALADA"
     ══════════════════════════════════════ */
  function showInstalledToast() {
    const lang = I18n.getLang();
    const msg  = lang === 'en'
      ? '✓ Installed! You can now open it from your home screen.'
      : '✓ ¡ComXow instalada! Ya puedes abrirla desde tu pantalla de inicio.';

    const toast = document.createElement('div');
    toast.id = 'installedToast';
    toast.className = 'installed-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);
    requestAnimationFrame(() => requestAnimationFrame(() => toast.classList.add('visible')));
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 500);
    }, 4000);
  }

  /* ══════════════════════════════════════
     iOS Safari: sin beforeinstallprompt
     ══════════════════════════════════════ */
  const isIos    = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

  if (isIos && isSafari && !inApp() && !localStorage.getItem(DISMISSED_KEY)) {
    setTimeout(() => {
      if (document.getElementById('installBanner')) return;
      const lang = I18n.getLang();
      const msg  = lang === 'en'
        ? 'Tap <strong>Share ↑</strong> → <strong>"Add to Home Screen"</strong> to install ComXow'
        : 'Pulsa <strong>Compartir ↑</strong> → <strong>"Añadir a inicio"</strong> para instalar ComXow';

      const banner = document.createElement('div');
      banner.id = 'installBanner';
      banner.className = 'install-banner';
      banner.innerHTML = `
        <div class="install-banner-icon">📲</div>
        <div class="install-banner-text"><img src="logo.svg" alt="Comxow" style="height:18px;width:auto;vertical-align:middle;">${msg}</div>
        <div class="install-banner-actions">
          <button class="install-btn install-btn-dismiss" id="installBtnDismiss">
            ${lang === 'en' ? 'Got it' : 'Entendido'}
          </button>
        </div>`;
      document.body.appendChild(banner);
      requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add('visible')));
      document.getElementById('installBtnDismiss').addEventListener('click', () => {
        localStorage.setItem(DISMISSED_KEY, '1');
        banner.classList.remove('visible');
        setTimeout(() => banner.remove(), 400);
      });
    }, 2500);
  }

})();

/* ============================================================
   v42.27 · Restos de lecturas del reproductor
   El reproductor guarda lo que baja en una base IndexedDB por lectura (cxrs-<id>) y la borra al abandonar la obra (ver
   «CACHÉ DE SESIÓN DEL LECTOR» en reader/reader.js). Si Android mata la página sin avisar, la base queda huérfana: la borra la
   siguiente página de la app al arrancar —esta o el propio lector—. Misma regla que _ssPurgeStale: una lectura está «viva» si su
   página mantiene el Web Lock con el nombre de la base (el navegador lo suelta solo cuando la página desaparece); sin Web Locks,
   cuenta el registro cx_rs_reg con la hora de la última actividad (muerta a las 6 h). Unos segundos tras arrancar, sin competir
   con la carga, y sin tocar la red.
   ============================================================ */
(function () {
  async function purgeReaderSessions() {
    try {
      if (typeof indexedDB === 'undefined') return;
      let reg = {};
      try { reg = JSON.parse(localStorage.getItem('cx_rs_reg') || '{}') || {}; } catch (_) { reg = {}; }
      const names = new Set();
      if (indexedDB.databases) { const l = await indexedDB.databases(); (l || []).forEach(d => { if (d && /^cxrs-/.test(d.name || '')) names.add(d.name); }); }
      Object.keys(reg).forEach(s => names.add('cxrs-' + s));
      if (!names.size) return;
      let held = null;
      try { if (navigator.locks && navigator.locks.query) { const s = await navigator.locks.query(); held = new Set(((s && s.held) || []).map(x => x.name)); } } catch (_) {}
      const now = Date.now();
      let dropped = false;
      names.forEach(n => {
        const sid = n.slice(5);
        const alive = held ? held.has(n) : (now - (reg[sid] || 0) < 6 * 3600e3);
        if (alive) return;
        try { indexedDB.deleteDatabase(n); } catch (_) {}
        if (sid in reg) { delete reg[sid]; dropped = true; }
      });
      if (dropped) { try { localStorage.setItem('cx_rs_reg', JSON.stringify(reg)); } catch (_) {} }
    } catch (_) {}
  }
  window._cxPurgeReaderSessions = purgeReaderSessions;   // también la usan las pruebas
  setTimeout(purgeReaderSessions, 6000);
})();
