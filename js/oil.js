/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/* ============================================================
   oil.js — MOTOR DE PINTURA AL ÓLEO (v43.18)

   Módulo INDEPENDIENTE del editor (no toca el DOM, no sabe nada de capas ni de historial): recibe una «superficie»
   de píxeles RGBA y pinta en ella con un pincel de cerdas que se carga de color, lo gasta y arrastra la pintura húmeda.
   El editor (js/editor.js) lo usa para la capa de dibujo a mano «óleo»; aquí solo vive la física del pincel.
   Es código PROPIO (no incluye código de terceros). Las ideas de partida están citadas en la cabecera de js/editor.js y de index.html.

   MODELO DEL PINCEL (inspirado en los «pinceles de mezcla» estándar de la industria: Mixer Brush de Photoshop con sus
   parámetros Load/Wet/Mix, «smudge» de Krita y de MyPaint, y el modelo de dos capas de pintura —depósito + pintura
   recogida— de la bibliografía de pintura digital):
   · El pincel es un racimo de CERDAS (manchas blandas repartidas en espiral áurea con algo de azar). Cada cerda tiene
     su propia carga, su propio gasto y su propio color recogido: de ahí salen las vetas de un pincel de verdad.
   · CARGA (fresca): al rellenar, cada cerda recibe el color y una cantidad de pintura (con variaciones). Se gasta con la
     DISTANCIA recorrida y, al agotarse, el trazo pierde opacidad cerda a cerda (unas se secan antes que otras →
     pincel seco con vetas). «Carga» = cuántos diámetros de pincel dura la pintura de un trazo; con Carga 100 no se agota NUNCA durante el trazo.
     El editor recarga el pincel solo al empezar cada trazo (equivale a recargarlo al levantarlo). PINCEL SECO (dry): el pincel sin pintura fresca;
     solo recoge y arrastra la que ya hay en la capa.
   · PUNTA FINA: el trazo NACE EN PUNTA, como el de un pincel redondo de punta fina. El ancho relativo f (0…1 del «Grosor») crece con la distancia recorrida desde el
     inicio del trazo: f = sen(π/2 · distancia / (TIPL · tamaño)), o sea hasta TIPL diámetros de pincel, con una curva de seno (nace en punta, se ensancha deprisa y se
     redondea hasta el ancho completo, sin ángulos). Para hacer ese ancho el pincel se CIERRA, como el de verdad cuando se apoya solo la punta: todas las cerdas se
     juntan (posiciones y radios a escala f; cada punto sigue cubierto por las mismas cerdas, así que la opacidad no cambia). Cuando la escala dejaría las cerdas más
     finas que RMIN (≈ 1 px: la línea saldría a puntos) se quedan en ese mínimo y se dejan fuera las de la periferia (tocan las N·(f/fm)² del centro: la espiral áurea las
     ordena de dentro a fuera, y cada cerda conserva su sitio, así que la punta también lleva las vetas). Es la misma idea que el «Fade» del control de tamaño de
     Photoshop («Dinámica de forma») y el sensor «Fade» de Krita (el tamaño depende de la distancia recorrida desde el comienzo del trazo, proporcional al tamaño del
     pincel); el mecanismo (qué cerdas tocan y con qué radio) es propio.
   · PUNTA IRREGULAR (v43.18): la punta fina no sale igual en cada pincelada, como en un pincel de verdad. La longitud de la punta y la curva de su perfil cambian de una pincelada a otra
     (±40 %), el ancho de cada cerda ondula un poco según su ángulo y la distancia recorrida (el borde no es un seno perfecto) y la punta se DESHILACHA en 2 o 3 HEBRAS: las cerdas se
     reparten en franjas paralelas al trazo y cada franja se aparta unos píxeles de la línea central al nacer; esa separación vuelve a cero a medida que el pincel se abre (baja como
     (1 − s)^β), así que de lejos se lee UNA punta y de cerca 2 o 3, con rayas de papel entre ellas. La hebra central va algo por detrás y cada hebra algo adelantada o atrasada al azar:
     los extremos no quedan alineados y no sobresale ninguna «aguja»; el frente es una curva con huecos. Hacia dónde se abren las hebras lo da la dirección del trazo en sus primeros píxeles.
     Cada pincelada sale distinta (semilla del pincel + contador de pinceladas: misma semilla y mismas pinceladas, mismo resultado). Es la idea de la «Dinámica de forma» de Photoshop
     (fluctuaciones aleatorias del tamaño) y de los pinceles de cerdas de Krita (el motor «Bristle» también deshilacha el pincel); el mecanismo (hebras en franjas, recorte del frente) es propio.
     create({tip:false}) la apaga y deja la punta fina de siempre; con tip:false el resultado es idéntico bit a bit al de la 43.17.
   · PRESIÓN (lápiz de tableta): el ancho también sigue la presión del lápiz: f = presión × punta fina. Cada punto del trazo puede llevar una presión 0…1 (strokePoly)
     y el ancho es lineal con ella, con un mínimo PMIN, como el «Pen Pressure» del tamaño de Photoshop (con su diámetro mínimo) y el sensor «Pressure» de Krita.
     «Grosor» = el ancho con la presión máxima. La presión se suaviza a lo largo de la distancia (PSM · tamaño del pincel; los lápices la dan a saltos y con ruido) y se
     MULTIPLICA con la punta fina, que es como combina Krita varios sensores del tamaño por defecto. Sin presión (dedo, ratón) vale 1 y no cambia nada.
   · PINTURA RECOGIDA (arrastre): cada cerda recoge la pintura que ya hay bajo ella en la capa y la suelta más adelante
     (arrastra la pintura anterior). Este mecanismo NO depende de la carga: un pincel seco sigue mezclando y arrastrando
     los colores ya pintados con la misma fuerza. «Arrastre» = cuánto recoge y cuánto arrastra.
     Como en las herramientas de dedo estándar (smudge de Krita y MyPaint, Smudge de Photoshop), la cerda EMPIEZA el trazo ya cargada
     con lo que toca (no vacía: si empezara vacía, lo primero que haría es limpiar el punto de partida) y lo va soltando según una
     LONGITUD DE ARRASTRE que crece con «Arrastre» (más arrastre = estela más larga, siempre). El color y la mezcla siguen el ritmo de siempre.
   · NÚCLEO: arrastrar pintura es como extender un exceso de pintura; no retira la pintura del sitio donde se puso. Cada
     píxel conserva como mínimo CORE (97 %) de la opacidad que tenía al EMPEZAR el trazo (se recuerda por baldosas de
     TS×TS px la primera vez que el trazo las toca): el punto de partida no se aclara ni se vacía, aunque la estela se lleve pintura.
   · Una cerda cargada que pasa sobre otra pintura se «ensucia» un poco con ella (el color que deposita se tiñe del
     que lleva recogido), como el pincel húmedo sobre húmedo del óleo.
   · MEZCLA DE COLOR tipo pigmento (no media de RGB: azul + amarillo da verde, no gris): Kubelka–Munk en tres bandas
     (Kubelka y Munk, 1931; la misma teoría de la pintura que usan Curtis et al. 1997 para la acuarela digital),
     con dos refinamientos baratos: un solape entre bandas (los pigmentos reales reflejan en un espectro ancho, no en
     tres líneas: cada banda es una media ponderada de R, G y B; es lo que da los verdes y violetas vivos) y el peso de
     cada color proporcional a su luminosidad (aproxima su poder de tinte). La matriz de solape se ajustó contra la mezcla
     espectral de 38 bandas de spectral.js (MIT, R. van Wijnen) usada SOLO como referencia en las pruebas (error de color
     medio ΔE76 ≈ 1,8 en 2 450 mezclas); no se incluye ni se ejecuta aquí. (Mixbox, de licencia no comercial, NO se usa.)

   SUPERFICIE — objeto { w, h, read(x,y,w,h) → {data: Uint8ClampedArray RGBA sin premultiplicar},
                         write(win) , block(x,y,w,h) → Uint8Array|null (1 = no se puede pintar: p. ej. tinta sólida) }.
   En el editor es un lienzo 2D (getImageData/putImageData de la ventana tocada); en las pruebas es un array en memoria.

   API (window.OilPaint):
     create({size, opacity, load, drag, seed, tip}) → pincel   (tip: sin indicar = punta irregular · false = la punta fina de siempre · {…} = cambia valores de TV, para pruebas)
     OilPaint.tip = false          apaga la punta irregular en los pinceles que se creen después (pruebas)
     pincel.refill(r,g,b)        rellena de color (carga completa, sin pintura recogida)
     pincel.dry()                pincel SECO: sin pintura fresca (solo arrastra y mezcla la de la capa)
     pincel.setSize(px) · setParams({opacity,load,drag}) · level() → 0…1 carga que queda · color → [r,g,b]
     pincel.stroke(surf, x0,y0, x1,y1, first[, p0,p1]) → {x,y,w,h}|null   un trozo del trazo (first = true en el primer punto; p0,p1 = presión 0…1, opcional)
     pincel.strokePoly(surf, [x0,y0,x1,y1,…], first[, [p0,p1,…]]) → {x,y,w,h}|null   varios tramos seguidos con una sola lectura/escritura
                                 (las presiones, si se dan, son una por punto; sin ellas = presión máxima, como con el dedo o el ratón)
     pincel.endStroke(descartar) fin del trazo (suelta la pintura recogida; la carga fresca se conserva). descartar = true: el trazo se revierte
                                 (lo pintado lo deshace quien llama) y la carga vuelve a la que había al empezarlo
     makeMemSurface(w,h)         superficie en memoria (pruebas)
   ============================================================ */
