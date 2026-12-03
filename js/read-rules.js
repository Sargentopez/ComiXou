/* ============================================================
   read-rules.js (v42.82) — Reglas de la lectura, comunes a la
   vista previa del editor y a los lectores (externo, interno y
   copia sin conexión).

   CxRead · Capas ocultas: no se leen, ni sus textos ni sus
            botones.
   CxLink · Enlaces de los botones: se abren en una ventana
            aparte. Solo si el enlace es sospechoso, descarga un
            archivo o puede ejecutar código se enseña antes el
            destino y se pide confirmación.

   Referencias del criterio de los enlaces:
   · OWASP, «Unvalidated Redirects and Forwards» (avisar,
     enseñar el destino y pedir confirmación)
     https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html
   · Tipos de archivo que Gmail bloquea por peligrosos
     https://support.google.com/mail/answer/6590
   · RFC 6068 (enlaces «mailto:»): solo destinatario, asunto y
     texto; lo demás se descarta
     https://www.rfc-editor.org/rfc/rfc6068
   · Ventana <dialog> nativa: modal; la cierran Escape y el
     botón atrás de Android
     https://developer.mozilla.org/docs/Web/HTML/Reference/Elements/dialog
============================================================ */

window.CxRead = (function () {
  'use strict';
  const isText = l => !!l && (l.type === 'text' || l.type === 'bubble');

  // Las otras capas de un mismo dibujo a mano: la de tinta («representante») y las de relleno, lápiz y acuarela
  // comparten identificador.
  function mates(la, layers) {
    const g = la && (la._drawLayerId || la._uid || la._fillLayerId);
    if (!g || !Array.isArray(layers)) return [];
    return layers.filter(s => s && s !== la && (s._drawLayerId === g || s._uid === g));
  }

  // ¿El botón de esta capa está apagado por estar oculta? En un dibujo a mano el botón vive en la capa
  // representante: sigue activo mientras se vea alguna capa del grupo (cada capa obedece a su propio ojo, v42.76).
  // Una capa visible con opacidad 0 NO está oculta: es un botón invisible y funciona.
  function buttonOff(la, layers) {
    return !!(la && la.hidden) && !mates(la, layers).some(s => !s.hidden);
  }

  // Textos legibles de una hoja. Hasta v42.80 se guardaba también una fila por cada texto de una capa oculta: aquí se
  // quitan. Cada fila se reconoce por su texto y su sitio en la hoja (x, y en %), así que no importa el orden ni que la
  // lista ya venga sin ellas (llamarlo dos veces no cambia nada). Una fila que no case con ninguna capa se conserva.
  function visibleTexts(texts, layers) {
    const rows = texts || [];
    const own = (layers || []).filter(isText);
    const hidden = own.filter(l => l.hidden);
    if (!hidden.length) return rows;
    const same = (t, l) => !!t && t.text === l.text &&
      Math.abs(t.x - (l.x - l.width / 2) * 100) < 0.2 && Math.abs(t.y - (l.y - l.height / 2) * 100) < 0.2;
    const free = own.filter(l => !l.hidden); // capas visibles todavía sin su fila
    return rows.filter(t => {
      const i = free.findIndex(l => same(t, l));
      if (i >= 0) { free.splice(i, 1); return true; }
      return !hidden.some(l => same(t, l));
    });
  }

  // Lo mismo con los botones que se guardan para el lector interno (panel.buttons): uno por capa con botón.
  function visibleButtons(buttons, layers) {
    const list = buttons || [];
    const own = (layers || []).filter(l => l && l._buttonAction);
    if (list.length !== own.length) return list;
    return list.filter((b, i) => !buttonOff(own[i], layers));
  }

  return { mates, buttonOff, visibleTexts, visibleButtons };
})();