(function (root) {
  'use strict';

  // ---------- tablas de color ----------
  // Bandas de reflectancia = U · (RGB lineal). Cada fila de U suma 1 (la banda es una media ponderada de los tres canales);
  // V es su inversa (de bandas a RGB lineal). Valores ajustados contra spectral.js (ver la cabecera).
  var U00 = 0.896234, U01 = 0.095785, U02 = 0.007981;
  var U10 = 0.011176, U11 = 0.948511, U12 = 0.040312;
  var U20 = 0.018179, U21 = 0.031789, U22 = 0.950032;
  var V00 = 1.117278, V01 = -0.112674, V02 = -0.004604;
  var V10 = -0.012274, V11 = 1.057023, V12 = -0.044749;
  var V20 = -0.020968, V21 = -0.033213, V22 = 1.054181;
  var EPS = 0.0001;          // reflectancia mínima por banda (así el negro puro sigue siendo negro)
  var TSB = 0.002;           // suelo del peso por luminosidad (el negro puro no pesa cero)
  var LOSS = 0.25;           // fracción del arrastre que RETIRA pintura donde la cerda lleva menos que la que hay
  var CORE = 0.97;           // NÚCLEO: el arrastre nunca deja un píxel por debajo de esta fracción de la opacidad que tenía al empezar el trazo
  var TS = 32;               // lado (px) de las baldosas con las que se recuerda la opacidad de antes del trazo
  var LC0 = 0.15, LC1 = 0.50, LCP = 0.8;   // longitud de arrastre (en diámetros de pincel) = LC0 + LC1·Arrastre^LCP (Arrastre 0…1)
  var TIPL = 1.6;            // PUNTA FINA: diámetros de pincel que recorre el trazo hasta llegar al ancho completo
  var RMIN = 0.95;           // radio mínimo (px) de una cerda al cerrar el pincel (punta fina / poca presión): una línea continua, nunca puntos sueltos
  var PMIN = 0.05;           // PRESIÓN: valor mínimo que cuenta (igual que en el resto de herramientas del editor: nunca desaparece del todo)
  var PSM = 0.10, PSL = 1.5; // suavizado de la presión a lo largo de la distancia: PSM · tamaño de pincel (mínimo PSL px)
  // PUNTA IRREGULAR (v43.18; opción «C», elegida por el autor mirando hojas de pruebas). Todo va en fracciones del tamaño o del radio del pincel: vale para cualquier tamaño.
  var TV = {
    lvar: 0.40,                // la longitud de la punta cambia ±40 % de una pincelada a otra
    gam0: 0.80, gvar: 0.15,    // curva de la punta: sen(π/2 · t^γ), γ entre 0,65 y 0,95 (γ < 1 = frente más redondeado que el seno)
    aang: 0.05, apul: 0.08,    // ondulación del ancho de cada cerda según su ángulo (5 %) y pulsación de todo el ancho (8 %); valen 0 al nacer y al llegar al ancho completo
    kmin: 2, kmax: 3,          // hebras por pincelada: 2 o 3
    off: 0.40, beta: 2.0,      // separación máxima de las hebras (fracción del radio) y cómo baja al abrirse el pincel: (1 − s)^β
    ramp: 0.14,                // las hebras se abren a lo largo de ramp · longitud de la punta, desde que se conoce la dirección del trazo
    ctr: 0.15,                 // anchura de la franja central (fracción del radio), solo con 3 hebras
    k0: 0.85, k1: 0.40,        // cada hebra se aparta k0 + k1 · azar veces la separación
    k2m: 0.75, k3m: 1.6,       // con 2 hebras hay una sola raya y se abre del todo (×0,75); con 3 hay dos y las laterales se apartan más (×1,6)
    cb: 0.08, ax: 0.15,        // recorte de la «hebra de la punta»: la franja central va cb por detrás y cada hebra se adelanta o se atrasa hasta ax (fracciones del radio)
    dmMin: 1.0, dmFrac: 0.03   // la dirección del trazo es la del primer toque que se aleja del inicio max(dmMin px, dmFrac · tamaño)
  };
  var TVA = [0.22, 0.38, 0.40], TVM = [2, 4, 6], TVR = [2, 3, 4], TVLA = [0.6, 0.25, 0.12], TVLR = [0.6, 0.25, 0.18];   // las 3 ondas del ancho: amplitud relativa, nº de ondas alrededor del pincel (mínimo y reparto al azar) y longitud de onda (× tamaño: mínima y reparto)
  var S2L = new Float32Array(256);
  var L2S = new Uint8Array(4097);
  (function () {
    var i, v;
    for (i = 0; i < 256; i++) { v = i / 255; S2L[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    for (i = 0; i <= 4096; i++) { v = i / 4096; L2S[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  })();

  // Núcleo de una cerda: 1 en el centro y caída suave hasta el borde. Se indexa con d²/ρ² (0…255).
  var KW = new Float32Array(257);
  (function () {
    for (var i = 0; i < 256; i++) {
      var q = Math.sqrt((i + 0.5) / 256), u = (q - 0.50) / 0.50;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      KW[i] = 1 - u * u * (3 - 2 * u);
    }
  })();

  // Ruido para redondear al azar (evita que los depósitos pequeños se pierdan al pasar a 8 bits).
  var DN = new Float32Array(2048);
  (function () { var a = 2463534242; for (var i = 0; i < 2048; i++) { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; DN[i] = a / 4294967296; } })();
  var _dn = 0;

  function xorshift(seed) {
    var a = (seed >>> 0) || 2463534242;
    return function () { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // Configuración de la punta irregular: true → la de serie (TV); un objeto → la de serie con esos valores cambiados; false → ninguna (punta fina de siempre)
  function tipCfg(t) {
    if (!t) return null;
    if (typeof t !== 'object') return TV;
    var c = {}, k;
    for (k in TV) c[k] = TV[k];
    for (k in t) if (typeof t[k] === 'number' && isFinite(t[k])) c[k] = t[k];
    return c;
  }

  // ---------- mezcla de pigmentos ----------
  // «Pigmento» = [ks_0, ks_1, ks_2, peso] (K/S por banda y peso = luminosidad lineal + TSB).
  function pigOf(r, g, b, o, off) {
    var lr = S2L[r | 0], lg = S2L[g | 0], lb = S2L[b | 0];
    var b0 = U00 * lr + U01 * lg + U02 * lb, b1 = U10 * lr + U11 * lg + U12 * lb, b2 = U20 * lr + U21 * lg + U22 * lb;
    b0 = b0 < EPS ? EPS : b0 > 1 ? 1 : b0; b1 = b1 < EPS ? EPS : b1 > 1 ? 1 : b1; b2 = b2 < EPS ? EPS : b2 > 1 ? 1 : b2;
    o[off] = (1 - b0) * (1 - b0) / (2 * b0);
    o[off + 1] = (1 - b1) * (1 - b1) / (2 * b1);
    o[off + 2] = (1 - b2) * (1 - b2) / (2 * b2);
    o[off + 3] = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb + TSB;
  }
  var MX = new Float32Array(3);      // salida de mixPix
  var _pa = new Float32Array(4), _pb = new Float32Array(4);
  // Mezcla el píxel (r,g,b) con el pigmento ks[o..o+3] que entra con peso t (0…1). Resultado en MX (bytes).
  function mixPix(r, g, b, ks, o, t) {
    var lr = S2L[(r + 0.5) | 0], lg = S2L[(g + 0.5) | 0], lb = S2L[(b + 0.5) | 0];
    var b0 = U00 * lr + U01 * lg + U02 * lb, b1 = U10 * lr + U11 * lg + U12 * lb, b2 = U20 * lr + U21 * lg + U22 * lb;
    b0 = b0 < EPS ? EPS : b0 > 1 ? 1 : b0; b1 = b1 < EPS ? EPS : b1 > 1 ? 1 : b1; b2 = b2 < EPS ? EPS : b2 > 1 ? 1 : b2;
    var A = (1 - t) * (0.2126 * lr + 0.7152 * lg + 0.0722 * lb + TSB), B = t * ks[o + 3], s = A + B;
    var ia = A / s, ib = B / s;
    var q0 = ia * (1 - b0) * (1 - b0) / (2 * b0) + ib * ks[o];
    var q1 = ia * (1 - b1) * (1 - b1) / (2 * b1) + ib * ks[o + 1];
    var q2 = ia * (1 - b2) * (1 - b2) / (2 * b2) + ib * ks[o + 2];
    var R0 = 1 + q0 - Math.sqrt(q0 * q0 + 2 * q0), R1 = 1 + q1 - Math.sqrt(q1 * q1 + 2 * q1), R2 = 1 + q2 - Math.sqrt(q2 * q2 + 2 * q2), x;
    x = V00 * R0 + V01 * R1 + V02 * R2; MX[0] = L2S[(x <= 0 ? 0 : x >= 1 ? 4096 : x * 4096 + 0.5) | 0];
    x = V10 * R0 + V11 * R1 + V12 * R2; MX[1] = L2S[(x <= 0 ? 0 : x >= 1 ? 4096 : x * 4096 + 0.5) | 0];
    x = V20 * R0 + V21 * R1 + V22 * R2; MX[2] = L2S[(x <= 0 ? 0 : x >= 1 ? 4096 : x * 4096 + 0.5) | 0];
  }
  // Mezcla de dos colores sueltos (r1,g1,b1)·(1−t) + (r2,g2,b2)·t → MX
  function mixRGB(r1, g1, b1, r2, g2, b2, t) {
    if (t <= 0) { MX[0] = r1; MX[1] = g1; MX[2] = b1; return MX; }
    if (t >= 1) { MX[0] = r2; MX[1] = g2; MX[2] = b2; return MX; }
    pigOf(r2, g2, b2, _pb, 0);
    mixPix(r1 < 0 ? 0 : r1 > 255 ? 255 : (r1 + 0.5) | 0, g1 < 0 ? 0 : g1 > 255 ? 255 : (g1 + 0.5) | 0, b1 < 0 ? 0 : b1 > 255 ? 255 : (b1 + 0.5) | 0, _pb, 0, t);
    return MX;
  }

  // ---------- el pincel ----------
  function Brush(o, tip) {
    o = o || {};
    this.tv = TIPL > 0 ? tipCfg(tip) : null;   // punta irregular: sus valores (null = la punta fina de siempre; sin punta fina, TIPL = 0, tampoco hay punta irregular)
    this._stk = 0; this._stk0 = 0;  // pinceladas empezadas (con la semilla reparte la forma de la punta de cada una) y su valor al empezar la actual (un trazo descartado lo restituye)
    this._tvEnd = 0;                // distancia (px) desde el inicio hasta la que manda la punta irregular en la pincelada actual
    this.size = Math.max(2, +o.size || 24);
    this.seed = (o.seed | 0) || 1234567;
    this.opacity = clamp(o.opacity == null ? 0.9 : +o.opacity, 0.02, 1);
    this.load = clamp(o.load == null ? 55 : +o.load, 0, 100);
    this.drag = clamp(o.drag == null ? 50 : +o.drag, 0, 100);
    this.color = [0, 0, 0];
    this._frac = 0;                 // carga media que queda (para conservarla si se cambia el tamaño)
    this._td = 0;                   // distancia recorrida desde el inicio del trazo (px), para la punta fina
    this._tn = 0; this._tsc = 1; this._tg = 1;   // toque actual: cerdas que tocan, escala de sus posiciones y de sus radios (punta fina + presión)
    this._ps = 1;                   // presión suavizada (PMIN…1) del toque anterior
    this._rem = 0;                  // distancia recorrida desde el último toque
    this._dab = 0;
    this._build();
    this._derive();
  }

  Brush.prototype._build = function () {
    var D = this.size, R = D / 2, N = clamp(Math.round(1.4 * D), 12, 400), i;
    var area = Math.PI * R * R, pitch = Math.sqrt(area / N), rho0 = Math.max(0.9, pitch * 0.72);
    var rnd = xorshift(this.seed);
    this.N = N; this.rho0 = rho0;
    this.ox = new Float32Array(N); this.oy = new Float32Array(N); this.rho = new Float32Array(N);
    this.cap = new Float32Array(N); this.rate = new Float32Array(N); this.shade = new Float32Array(N);
    this.m = new Float32Array(N);                       // carga fresca actual
    this._m0 = new Float32Array(N); this._m0ok = false; // copia de la carga al empezar el trazo (para devolverla si se descarta)
    this._tiles = null;                                 // opacidad de la superficie antes del trazo, por baldosas (para el núcleo)
    this.ck = new Float32Array(N);                      // cantidad de pintura recogida para ARRASTRAR (0…1)
    this.ct = new Float32Array(N);                      // cantidad que tiñe lo que deposita la cerda (sube despacio, hasta el valor de arrastre)
    this.ci = new Uint8Array(N);                        // 1 = la cerda ya salió «cargada» de la pintura que tocó al empezar el trazo
    this.cc = new Float32Array(N * 3);                  // color de la pintura recogida
    this.ks = new Float32Array(N * 4);                  // pigmento del color de la cerda (con su matiz)
    this.cr = new Float32Array(N * 3);                  // color de la cerda (con su matiz)
    var rmax = 0;
    for (i = 0; i < N; i++) {
      var rr = Math.max(0, R - rho0) * Math.sqrt((i + 0.5) / N), th = i * 2.39996323 + (rnd() - 0.5) * 0.5;
      var jr = (rnd() - 0.5) * pitch * 0.5, jt = rnd() * 6.2831853;
      this.ox[i] = rr * Math.cos(th) + jr * Math.cos(jt);
      this.oy[i] = rr * Math.sin(th) + jr * Math.sin(jt);
      this.rho[i] = rho0 * (0.8 + 0.4 * rnd());
      this.cap[i] = 0.65 + 0.35 * rnd();
      this.rate[i] = 0.55 + 0.9 * rnd();
      this.shade[i] = rnd() * 2 - 1;
      var e = Math.sqrt(this.ox[i] * this.ox[i] + this.oy[i] * this.oy[i]) + this.rho[i];
      if (e > rmax) rmax = e;
    }
    this.extent = rmax + 2;
    this._capSum = 0; for (i = 0; i < N; i++) this._capSum += this.cap[i];
    if (this.tv) {                                      // punta irregular: tablas por cerda y por pincelada (se reutilizan; no se reserva memoria al pintar)
      this._tvAng = new Float32Array(N);                // ángulo de cada cerda alrededor del centro del pincel
      for (i = 0; i < N; i++) this._tvAng[i] = Math.atan2(this.oy[i], this.ox[i]);
      this._ki = new Float32Array(N); this._ri = new Float32Array(N); this._kx = new Float32Array(N); this._ky = new Float32Array(N);   // escala de la posición, escala del radio y desplazamiento (px) de cada cerda
      this._tvC = new Uint8Array(N);                    // hebra a la que pertenece cada cerda
      this._tvS = new Float32Array(129);                // perfil de la punta de esta pincelada
      this._tvW = new Float32Array(12);                 // sus 3 ondas: amplitud, nº de ondas, frecuencia, fase
      this._tvH = { kap: new Float32Array(4), ex: new Float32Array(4), ey: new Float32Array(4), axr: new Float32Array(4) };   // por hebra: separación relativa, desplazamiento (px) y adelanto relativo
      this._tvHX = new Float32Array(3); this._tvHY = new Float32Array(3);   // desplazamiento de cada hebra en el toque actual
    }
  };

  // Valores que dependen de los parámetros y del tamaño.
  Brush.prototype._derive = function () {
    var rho0 = this.rho0, s = Math.max(1, 0.6 * rho0), j, neff = 0;
    this.spacing = s; this.rmin = Math.max(RMIN, 0.7 * s);   // radio mínimo de una cerda al cerrar el pincel: con toques más separados que su diámetro la línea saldría a puntos
    this.gm = Math.min(1, this.rmin / rho0);                  // escala mínima de las cerdas (rmin respecto de su radio normal)
    this._pk = 1 - Math.exp(-s / Math.max(PSL, PSM * this.size));   // peso de cada toque en el suavizado de la presión
    for (j = -40; j <= 40; j++) { var q = Math.abs(j) * s / rho0; if (q < 1) neff += KW[Math.min(255, (q * q * 256) | 0)]; }
    this.neff = Math.max(1, neff);
    var d01 = this.drag / 100;
    this.P = 1 - Math.pow(1 - 0.65 * d01, 1 / this.neff);      // recogida por toque
    this.SM = 1 - Math.pow(1 - 0.80 * d01, 1 / this.neff);     // arrastre por toque
    this.P2 = 1 - (1 - this.P) * (1 - this.P);                  // la recogida y el arrastre se hacen en uno de cada dos toques
    this.PD2 = 1 - Math.exp(-2 * this.spacing / (this.size * (LC0 + LC1 * Math.pow(d01, LCP))));   // pérdida de lo que lleva cuando hay menos pintura debajo: longitud de arrastre (cada dos toques)
    this.SM2 = 1 - (1 - this.SM) * (1 - this.SM);               // (cada cerda alterna) con el doble de fuerza: mitad de coste
    this.contam = 0.9 * d01;
    var ld = this.load / 100;                                    // diámetros de pincel que dura la pintura de un trazo (Infinity con Carga 100: no se agota nunca;
    this.loadLen = ld >= 1 ? Infinity : 1.5 * Math.pow(20, ld) / (ld <= 0.9 ? 1 : 1 - (ld - 0.9) / 0.1);   // de 90 a 100 crece sin saltos hasta infinito)
    var aT = Math.min(0.99, this.opacity);
    this.aDab = 1 - Math.pow(1 - aT, 1 / this.neff);
    // Pincel cerrado (punta fina / poca presión): cuanto menor es el radio de las cerdas, menos toques se solapan a lo largo del trazo; para que la opacidad no dependa del ancho
    // cada toque deposita más (la misma cuenta que arriba con los toques que de verdad se solapan a ese radio). Tabla de 17 escalas, de gm a 1.
    this._adT = new Float32Array(17);
    for (var kk = 0; kk <= 16; kk++) {
      var rr = Math.max((this.gm + (1 - this.gm) * kk / 16) * rho0, this.rmin), ne = 0;
      for (j = -40; j <= 40; j++) { var q2 = Math.abs(j) * s / rr; if (q2 < 1) ne += KW[Math.min(255, (q2 * q2 * 256) | 0)]; }
      this._adT[kk] = 1 - Math.pow(1 - aT, 1 / Math.max(1, ne));
    }
  };

  Brush.prototype.setParams = function (p) {
    if (p.opacity != null) this.opacity = clamp(+p.opacity, 0.02, 1);
    if (p.load != null) this.load = clamp(+p.load, 0, 100);
    if (p.drag != null) this.drag = clamp(+p.drag, 0, 100);
    this._derive();
  };

  Brush.prototype.setSize = function (px) {
    px = Math.max(2, +px || 2);
    if (Math.abs(px - this.size) < 0.01) return;
    var f = this.level(), col = this.color;
    this.size = px; this._build(); this._derive();
    this._setColor(col[0], col[1], col[2]);
    for (var i = 0; i < this.N; i++) this.m[i] = this.cap[i] * f;
    this._frac = f;
  };

  Brush.prototype._setColor = function (r, g, b) {
    this.color = [r | 0, g | 0, b | 0];
    for (var i = 0; i < this.N; i++) {
      var sh = this.shade[i] * 9;                          // ±9/255 de matiz por cerda (vetas sutiles)
      var rr = clamp(r + sh, 0, 255), gg = clamp(g + sh, 0, 255), bb = clamp(b + sh, 0, 255);
      this.cr[i * 3] = rr; this.cr[i * 3 + 1] = gg; this.cr[i * 3 + 2] = bb;
      pigOf(rr, gg, bb, this.ks, i * 4);
    }
  };

  Brush.prototype.refill = function (r, g, b) {
    this._setColor(r, g, b);
    for (var i = 0; i < this.N; i++) { this.m[i] = this.cap[i]; this.ck[i] = 0; this.ct[i] = 0; this.ci[i] = 0; }
    this._tiles = null; this._frac = 1; this._rem = 0;
  };

  // Pincel SECO: sin pintura fresca. No deposita color nuevo; recoge y arrastra la pintura que ya hay en la capa (lo recogido y el arrastre no dependen de la carga).
  Brush.prototype.dry = function () {
    for (var i = 0; i < this.N; i++) { this.m[i] = 0; this.ck[i] = 0; this.ct[i] = 0; this.ci[i] = 0; }
    this._tiles = null; this._frac = 0; this._rem = 0;
  };

  // ANCHO del toque (punta fina × presión). f = ancho relativo (0…1) = presión suavizada × sen(π/2 · td / (TIPL · tamaño)), con td = px desde el inicio del trazo y pr = presión.
  // El pincel se cierra a escala g = f (posiciones y radios) con las cerdas ≥ RMIN: si f es menor que gm = RMIN/ρ0 la escala se queda en gm y solo tocan las n = N·(f/gm)² del
  // centro (la espiral áurea las ordena de dentro a fuera), repartidas en el radio que falta para que el ancho total sea f · tamaño. La cobertura (cerdas por punto) es siempre la del
  // pincel completo, así que la opacidad no depende del ancho. k = peso de este toque en el suavizado de la presión (1 = el primero del trazo).
  Brush.prototype._tip = function (td, pr, k) {
    var p = pr >= PMIN ? (pr > 1 ? 1 : pr) : PMIN;               // (un valor que no sea número cuenta como el mínimo: no puede estropear el pincel)
    this._ps += (p - this._ps) * k;
    var L = TIPL * this.size, f = this._ps;
    if (td < L) f *= Math.sin((td > 0 ? td / L : 0) * 1.5707963);
    if (f >= 1) { this._tn = this.N; this._tsc = 1; this._tg = 1; return; }
    var gm = this.gm, g = f > gm ? f : gm, n = f >= gm ? this.N : Math.ceil(this.N * (f / gm) * (f / gm));
    if (n < 1) n = 1; else if (n > this.N) n = this.N;
    var rc = f * this.size * 0.5 - g * this.rho0, rf = (this.size * 0.5 - this.rho0) * Math.sqrt(n / this.N);
    this._tn = n; this._tg = g; this._tsc = rc > 0 && rf > 0 ? rc / rf : 0;
  };

  // ---------- PUNTA IRREGULAR ----------
  // Misma punta fina de siempre (ancho f = presión × perfil de la punta), pero con perfil propio en cada pincelada (longitud y curva al azar), cada cerda con su ancho (ondas que dependen
  // de su ángulo y de la distancia recorrida) y las cerdas repartidas en 2 o 3 HEBRAS que nacen apartadas de la línea central y se juntan al abrirse el pincel. Las cerdas se activan,
  // como siempre, de dentro a fuera (la espiral áurea las ordena), así que todas comparten el mismo n en cada toque. Detalles en la cabecera.
  // Empieza una pincelada: reparte el azar (perfil, ondas, hebras). Solo se llama con la punta irregular activa y en el primer punto del trazo.
  Brush.prototype._tvBegin = function () {
    var c = this.tv, k, i;
    this._stk = (this._stk + 1) | 0;
    var rnd = xorshift((Math.imul(this.seed | 0, -1640531535) ^ (this._stk * 40503 + 977)) >>> 0 || 1);
    for (i = 0; i < 6; i++) rnd();                       // (los primeros valores del generador salen muy parecidos entre semillas cercanas)
    this._tvRb = Math.max(1e-6, this.size * 0.5 - this.rho0);
    this._tvL = TIPL * this.size * (1 + c.lvar * (rnd() * 2 - 1));
    var gam = c.gam0 + c.gvar * (rnd() * 2 - 1), S = this._tvS, W = this._tvW, asum = 0;
    for (i = 0; i <= 128; i++) S[i] = Math.sin(Math.pow(i / 128, gam) * 1.5707963);
    for (k = 0; k < 3; k++) {
      W[k * 4] = TVA[k] * (0.7 + 0.6 * rnd()); asum += W[k * 4];
      W[k * 4 + 1] = TVM[k] + ((rnd() * TVR[k]) | 0);
      W[k * 4 + 2] = 6.2832 / (this.size * (TVLA[k] + TVLR[k] * rnd()));
      W[k * 4 + 3] = rnd() * 6.2832;
    }
    for (k = 0; k < 3; k++) W[k * 4] /= asum;
    var K = this._tvK = c.kmin + ((rnd() * (c.kmax - c.kmin + 1)) | 0), H = this._tvH;
    for (k = 0; k < K; k++) { H.kap[k] = c.k0 + c.k1 * rnd(); H.axr[k] = rnd() * 2 - 1; }
    this._tvJph = (rnd() * 2 - 1) * 0.25;                // las hebras no se abren exactamente en perpendicular a la dirección del trazo
    this._tvSide = rnd() < 0.5 ? 1 : -1;                 // y cada pincelada, hacia un lado
    var dmn = Math.max(c.dmMin, c.dmFrac * this.size); this._tvDm2 = dmn * dmn;
    this._tvDirOk = false; this._tvHas = false; this._tvOn = 0;
    this._tvEnd = Math.max(this._tvL, TIPL * this.size) + 1;   // al menos hasta donde acaba la punta de siempre: si esta punta es más corta, la de siempre no vuelve a estrechar el pincel (cuello)
  };

  // Reparto de las cerdas en hebras = franjas paralelas al trazo (la raya entre dos franjas es la que se abre en la punta); a0 = eje lateral (perpendicular a la dirección del trazo).
  // Con 2 hebras: una mitad a cada lado del eje; con 3: una franja central y dos laterales. Las laterales se apartan del eje; la central se queda y va algo por detrás; cada hebra,
  // además, algo adelantada o atrasada. Todas las separaciones son proporcionales a la longitud de esta punta.
  Brush.prototype._tvLocks = function (a0) {
    var c = this.tv, N = this.N, K = this._tvK, H = this._tvH, C = this._tvC, ox = this.ox, oy = this.oy, rb = this._tvRb, i, k;
    var ca = Math.cos(a0), sa = Math.sin(a0), q = this._tvL / (TIPL * this.size), wc = c.ctr;
    var e = c.off * rb * q * (K === 3 ? c.k3m : c.k2m);
    var cbk = c.cb * rb * q, axk = c.ax * rb * q, fa = a0 - this._tvSide * 1.5707963;   // fa = dirección «hacia delante» del trazo
    H.ex[0] = -e * H.kap[0] * ca; H.ey[0] = -e * H.kap[0] * sa;                           // franja 0: lado −
    H.ex[1] = e * H.kap[1] * ca; H.ey[1] = e * H.kap[1] * sa;                             // franja 1: lado +
    H.ex[2] = -cbk * Math.cos(fa); H.ey[2] = -cbk * Math.sin(fa);                         // franja 2 (solo con 3 hebras): el centro, hacia atrás
    for (k = 0; k < K; k++) { H.ex[k] += Math.cos(fa) * axk * H.axr[k]; H.ey[k] += Math.sin(fa) * axk * H.axr[k]; }
    for (i = 0; i < N; i++) {
      var u = (ca * ox[i] + sa * oy[i]) / rb, best = u < 0 ? 0 : 1;
      if (K === 3 && u > -wc && u < wc) best = 2;
      C[i] = best;
    }
  };

  // Prepara un toque de la punta irregular (td = distancia desde el inicio, x,y = su posición): deja en _ri/_ki/_kx/_ky el radio, la posición y el desplazamiento de cada cerda
  // y en _tvN cuántas tocan. La dirección del trazo se toma del primer toque que se aleja lo bastante del inicio; hasta entonces las hebras no se apartan (un toque suelto no se parte).
  Brush.prototype._tvPrep = function (td, x, y) {
    var c = this.tv, N = this.N, gm = this.gm, half = this.size * 0.5, rho0 = this.rho0, L = this._tvL, W = this._tvW, Ag = this._tvAng, C = this._tvC, H = this._tvH;
    var ki = this._ki, ri = this._ri, kx = this._kx, ky = this._ky, hx = this._tvHX, hy = this._tvHY, i, k;
    if (!this._tvDirOk) {
      if (!this._tvHas) { this._tvHas = true; this._tvX0 = x; this._tvY0 = y; }
      else {
        var ddx = x - this._tvX0, ddy = y - this._tvY0;
        if (ddx * ddx + ddy * ddy >= this._tvDm2) { this._tvDirOk = true; this._tvOn = td; this._tvLocks(Math.atan2(ddy, ddx) + this._tvSide * 1.5707963 + this._tvJph); }
      }
    }
    var t = td / L, s = t <= 0 ? 0 : t >= 1 ? 1 : this._tvS[(t * 128 + 0.5) | 0];     // s = perfil de la punta (0…1)
    var fg = this._ps * s, n = fg >= gm ? N : Math.ceil(N * (fg / gm) * (fg / gm));      // ancho sin ondas y cerdas que tocan
    if (n < 1) n = 1;
    this._tvN = n;
    var wh = 0;                                                                          // cuánto están apartadas las hebras ahora: se abren desde que se conoce la dirección y se juntan al abrirse el pincel
    if (this._tvDirOk) { var rr = (td - this._tvOn) / (c.ramp * L + 1e-6); rr = rr <= 0 ? 0 : rr >= 1 ? 1 : rr * rr * (3 - 2 * rr) * rr; wh = rr * Math.pow(1 - s, c.beta); }
    for (k = 0; k < 3; k++) { hx[k] = H.ex[k] * wh; hy[k] = H.ey[k] * wh; }
    var w = 4 * s * (1 - s), np = 0, rf = (half - rho0) * Math.sqrt(n / N);
    if (w > 0) for (k = 0; k < 3; k++) np += W[k * 4] * Math.sin(W[k * 4 + 2] * td + W[k * 4 + 3] * 1.7);   // pulsación de todo el ancho
    for (i = 0; i < n; i++) {
      var mod = 0;
      if (w > 0) {                                                                       // ondas del ancho de esta cerda (valen 0 al nacer y al llegar al ancho completo)
        var th = Ag[i], na = 0;
        for (k = 0; k < 3; k++) na += W[k * 4] * Math.sin(W[k * 4 + 2] * td + W[k * 4 + 1] * th + W[k * 4 + 3]);
        mod = w * (c.aang * na + c.apul * np);
      }
      var f = fg * (1 + mod); if (f > 1) f = 1; else if (f < 0) f = 0;
      var g = f > gm ? f : gm, rc = f * half - g * rho0;
      ki[i] = rc > 0 && rf > 0 ? rc / rf : 0; ri[i] = g;
      kx[i] = hx[C[i]]; ky[i] = hy[C[i]];
    }
  };

  // Carga media que queda, 0…1
  Brush.prototype.level = function () {
    var s = 0;
    for (var i = 0; i < this.N; i++) s += this.m[i];
    return this._capSum > 0 ? clamp(s / this._capSum, 0, 1) : 0;
  };

  Brush.prototype.endStroke = function (discard) {
    if (discard && this._m0ok) { this.m.set(this._m0); this._dab = this._dab0; this._frac = this.level(); if (this.tv) this._stk = this._stk0; }   // trazo descartado: la carga que gastó vuelve al pincel (y el reparto de cerdas, como si no hubiera empezado)
    this._m0ok = false;
    for (var i = 0; i < this.N; i++) { this.ck[i] = 0; this.ct[i] = 0; this.ci[i] = 0; }
    this._tiles = null; this._rem = 0;
  };

  // Opacidad (0…255) de cada píxel de la ventana ANTES del trazo. Se guarda por baldosas de TS×TS la primera vez que el trazo las lee: como
  // los toques solo cambian píxeles de la ventana de su llamada, lo que aún no se ha leído sigue tal como estaba al empezar.
  Brush.prototype._alphaStart = function (x0, y0, w, h, d32) {
    var tiles = this._tiles || (this._tiles = {}), out = new Uint8Array(w * h), x1 = x0 + w, y1 = y0 + h;
    var ty, tx, t, key, j, i, ya, yb, xa, xb, o, q;
    for (ty = (y0 / TS) | 0; ty * TS < y1; ty++) {
      ya = Math.max(ty * TS, y0); yb = Math.min(ty * TS + TS, y1);
      for (tx = (x0 / TS) | 0; tx * TS < x1; tx++) {
        xa = Math.max(tx * TS, x0); xb = Math.min(tx * TS + TS, x1);
        key = ty * 8192 + tx; t = tiles[key];
        if (!t) {
          t = tiles[key] = new Uint8Array(TS * TS);
          for (j = ya; j < yb; j++) { o = (j - y0) * w - x0; q = (j - ty * TS) * TS - tx * TS; for (i = xa; i < xb; i++) t[q + i] = d32[o + i] >>> 24; }
        }
        for (j = ya; j < yb; j++) { o = (j - y0) * w - x0; q = (j - ty * TS) * TS - tx * TS; for (i = xa; i < xb; i++) out[o + i] = t[q + i]; }
      }
    }
    return out;
  };

  // Un toque del pincel sobre la ventana W {d32,x0,y0,w,h,blk}, centrado en (x,y) (coordenadas de la superficie).
  Brush.prototype._stamp = function (W, x, y, adv, nAct, kS, kR, tv) {
    var N = this.N, ox = this.ox, oy = this.oy, rhoA = this.rho, m = this.m, cap = this.cap, rate = this.rate;
    var ck = this.ck, ci = this.ci, ct = this.ct, cc = this.cc, ksA = this.ks, crA = this.cr;
    var d32 = W.d32, ww = W.w, wh = W.h, blk = W.blk, wx0 = W.x0, wy0 = W.y0, a0 = W.a0, CORE255 = CORE / 255;
    var px0 = x - wx0, py0 = y - wy0;
    var P = this.P2, PD = this.PD2, SM = this.SM2, contam = this.contam, aDab = kR >= 1 ? this.aDab : this._adT[((kR - this.gm) / (1 - this.gm) * 16 + 0.5) | 0], needPick0 = this.drag > 0;
    var par = (this._dab = (this._dab + 1) | 0) & 1;
    var cons = adv / (this.loadLen * this.size), rmin = this.rmin;
    var i, xx, yy;
    for (i = 0; i < nAct; i++) {
      var kSi = kS, kRi = kR, hx = 0, hy = 0;
      if (tv) { kRi = this._ri[i]; kSi = this._ki[i]; hx = this._kx[i]; hy = this._ky[i]; }   // punta irregular: cada cerda con su propia escala (posición y radio) y su desplazamiento (hebras)
      var cx = px0 + ox[i] * kSi + hx, cy = py0 + oy[i] * kSi + hy, r = rhoA[i], r2;
      if (kRi < 1) { var rs = r * kRi, rf = r < rmin ? r : rmin; r = rs > rf ? rs : rf; }   // pincel cerrado (punta fina / poca presión): cerdas más finas, con un mínimo para que la línea sea continua
      r2 = r * r;
      var xa = Math.floor(cx - r), xb = Math.ceil(cx + r), ya = Math.floor(cy - r), yb = Math.ceil(cy + r);
      if (xa < 0) xa = 0; if (ya < 0) ya = 0; if (xb > ww - 1) xb = ww - 1; if (yb > wh - 1) yb = wh - 1;
      if (xb < xa || yb < ya) continue;
      var inv = 255 / r2, k1 = ck[i], t1 = ct[i], row, dy, dy2, hw, xs, xe, dx, dd, p, w, pxv, al;
      var needPick = needPick0 && (((i + par) & 1) === 0);
      // 1) muestreo de la pintura que hay bajo la cerda (solo si hay arrastre) y recogida
      if (needPick) {
        var sw = 0, sa = 0, sr = 0, sg = 0, sb = 0;
        for (yy = ya; yy <= yb; yy++) {
          dy = yy + 0.5 - cy; dy2 = dy * dy; if (dy2 >= r2) continue;
          hw = Math.sqrt(r2 - dy2); xs = Math.ceil(cx - hw - 0.5); xe = Math.floor(cx + hw - 0.5);
          if (xs < xa) xs = xa; if (xe > xb) xe = xb;
          row = yy * ww;
          for (xx = xs; xx <= xe; xx++) {
            p = row + xx;
            if (blk && blk[p]) continue;
            dx = xx + 0.5 - cx; dd = dx * dx + dy2;
            w = KW[(dd * inv) | 0]; sw += w;
            pxv = d32[p]; al = pxv >>> 24;
            if (al) { var wa = w * al; sa += wa; sr += wa * (pxv & 255); sg += wa * ((pxv >>> 8) & 255); sb += wa * ((pxv >>> 16) & 255); }
          }
        }
        if (sw <= 0) continue;
        var meanA = sa / (sw * 255);
        t1 = t1 + P * (meanA - t1); ct[i] = t1;                  // lo que tiñe el depósito: sube poco a poco, como siempre
        var k0 = k1, Pr = meanA >= k0 ? P : PD;                  // sube al ritmo de siempre; baja (menos pintura debajo que la que lleva) según la longitud de arrastre
        if (!ci[i]) { ci[i] = 1; k0 = 0; k1 = meanA; }           // primer toque del trazo: la cerda sale cargada con lo que toca (no vacía → no limpia el punto de partida)
        else k1 = k0 + Pr * (meanA - k0);
        if (sa > 0) {
          var mr = sr / sa, mg = sg / sa, mb = sb / sa, wn = Pr * meanA, wo = (1 - Pr) * k0;
          if (wo < 1e-5) { cc[i * 3] = mr; cc[i * 3 + 1] = mg; cc[i * 3 + 2] = mb; }
          else { mixRGB(cc[i * 3], cc[i * 3 + 1], cc[i * 3 + 2], mr, mg, mb, wn / (wn + wo)); cc[i * 3] = MX[0]; cc[i * 3 + 1] = MX[1]; cc[i * 3 + 2] = MX[2]; }
        }
        ck[i] = k1;
      }
      // 2) arrastre (no depende de la carga) y 3) pintura fresca
      var doSm = needPick && k1 * SM > 0.004;
      // Cerda que se queda sin pintura: su huella se afina (hasta el 55 % del radio) y su opacidad baja; las cerdas se agotan una a una
      // (cada una con su carga y su gasto) y el final del trazo queda en vetas que se apagan, sin granulado.
      var f = m[i] / cap[i], g = f <= 0 ? 0 : f >= 0.3 ? 1 : (f / 0.3) * (f / 0.3) * (3 - 2 * (f / 0.3));
      var ga = f <= 0 ? 0 : f >= 0.35 ? 1 : (f / 0.35) * (f / 0.35) * (3 - 2 * (f / 0.35));
      var aD = (tv ? (kRi >= 1 ? this.aDab : this._adT[((kRi - this.gm) / (1 - this.gm) * 16 + 0.5) | 0]) : aDab) * ga, doDep = aD > 0.004;   // con la punta irregular, la opacidad por toque sale del radio de cada cerda
      var gth = 0.55 + 0.45 * g, inGth = 1 / gth, wOff = 1 - gth;
      if (!doSm && !doDep) { m[i] = Math.max(0, m[i] - cons * rate[i]); continue; }
      var smK = 0;
      if (doSm) { pigOf(cc[i * 3], cc[i * 3 + 1], cc[i * 3 + 2], _pa, 0); smK = k1; }
      var dr = 0, dgc = 0, db = 0, depKs = null, depO = 0;
      if (doDep) {
        // color depositado = color de la cerda teñido por lo que lleva recogido
        var tc = contam * t1;
        if (tc > 0.01) { mixRGB(crA[i * 3], crA[i * 3 + 1], crA[i * 3 + 2], cc[i * 3], cc[i * 3 + 1], cc[i * 3 + 2], tc); dr = MX[0]; dgc = MX[1]; db = MX[2]; pigOf(dr, dgc, db, _pb, 0); depKs = _pb; depO = 0; }
        else { dr = crA[i * 3]; dgc = crA[i * 3 + 1]; db = crA[i * 3 + 2]; depKs = ksA; depO = i * 4; }
      }
      for (yy = ya; yy <= yb; yy++) {
        dy = yy + 0.5 - cy; dy2 = dy * dy; if (dy2 >= r2) continue;
        hw = Math.sqrt(r2 - dy2); xs = Math.ceil(cx - hw - 0.5); xe = Math.floor(cx + hw - 0.5);
        if (xs < xa) xs = xa; if (xe > xb) xe = xb;
        row = yy * ww;
        for (xx = xs; xx <= xe; xx++) {
          p = row + xx;
          if (blk && blk[p]) continue;
          dx = xx + 0.5 - cx; dd = dx * dx + dy2;
          w = KW[(dd * inv) | 0];
          pxv = d32[p];
          var pr = pxv & 255, pg = (pxv >>> 8) & 255, pb = (pxv >>> 16) & 255, u = (pxv >>> 24) * (1 / 255);
          var changed = false;
          if (doSm) {
            var sm = SM * w;
            if (sm * smK > 0.003 || (u > 0 && sm > 0.003)) {
              var wkC = sm * smK, totC = wkC + (1 - sm) * u;          // peso de color: arrastre completo
              var tot = smK >= u ? totC : u + sm * LOSS * (smK - u);   // alfa: donde la cerda lleva menos, solo se retira en parte
              if (a0 !== null && tot < u) { var flo = a0[p] * CORE255; if (tot < flo) tot = flo < u ? flo : u; }   // núcleo: no baja de CORE de lo que había al empezar el trazo
              if (tot < 0.006) { u = 0; }
              else {
                if (u <= 0.002) { pr = cc[i * 3]; pg = cc[i * 3 + 1]; pb = cc[i * 3 + 2]; }
                else {
                  var tt = wkC / totC;
                  if (tt > 0.004) {
                    var er = pr - cc[i * 3], eg = pg - cc[i * 3 + 1], eb = pb - cc[i * 3 + 2];
                    if (er * er + eg * eg + eb * eb < 36) { pr = pr - er * tt; pg = pg - eg * tt; pb = pb - eb * tt; }
                    else { mixPix(pr, pg, pb, _pa, 0, tt); pr = MX[0]; pg = MX[1]; pb = MX[2]; }
                  }
                }
                u = tot;
              }
              changed = true;
            }
          }
          if (doDep) {
            var wq = (w - wOff) * inGth, a = wq <= 0 ? 0 : wq >= 1 ? aD : aD * wq;
            if (a > 0.004) {
              var wo3 = (1 - a) * u, tot3 = a + wo3;
              if (u <= 0.002) { pr = dr; pg = dgc; pb = db; }
              else {
                var t3 = a / tot3, ddr = pr - dr, ddg = pg - dgc, ddb = pb - db;
                if (ddr * ddr + ddg * ddg + ddb * ddb < 36) { pr = pr + (dr - pr) * t3; pg = pg + (dgc - pg) * t3; pb = pb + (db - pb) * t3; }
                else { mixPix(pr, pg, pb, depKs, depO, t3); pr = MX[0]; pg = MX[1]; pb = MX[2]; }
              }
              u = tot3; changed = true;
            }
          }
          if (changed) {
            var a8 = (u * 255 + DN[(_dn++) & 2047]) | 0;
            if (a8 > 255) a8 = 255;
            d32[p] = a8 < 3 ? 0 : (a8 << 24) | (((pb + 0.5) | 0) << 16) | (((pg + 0.5) | 0) << 8) | ((pr + 0.5) | 0);
          }
        }
      }
      var mn = m[i] - cons * rate[i]; m[i] = mn < 0 ? 0 : mn;
    }
  };

  // Un tramo poligonal del trazo: P = [x0,y0, x1,y1, …] (al menos un punto). first = true en el primer punto (toque inicial).
  // Todos los tramos se pintan con UNA sola lectura y UNA sola escritura de la superficie (en el editor son getImageData/putImageData:
  // lo caro es cada viaje al lienzo, no el cálculo). Los toques se reparten por la distancia recorrida, sin importar cómo se corte el trazo.
  Brush.prototype.strokePoly = function (surf, P, first, PR) {
    var n = P.length >> 1;
    if (n < 1) return null;
    if (!PR || PR.length < n) PR = null;                      // presiones: una por punto; sin ellas, presión máxima
    var s = this.spacing, pts = [], advs = [], tds = [], prs = [], j;   // tds = distancia (px) desde el inicio del trazo a cada toque; prs = su presión
    if (first) { this._tiles = null; for (var q = 0; q < this.N; q++) { this.ck[q] = 0; this.ct[q] = 0; this.ci[q] = 0; } pts.push(P[0], P[1]); advs.push(0.25 * this.size); tds.push(0); prs.push(PR ? PR[0] : 1); this._td = 0; this._rem = 0; this._m0.set(this.m); this._dab0 = this._dab; this._m0ok = true; if (this.tv) { this._stk0 = this._stk; this._tvBegin(); } }
    var minx = P[0], maxx = P[0], miny = P[1], maxy = P[1];
    for (j = 1; j < n; j++) {
      var ax = P[j * 2 - 2], ay = P[j * 2 - 1], bx = P[j * 2], by = P[j * 2 + 1];
      if (bx < minx) minx = bx; if (bx > maxx) maxx = bx; if (by < miny) miny = by; if (by > maxy) maxy = by;
      var dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy), pa = PR ? PR[j - 1] : 1, pd = PR ? PR[j] - pa : 0;
      var pos = s - this._rem, last = -this._rem;
      while (pos <= L + 1e-6) { var t = L > 0 ? pos / L : 0; pts.push(ax + dx * t, ay + dy * t); advs.push(s); this._td += s; tds.push(this._td); prs.push(pa + pd * t); last = pos; pos += s; }
      this._rem = L - last;
    }
    if (!pts.length) return null;
    var ex = this.extent;
    var bx0 = Math.floor(minx - ex), by0 = Math.floor(miny - ex);
    var bx1 = Math.ceil(maxx + ex), by1 = Math.ceil(maxy + ex);
    if (bx0 < 0) bx0 = 0; if (by0 < 0) by0 = 0; if (bx1 > surf.w) bx1 = surf.w; if (by1 > surf.h) by1 = surf.h;
    var snap = this.drag > 0;                                // con arrastre hay núcleo: la ventana abarca baldosas enteras
    if (snap) { bx0 -= bx0 % TS; by0 -= by0 % TS; bx1 = Math.min(surf.w, Math.ceil(bx1 / TS) * TS); by1 = Math.min(surf.h, Math.ceil(by1 / TS) * TS); }
    var bw = bx1 - bx0, bh = by1 - by0;
    if (bw <= 0 || bh <= 0) return null;
    var img = surf.read(bx0, by0, bw, bh);
    var dat = img.data;
    if (dat.byteOffset & 3) { var cpy = new Uint8ClampedArray(dat.length); cpy.set(dat); dat = cpy; }
    var W = { data: dat, d32: new Uint32Array(dat.buffer, dat.byteOffset, dat.length >> 2), x0: bx0, y0: by0, w: bw, h: bh, blk: surf.block ? surf.block(bx0, by0, bw, bh) : null, img: img, a0: null };
    if (snap) W.a0 = this._alphaStart(bx0, by0, bw, bh, W.d32);
    for (var i = 0; i < advs.length; i++) {
      this._tip(tds[i], prs[i], first && i === 0 ? 1 : this._pk);                   // (también con la punta irregular: sigue la presión suavizada)
      if (this.tv && tds[i] < this._tvEnd) { this._tvPrep(tds[i], pts[i * 2], pts[i * 2 + 1]); this._stamp(W, pts[i * 2], pts[i * 2 + 1], advs[i], this._tvN, 1, this._tg, true); }
      else this._stamp(W, pts[i * 2], pts[i * 2 + 1], advs[i], this._tn, this._tsc, this._tg);
    }
    if (dat !== img.data) img.data.set(dat);
    surf.write(W);
    this._frac = this.level();
    return { x: bx0, y: by0, w: bw, h: bh };
  };

  // Un trozo recto del trazo: de (x0,y0) a (x1,y1). first = true en el primer punto (toque inicial).
  Brush.prototype.stroke = function (surf, x0, y0, x1, y1, first, p0, p1) {
    return this.strokePoly(surf, [x0, y0, x1, y1], first, p0 == null ? null : [p0, p1 == null ? p0 : p1]);
  };

  // Superficie en memoria (pruebas): RGBA sin premultiplicar.
  function makeMemSurface(w, h) {
    var data = new Uint8ClampedArray(w * h * 4);
    return {
      w: w, h: h, data: data, blockMask: null,
      read: function (x, y, bw, bh) {
        var out = new Uint8ClampedArray(bw * bh * 4);
        for (var j = 0; j < bh; j++) out.set(data.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + bw) * 4), j * bw * 4);
        return { data: out, width: bw, height: bh };
      },
      write: function (W) {
        for (var j = 0; j < W.h; j++) data.set(W.data.subarray(j * W.w * 4, (j + 1) * W.w * 4), ((W.y0 + j) * w + W.x0) * 4);
      },
      block: function (x, y, bw, bh) {
        if (!this.blockMask) return null;
        var out = new Uint8Array(bw * bh);
        for (var j = 0; j < bh; j++) for (var i = 0; i < bw; i++) out[j * bw + i] = this.blockMask[(y + j) * w + x + i];
        return out;
      }
    };
  }

  var api = root.OilPaint = {
    create: function (o) { return new Brush(o, o && o.tip !== undefined ? o.tip : api.tip); },
    tip: true,                                           // punta irregular por defecto para los pinceles nuevos (false = la de siempre; para pruebas)
    makeMemSurface: makeMemSurface,
    mixRGB: function (r1, g1, b1, r2, g2, b2, t) { var m = mixRGB(r1, g1, b1, r2, g2, b2, t); return [m[0], m[1], m[2]]; },
    version: '43.18'
  };
})(typeof window !== 'undefined' ? window : globalThis);