window.CxLink = (function () {
  'use strict';

  // Programas, instaladores, guiones y documentos con macros: pueden ejecutar código. La lista de Gmail más los
  // equivalentes de Android, macOS y Linux; sin .com, .js ni .ex, que en una dirección web casi siempre son un
  // dominio o una página normal.
  const EXEC = new Set(('ade adp apk apkm apks aab xapk appx appxbundle msix msixbundle msi msp mst exe scr pif bat cmd ' +
    'ps1 vbs vbe jse wsc wsf wsh hta jar jnlp dll sys cpl msc chm lnk reg diagcab diagcfg diagpkg ins isp lib mde nsh ' +
    'sct shb vxd xll dmg pkg ipa iso img vhd cab deb rpm sh run appimage docm dotm xlsm xltm xlam pptm potm ppam ppsm sldm').split(' '));
  // Archivos que se descargan en vez de verse como una página.
  const FILE = new Set(('zip rar 7z tar gz tgz bz2 tbz2 xz zst lzh arj ace cbz cbr cb7 cbt pdf doc docx dot dotx xls xlsx ' +
    'xlsb ppt pptx pps ppsx odt ods odp odg rtf csv epub mobi azw azw3 torrent ics vcf bin dat psd').split(' '));
  // Acortadores de uso general: esconden a dónde lleva el enlace.
  const SHORT = new Set(['bit.ly', 'bitly.com', 'j.mp', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'v.gd', 'buff.ly',
    'cutt.ly', 'rebrand.ly', 'rb.gy', 'shorturl.at', 't.ly', 'tiny.cc', 'lnkd.in', 's.id', 'shorte.st', 'adf.ly']);

  const T = (key, vars) => (typeof I18n !== 'undefined' ? I18n.t(key, vars) : key);

  // Correos (v42.82). De un «mailto:» solo pasan el destinatario, el asunto y el texto (RFC 6068, §7): el resto
  // (copias ocultas, adjuntos, remitente…) se quita y se avisa. La dirección se vuelve a montar desde cero, así que
  // a la aplicación de correo no le llega nada que no se haya revisado. Nunca se envía solo: lo envía quien lee.
  const MAIL_RE = /^[^\u0000-\u0020\u007f@<>()\[\]\\,;:"/?#]+@(?:[^\u0000-\u0020\u007f@<>()\[\]\\,;:"/?#.]+\.)+[^\u0000-\u0020\u007f@<>()\[\]\\,;:"/?#.]{2,}$/;
  function parseMail(rest, text) {
    const q = rest.indexOf('?');
    // decodificar y dejar el texto bien formado (un medio carácter suelto haría fallar encodeURIComponent)
    const dec = v => { try { return new TextDecoder().decode(new TextEncoder().encode(decodeURIComponent(v))); } catch (_) { return null; } };
    const cut = (v, n) => Array.from(v).slice(0, n).join(''); // sin partir caracteres (emojis)
    const to = [];
    let subject = '', body = '', extra = false, bad = false;
    const addTo = v => {
      if (v == null) { bad = true; return; }
      v.split(',').forEach(a => { a = a.trim(); if (!a) return; if (MAIL_RE.test(a)) to.push(a); else bad = true; });
    };
    addTo(dec(q < 0 ? rest : rest.slice(0, q)));
    (q < 0 ? '' : rest.slice(q + 1).split('#')[0]).split('&').forEach(kv => {
      if (!kv) return;
      const i = kv.indexOf('=');
      const k = (dec(i < 0 ? kv : kv.slice(0, i)) || '').toLowerCase();
      const v = dec(i < 0 ? '' : kv.slice(i + 1));
      if (v == null) bad = true;
      else if (k === 'to') addTo(v);
      else if (k === 'subject') subject = cut(v.replace(/[\u0000-\u001f\u007f]+/g, ' '), 250);
      else if (k === 'body') body = cut(v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ''), 4000);
      else extra = true;
    });
    if (bad || !to.length || to.length > 20) return { why: 'mail', text };
    let url = 'mailto:' + to.map(a => encodeURIComponent(a).replace(/%40/g, '@')).join(',');
    const head = [];
    if (subject) head.push('subject=' + encodeURIComponent(subject));
    if (body) head.push('body=' + encodeURIComponent(body.replace(/\n/g, '\r\n')));
    if (head.length) url += '?' + head.join('&');
    return { mail: { to, extra }, url, text };
  }

  // Texto escrito por el autor → dirección web o de correo. Sin «https://» delante se le pone, como hace la barra del
  // navegador; un correo suelto se toma como «mailto:».
  function parse(raw) {
    let s = String(raw == null ? '' : raw).replace(/[\t\r\n]/g, '').replace(/^[\u0000- ]+|[\u0000- ]+$/g, '');
    if (!s) return { why: 'empty', text: '' };
    const m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
    if (m && m[1].toLowerCase() === 'mailto') return parseMail(s.slice(m[0].length), s);
    // «dominio.com:8080/ruta» no empieza por un esquema: es un dominio con puerto
    const withPort = !!m && m[1].indexOf('.') >= 0 && /^\d+($|[/?#])/.test(s.slice(m[0].length));
    if (!m || withPort) {
      if (MAIL_RE.test(s)) return parseMail(s, s); // un correo suelto
      if (s.slice(0, 2) === '//') s = 'https:' + s;
      else if (/^[/\\.?#]/.test(s)) return { why: 'invalid', text: s };
      else s = 'https://' + s;
    }
    let u;
    try { u = new URL(s); } catch (_) { return { why: 'invalid', text: s }; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { why: 'scheme', scheme: u.protocol.slice(0, -1), text: s };
    const host = u.hostname.replace(/\.$/, '');
    if (!host || (host.indexOf('.') < 0 && host.charAt(0) !== '[')) return { why: 'invalid', text: s };
    return { u, host, text: s };
  }

  const extOf = name => { const m = /\.([a-z0-9]{1,12})$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; };

  function asksDownload(u, path) {
    for (const [k, v] of u.searchParams) {
      const key = k.toLowerCase(), val = v.toLowerCase();
      if ((key === 'download' || key === 'dl') && !/^(0|false|no)$/.test(val)) return true;
      if (key === 'export' && val === 'download') return true;
      if (key === 'response-content-disposition' && val.indexOf('attachment') === 0) return true;
    }
    return /\/releases\/download\/|\/download\/?$/i.test(path);
  }

  function isOwn(host) {
    if (host === 'comxow.com' || /\.comxow\.com$/.test(host) || host === 'sargentopez.github.io') return true;
    return /^https?:$/.test(location.protocol) && host === location.hostname;
  }
  // Nombre «aplanado» para ver imitaciones: sin guiones y con 0→o, 1→l, rn→m, vv→w.
  const flat = host => host.replace(/-/g, '').replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').replace(/vv/g, 'w');

  // Motivos de aviso de una dirección web (lista vacía = se abre sin preguntar).
  function inspect(u, host) {
    const out = [];
    let path = u.pathname;
    try { path = decodeURIComponent(path); } catch (_) {}
    // nombre de archivo en la ruta o dentro de un parámetro (…?file=algo.apk)
    const names = [path.replace(/\/+$/, '').split('/').pop()];
    for (let v of u.searchParams.values()) {
      if (/^https?:\/\//i.test(v)) { try { v = new URL(v).pathname; } catch (_) {} } // dirección dentro de otra: cuenta su archivo, no su dominio
      names.push(v.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop());
    }
    const exts = names.map(extOf);
    const exec = exts.find(e => EXEC.has(e)), file = exts.find(e => FILE.has(e));
    if (exec) out.push({ code: 'exec', ext: exec });
    else if (file) out.push({ code: 'file', ext: file });
    else if (asksDownload(u, path)) out.push({ code: 'download' });
    // señales de engaño
    if (u.protocol === 'http:') out.push({ code: 'http' });
    if (u.username || u.password) out.push({ code: 'userinfo' });
    if (host.charAt(0) === '[' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) out.push({ code: 'ip' });
    else {
      const labels = host.split('.');
      if (labels.some(l => l.indexOf('xn--') === 0)) out.push({ code: 'idn' });
      if (!isOwn(host) && /com[il]?xo[wu]/.test(flat(host))) out.push({ code: 'lookalike' });
      if (labels.some((l, i) => l === 'com' && i > 0 && i < labels.length - 2)) out.push({ code: 'disguise' }); // banco.com.otra.web
      if (/^(zip|mov)$/.test(labels[labels.length - 1])) out.push({ code: 'filetld' });
      if (SHORT.has(host.replace(/^www\./, ''))) out.push({ code: 'short' });
    }
    if (u.port) out.push({ code: 'port' });
    return out;
  }

  // → { action: 'open' | 'confirm' | 'block', kind, reasons: [{code, ext?, scheme?}], url, host, input, mail? }
  function analyze(raw) {
    const p = parse(raw);
    if (p.mail) {
      const reasons = p.mail.extra ? [{ code: 'mailextra' }] : [];
      return { action: reasons.length ? 'confirm' : 'open', kind: reasons.length ? 'mail' : 'ok', reasons, url: p.url,
        host: p.mail.to.join(', '), input: p.text, mail: true };
    }
    if (!p.u) return { action: 'block', kind: 'blocked', reasons: [{ code: p.why, scheme: p.scheme }], url: p.text, host: '', input: p.text };
    const reasons = inspect(p.u, p.host);
    const first = reasons.length ? reasons[0].code : '';
    const kind = !first ? 'ok' : first === 'exec' ? 'exec' : (first === 'file' || first === 'download') ? 'download' : 'suspicious';
    return { action: first ? 'confirm' : 'open', kind, reasons, url: p.u.href, host: p.u.host, input: p.text };
  }

  const reasonText = r => T('link_why_' + r.code, { ext: r.ext || '', scheme: r.scheme || '' });
  const titleText = a => T(a.action === 'block' ? 'link_blockedTitle' : a.kind === 'exec' ? 'link_execTitle'
    : a.kind === 'download' ? 'link_downloadTitle' : a.kind === 'mail' ? 'link_mailTitle' : 'link_suspTitle');
  const readable = url => { try { return decodeURIComponent(url); } catch (_) { return url; } }; // asunto y texto legibles

  // Siempre en una ventana aparte (pestaña nueva; en la app instalada, la ventana de navegador que se abre encima):
  // la lectura se queda donde estaba.
  // Un correo en móvil se abre «en la misma ventana»: el sistema lanza la aplicación de correo y la página no se
  // abandona (con una ventana nueva quedaría una pestaña en blanco). La marca _cxMailAt evita que el editor pregunte
  // «¿salir de la página?» por ello. En ordenador, ventana nueva: el correo puede ser una web (Gmail).
  const go = url => {
    if (/^mailto:/i.test(url) && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      window._cxMailAt = Date.now();
      const a = document.createElement('a');
      a.href = url;
      a.addEventListener('click', e => e.stopPropagation()); // este clic no es de nadie más
      document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    window.open(url, '_blank', 'noopener');
  };

  function addStyle() {
    if (document.getElementById('cxLinkStyle')) return;
    const s = document.createElement('style');
    s.id = 'cxLinkStyle';
    s.textContent =
      '.cx-link-dlg{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(360px,calc(100vw - 32px));height:fit-content;' +
      'max-height:calc(100vh - 32px);overflow:auto;padding:20px 18px 16px;border:2px solid #1A1A1A;border-radius:14px;background:#FFF;' +
      'color:#1A1A1A;font-family:Nunito,system-ui,sans-serif;text-align:left;box-shadow:0 12px 40px rgba(0,0,0,.45)}' +
      '.cx-link-dlg::backdrop{background:rgba(0,0,0,.65)}' +
      '.cx-link-title{margin:0 0 10px;font:800 1.08rem/1.25 Nunito,system-ui,sans-serif;color:#1A1A1A;text-align:left}' +
      '.cx-link-host{margin:0 0 6px;font-size:1.15rem;font-weight:800;line-height:1.25;overflow-wrap:anywhere}' +
      '.cx-link-url{margin:0 0 12px;padding:6px 8px;max-height:5.6em;overflow:auto;border-radius:8px;background:#F1F1F1;' +
      'font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere;-webkit-user-select:text;user-select:text;touch-action:pan-y}' +
      '.cx-link-why{margin:0 0 12px;padding:0 0 0 20px;font-size:.92rem;line-height:1.35;list-style:disc}' +
      '.cx-link-why li{margin:0 0 4px;list-style:disc}' +
      '.cx-link-note{margin:0 0 14px;font-size:.85rem;line-height:1.35;color:#555}' +
      '.cx-link-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px}' +
      '.cx-link-btn{min-height:44px;padding:8px 18px;border:2px solid #1A1A1A;border-radius:999px;background:#FFF;color:#1A1A1A;' +
      'font:800 .94rem Nunito,system-ui,sans-serif;cursor:pointer;touch-action:manipulation}' +
      '.cx-link-primary{background:#FFE135}';
    document.head.appendChild(s);
  }

  let current = null;
  function show(a) {
    if (current) return;
    const short = s => (s.length > 400 ? s.slice(0, 400) + '…' : s);
    const shown = a.mail ? readable(a.url) : a.url;
    if (typeof HTMLDialogElement !== 'function') { // navegador sin <dialog>: el aviso del propio navegador
      const msg = [titleText(a), short(shown)].concat(a.reasons.map(reasonText)).join('\n\n');
      if (a.action !== 'confirm') window.alert(msg); else if (window.confirm(msg)) go(a.url);
      return;
    }
    addStyle();
    const el = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text; // nunca innerHTML: la dirección la escribe el autor
      return e;
    };
    const d = el('dialog', 'cx-link-dlg');
    d.setAttribute('aria-labelledby', 'cxLinkTitle');
    const h = el('h2', 'cx-link-title', titleText(a));
    h.id = 'cxLinkTitle';
    d.appendChild(h);
    if (a.host) d.appendChild(el('p', 'cx-link-host', a.host));
    if (a.url) d.appendChild(el('p', 'cx-link-url', short(shown)));
    const why = el('ul', 'cx-link-why');
    a.reasons.forEach(r => why.appendChild(el('li', '', reasonText(r))));
    d.appendChild(why);
    if (a.action === 'confirm') d.appendChild(el('p', 'cx-link-note', T('link_trust')));
    const row = el('div', 'cx-link-actions');
    d.appendChild(row);

    // El mismo toque que abre esta ventana puede llegarle después como clic («clic fantasma»): un botón (o el fondo)
    // solo actúa si la pulsación empezó sobre él con la ventana ya abierta, o si viene del teclado (detail 0).
    const pressed = new WeakSet();
    d.addEventListener('pointerdown', e => pressed.add(e.target), true);
    // Tampoco debe quitar el foco al botón seguro: el «mousedown» que el navegador fabrica tras un toque llega aquí sin
    // su pulsación y, si no se anula, mueve el foco.
    d.addEventListener('mousedown', e => { if (!pressed.has(e.target)) e.preventDefault(); });
    const button = (text, cls, fn) => {
      const b = el('button', 'cx-link-btn' + cls, text);
      b.type = 'button';
      b.addEventListener('click', e => { if (e.detail === 0 || pressed.has(b)) fn(); });
      row.appendChild(b);
      return b;
    };
    const safe = button(T(a.action === 'confirm' ? 'link_cancel' : 'link_close'), ' cx-link-primary', () => d.close());
    safe.autofocus = true;
    if (a.action === 'confirm') button(T(a.mail ? 'link_openMail' : 'link_open'), ' cx-link-go', () => { d.close(); go(a.url); });
    d.addEventListener('click', e => { // toque en el fondo: cancelar
      if (e.target !== d || !pressed.has(d)) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
    // Nada de lo que pase en la ventana llega al lector ni al editor que hay debajo (toques, rueda, teclas).
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'wheel',
      'touchstart', 'touchmove', 'touchend', 'keydown', 'keyup'].forEach(n => {
      d.addEventListener(n, e => e.stopPropagation(), { passive: true });
    });
    d.addEventListener('close', () => { d.remove(); if (current === d) current = null; });
    document.body.appendChild(d);
    current = d;
    d.showModal();
  }

  // Pulsación en un botón de autor de tipo enlace.
  function open(raw) {
    const a = analyze(raw);
    if (a.action === 'open') go(a.url); else show(a);
    return a;
  }

  return { analyze, open, reasonText };
})();
