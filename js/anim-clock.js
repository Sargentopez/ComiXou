/* Comxow/COMXOW, creada por A. Gavina Costero  2026, contacto@comxow.com */
/* ============================================================
   anim-clock.js — Motor CENTRALIZADO de control de tiempos para
   animaciones con trayectoria (motion paths).

   Por qué existe este archivo (v38.06):
   Antes de esta versión, el cálculo de "qué fotograma toca mostrar y en
   qué punto de la trayectoria está el objeto en este instante" vivía
   copiado, casi letra por letra, en TRES sitios distintos:
     · js/editor.js      → _edViewerMpTick   (visor interno del editor)
     · js/editor.js      → _edMpPreviewTick  (previsualización en vivo
                                               del editor de trayectorias)
     · reader/reader.js  → _readerGifTick    (reproductor externo)
   Cada copia se ha ido corrigiendo por separado, sesión a sesión, y ya
   iban varias rondas de "el mismo bug estaba en editor.js y en
   reader.js" (ver cartas de sesiones anteriores). Este archivo es la
   ÚNICA fuente de verdad para esa matemática: editor.js y reader.js ya
   NO mantienen su propia copia — llaman aquí. Un arreglo futuro se
   escribe UNA vez y se aplica automáticamente en los tres sitios.

   Se carga como script normal (sin módulos ES, para mantener el estilo
   del proyecto — sin bundler) tanto en index.html como en
   reader/index.html, ANTES de editor.js/reader.js. Expone un único
   objeto global: window.AnimClock.

   Contiene dos capas:
     1. Matemática pura de trayectoria/tiempo (sin efectos secundarios,
        sin tocar el DOM ni disparar redibujados) — recibe datos, devuelve
        datos.
     2. AnimClock.applyPathOffset(): la única función que SÍ muta capas
        (escribe _pathCurX/_pathCurY/_pathCurRotDeg), porque mover un
        grupo de objetos junto con sus capas de dibujo asociadas es
        inherentemente una operación de escritura — pero sigue sin tocar
        el DOM ni disparar redibujados; eso es responsabilidad de quien
        llama.
   ============================================================ */

const AnimClock = (() => {

  // ── Bezier sampling para trayectorias cerradas ─────────────────────────
  // Genera numSamples puntos sobre la curva bezier de punto medio (igual
  // que el render). Garantiza que la animación siga la misma curva suave
  // que se dibuja visualmente.
  function bezierSampleClosed(pts, numSamples) {
    const n = pts.length;
    const result = [];
    for (let s = 0; s < numSamples; s++) {
      // +0.5: sin este desplazamiento, s=0 caería en u=0 del segmento 0 — el
      // límite ENTRE segmentos, que con la técnica de "punto medio" es el
      // punto medio entre el último punto y pts[0], NUNCA pts[0] exacto (el
      // punto solo se visita tal cual en u=0.5, sea cual sea su segmento).
      // Como pts[0] es el origen de la trayectoria (debe coincidir con la.x/la.y
      // al empezar/terminar cada vuelta), sin este ajuste la reproducción de
      // una trayectoria CERRADA arrancaba y cerraba en ese punto medio en vez
      // del origen real — un salto visible hacia un lado al cerrar el bucle.
      const tFull = (s / numSamples) * n + 0.5;
      const seg   = Math.floor(tFull) % n;
      const u     = tFull - Math.floor(tFull);
      const prev  = (seg - 1 + n) % n;
      const next  = (seg + 1) % n;
      const mp0x  = (pts[prev].x + pts[seg].x) / 2, mp0y = (pts[prev].y + pts[seg].y) / 2;
      const mp1x  = (pts[seg].x + pts[next].x)  / 2, mp1y = (pts[seg].y + pts[next].y)  / 2;
      if (pts[seg].sharp || seg === 0) {
        // Esquina dura (o el punto de origen, que SIEMPRE se trata así,
        // tenga o no guía marcada): pasar EXACTAMENTE por este punto, con
        // dos tramos rectos, en vez de la curva bezier suave.
        if (u < 0.5) {
          const uu = u / 0.5;
          result.push({ x: mp0x + (pts[seg].x - mp0x) * uu, y: mp0y + (pts[seg].y - mp0y) * uu });
        } else {
          const uu = (u - 0.5) / 0.5;
          result.push({ x: pts[seg].x + (mp1x - pts[seg].x) * uu, y: pts[seg].y + (mp1y - pts[seg].y) * uu });
        }
      } else {
        result.push({
          x: (1-u)*(1-u)*mp0x + 2*(1-u)*u*pts[seg].x + u*u*mp1x,
          y: (1-u)*(1-u)*mp0y + 2*(1-u)*u*pts[seg].y + u*u*mp1y
        });
      }
    }
    result.push({ x: result[0].x, y: result[0].y }); // cerrar el bucle
    return result;
  }

  // ── Motion path: el primer punto es SIEMPRE el origen (0,0) ─────────────
  // v41.58 — Invariante de las trayectorias (ver _edEndMotionPath en editor.js): los
  // puntos son relativos al objeto/grupo y el PRIMER punto es el propio origen (0,0),
  // de modo que en t=0 el objeto está exactamente donde se ve en el editor. Una
  // trayectoria guardada con el primer punto desplazado (el ajuste a guías de versiones
  // anteriores lo proyectaba sobre una guía cercana; las primeras versiones compensaban
  // la posición del objeto) hacía que el objeto/grupo se viera «ligeramente desplazado»
  // al entrar en la hoja — sobre todo con Temporizador, que lo mantiene quieto en t=0
  // durante la espera. Esta función devuelve los puntos con el primero anclado a (0,0)
  // sin tocar los demás (los extremos de la trayectoria no cambian) y sin modificar el
  // array original. Si ya está en (0,0) —lo normal— devuelve el mismo array (sin copiar).
  // La usan pathPositionAt y pathArcLengthPx, así el visor interno, la previsualización
  // y el lector externo se corrigen a la vez, también con las trayectorias ya guardadas.
  function pinOrigin(points) {
    if (!points || points.length === 0) return points;
    const p0 = points[0];
    if (!p0 || (p0.x === 0 && p0.y === 0)) return points;
    const out = points.slice();
    out[0] = p0.sharp ? { x: 0, y: 0, sharp: true } : { x: 0, y: 0 };
    return out;
  }

  // ── Motion path: interpolación por longitud de arco en espacio píxel ────
  // pw/ph: dimensiones reales del lienzo en px (corrige anisotropía horizontal/vertical)
  function pathPositionAt(points, closed, t, pw, ph) {
    if (!points || points.length === 0) return null;
    if (points.length === 1) return { x: points[0].x, y: points[0].y };
    points = pinOrigin(points);
    const _pw = pw || 360, _ph = ph || 780;
    const pts = (closed && points.length >= 3)
      ? bezierSampleClosed(points, 200)
      : (closed ? [...points, points[0]] : points);
    const dists = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot((pts[i].x - pts[i-1].x) * _pw, (pts[i].y - pts[i-1].y) * _ph);
      dists.push(d);
      total += d;
    }
    if (total === 0) return { x: pts[0].x, y: pts[0].y };
    // t=1 en una trayectoria CERRADA equivale a t=0 (se completó la vuelta) — el
    // envolvente módulo es correcto ahí. En una ABIERTA, t=1 es el final real
    // y NO debe envolver a t=0: en JS, 1 % 1 da 0, así que sin esta distinción
    // pedir la posición justo en el final devolvía la del INICIO — de ahí un
    // giro/salto extraño al llegar al final de trayectorias abiertas, más
    // notorio aún al rebobinar (que sí llega a t=1 exacto en el pico del
    // rebote, no solo de forma transitoria como el muestreo de la tangente).
    const _t = closed ? (((t % 1) + 1) % 1) : Math.max(0, Math.min(1, t));
    const target = _t * total;
    let cum = 0;
    for (let i = 0; i < dists.length; i++) {
      if (cum + dists[i] >= target) {
        const f = dists[i] > 0 ? (target - cum) / dists[i] : 0;
        return { x: pts[i].x + (pts[i+1].x - pts[i].x) * f,
                 y: pts[i].y + (pts[i+1].y - pts[i].y) * f };
      }
      cum += dists[i];
    }
    return { x: pts[pts.length-1].x, y: pts[pts.length-1].y };
  }

  // Longitud total de la trayectoria en píxeles — usa bezier sample para bucles
  // cerrados (misma base que pathPositionAt, garantizando velocidad constante)
  function pathArcLengthPx(points, closed, pw, ph) {
    if (!points || points.length < 2) return 1;
    points = pinOrigin(points);   // mismo criterio que pathPositionAt (velocidad constante)
    const _pw = pw || 360, _ph = ph || 780;
    const pts = (closed && points.length >= 3)
      ? bezierSampleClosed(points, 200)
      : (closed ? [...points, points[0]] : points);
    let total = 0;
    for (let i = 1; i < pts.length; i++)
      total += Math.hypot((pts[i].x - pts[i-1].x) * _pw, (pts[i].y - pts[i-1].y) * _ph);
    return total || 1;
  }

  // ── Motion path: ángulo de la tangente (grados) en el punto t de la trayectoria ──
  // Deriva la dirección local de la curva mediante diferencia finita sobre la misma
  // función de posición que usa el render (pathPositionAt), garantizando que la
  // orientación siga exactamente la curva visible (incluido el suavizado bezier de
  // los bucles cerrados). En los bordes de un trayecto abierto usa diferencia
  // hacia delante/atrás (sin envolver) para no mezclar con el extremo opuesto.
  function pathTangentDeg(points, closed, t, pw, ph) {
    if (!points || points.length < 2) return 0;
    const dt = 0.0015;
    const t0 = closed ? t - dt : Math.max(0, t - dt);
    const t1 = closed ? t + dt : Math.min(1, t + dt);
    const pA = pathPositionAt(points, closed, t0, pw, ph);
    const pB = pathPositionAt(points, closed, t1, pw, ph);
    if (!pA || !pB) return 0;
    const dx = (pB.x - pA.x) * pw, dy = (pB.y - pA.y) * ph;
    if (!dx && !dy) return 0;
    return Math.atan2(dy, dx) * 180 / Math.PI;
  }

  // Delta de rotación (grados) para orientar el objeto según la tangente de la
  // trayectoria en el instante t, relativo a la tangente inicial (t=0). Al ser
  // relativo, la orientación propia del objeto se conserva como punto de partida.
  function pathOrientDelta(points, closed, t, pw, ph) {
    return pathTangentDeg(points, closed, t, pw, ph) - pathTangentDeg(points, closed, 0, pw, ph);
  }

  // ── Easing para trayectorias: reasigna t dentro de [0,1] sin cambiar la duración ─
  // Easing Hermite por tramos: rápido lineal + frenado/arrancada cortos.
  // kt=0.75, kp=3kt/(1+2kt)=0.9 → derivada fase frenado P'(u)=0.3(u-1)²≥0 (monótona)
  function easeT(t, accel) {
    if (!accel || accel === 'none') return t;
    const c = t < 0 ? 0 : t > 1 ? 1 : t;
    const _eo = (x) => {
      const kt = 0.75, kp = 0.9, sl = kp / kt; // sl=1.2
      if (x < kt) return sl * x;
      const u = (x - kt) / (1 - kt), m = sl * (1 - kt); // m=0.3=3*(1-kp): garantía monotonía
      return (2*u*u*u - 3*u*u + 1)*kp + (u*u*u - 2*u*u + u)*m + (-2*u*u*u + 3*u*u);
    };
    if (accel === 'start')  return _eo(c);
    if (accel === 'end')    return 1 - _eo(1 - c);
    if (accel === 'middle') return c < 0.5 ? (1 - _eo(1 - 2*c)) / 2 : (1 + _eo(2*c - 1)) / 2;
    return t;
  }

  // ── Sincronización trayectoria↔animación respetando pausas por frame (T) ──────
  // Tiempo acumulado (ms) de una capa GCP/APNG/GIF. GIF: cada frame ya trae su
  // propio delay real (formato GIF), se usa tal cual. GCP/APNG: delay uniforme
  // salvo pausas explícitas por frame (holds, botón T).
  function layerCumTimeMs(la, totalF) {
    const cum = [0];
    if (la && la._gifFrames && la._gifFrames.length) {
      for (let fi = 0; fi < totalF; fi++) cum.push(cum[fi] + ((la._gifFrames[fi] && la._gifFrames[fi].delay) || 100));
    } else {
      const delayMs = (la && la._gcpFrameDelay) || 100;
      const holds = la && la._gcpFrameHolds;
      for (let fi = 0; fi < totalF; fi++) cum.push(cum[fi] + ((holds && holds[fi]) || delayMs));
    }
    return cum;
  }

  // Duración total de UN ciclo de animación (ms) para una capa ya insertada
  // (fuera de una sesión activa del editor de animación) — mismo criterio que
  // _gcpBuildCumTimeMs (editor.js, usado durante la propia edición), pero
  // leyendo los datos ya guardados en la capa.
  function getCycleDurationMs(la) {
    if (!la) return 0;
    if (la._gifFrames && la._gifFrames.length)
      return la._gifFrames.reduce((s, f) => s + (f.delay || 100), 0);
    if (la._gcpFramesData && la._gcpFramesData[0] && la._gcpFramesData[0].length) {
      const totalF = la._gcpFramesData[0].length;
      return layerCumTimeMs(la, totalF)[totalF];
    }
    if (la._pngFrames && la._pngFrames.length) {
      const totalF = la._pngFrames.length;
      return layerCumTimeMs(la, totalF)[totalF];
    }
    return 0;
  }

  // Nº total de frames "vivos" de una capa ya insertada (GIF/APNG/GCP), para
  // calcular su cumTime sin necesitar una sesión de edición GCP activa.
  function layerTotalFrames(la) {
    if (!la) return 0;
    if (la._gifFrames && la._gifFrames.length) return la._gifFrames.length;
    if (la._gcpFramesData && la._gcpFramesData[0]) return la._gcpFramesData[0].length;
    if (la._pngFrames && la._pngFrames.length) return la._pngFrames.length;
    if (la._animFrames && la._animFrames.length) return la._animFrames.length;
    return 0;
  }

  // Posición fraccional dentro de la secuencia de frames en el instante tMs,
  // respetando pausas: dentro de un frame con pausa, se queda fija en su índice
  // entero (sin parte fraccional) durante toda la duración de la pausa — no
  // avanza hacia el siguiente frame hasta que esta termine.
  function frameProgressAt(cumTime, totalF, tMs, holds) {
    if (totalF <= 0) return 0;
    const totalMs = cumTime[totalF];
    if (tMs <= 0 || totalMs <= 0) return 0;
    if (tMs >= totalMs) return totalF;
    for (let fi = 0; fi < totalF; fi++) {
      if (tMs >= cumTime[fi] && tMs < cumTime[fi + 1]) {
        const holdMs = (holds && holds[fi]) || 0;
        if (holdMs > 0) return fi; // congelado — sin parte fraccional durante la pausa
        const dur = cumTime[fi + 1] - cumTime[fi];
        return fi + (dur > 0 ? (tMs - cumTime[fi]) / dur : 0);
      }
    }
    return totalF;
  }

  // Convierte una fracción 0-1 de UN traversal completo de la trayectoria (que
  // puede abarcar varios ciclos de animación) en la fracción equivalente
  // respetando pausas — se aplica a la fracción "cruda" de cada modo de fin de
  // trayectoria (stop/rewind/restart) ANTES de la curva de aceleración, así la
  // trayectoria se congela exactamente cuando la animación se detiene, y ambos
  // retoman el avance juntos al terminar la pausa.
  function applyHoldFreeze(cumTime, totalF, holds, cycles, pathFrac01) {
    if (!(cycles > 0) || totalF <= 0 || !cumTime) return pathFrac01;
    const totalMs = cumTime[totalF];
    if (!(totalMs > 0)) return pathFrac01;
    const cycleUnits  = pathFrac01 * cycles;
    const cycleIdx    = Math.floor(cycleUnits);
    const fracInCycle = cycleUnits - cycleIdx;
    const warped      = frameProgressAt(cumTime, totalF, fracInCycle * totalMs, holds) / totalF;
    return (cycleIdx + warped) / cycles;
  }

  // Calcula el frame sincronizado al progreso del path, respetando el comportamiento
  // de la animación (stopAtEnd, repeatCount) — igual a lo que haría la animación
  // si empezara exactamente cuando empieza el path.
  //   rawT      : progreso del path 0→1 (crece más allá de 1 en restart/rewind)
  //   cycles    : ciclos de animación por traversal completo
  //   totalF    : total de frames de la animación
  //   stopAtEnd : detener en último frame tras 1 ciclo
  //   repeatCnt : detener en último frame tras N ciclos (0 = infinito)
  //   pathEnd   : comportamiento del path ('stop'|'restart'|'rewind')
  //   cumTime, holds: tiempo acumulado y pausas por frame — si se omiten, se
  //   asume velocidad uniforme.
  //   animOnce  : v42.21 — «Animación → Ejecutar una sola vez» (_motionAnimOnce): la
  //   animación NO se reinicia con cada vuelta del recorrido, ver mpOnceFrame.
  function mpSyncFrame(rawT, cycles, totalF, stopAtEnd, repeatCnt, pathEnd, circularEnd, cumTime, holds, animOnce) {
    if (totalF < 1 || cycles <= 0) return 0;
    if (animOnce) return mpOnceFrame(rawT, cycles, totalF, stopAtEnd, repeatCnt, circularEnd, cumTime, holds);
    // En stop mode con repeticiones finitas, el path recorre repeatCnt veces (una por repetición).
    // _stopLimit indica hasta dónde puede llegar rawT antes de que todo se detenga.
    const _stopLimit = (pathEnd === 'stop' && repeatCnt > 1) ? repeatCnt : 1;
    // Caso especial: stop + circularEnd + fin alcanzado → frame 0 (estado inicial)
    if (pathEnd === 'stop' && rawT >= _stopLimit && circularEnd && repeatCnt > 0 && !stopAtEnd) return 0;
    // BUG CORREGIDO EN v37.96 (reportado por Alberto: trayectoria con "detener
    // al final del recorrido" + animación con reproducciones INFINITAS — al
    // llegar al final del recorrido, el objeto deja de moverse (correcto, lo
    // gestiona el llamante) pero la animación TAMBIÉN dejaba de reproducirse,
    // pese a estar configurada como infinita). Causa: en modo 'stop', iterT se
    // recortaba SIEMPRE a _stopLimit (aquí, 1, cuando repeatCnt es 0/infinito —
    // _stopLimit solo crece con repeticiones FINITAS mayores que 1, ver arriba)
    // — así que, pasado ese punto, cycleUnits/animProgress dejaban de crecer
    // para SIEMPRE, y el frame devuelto quedaba fijo aunque el propio
    // repeatCnt=0 más abajo diga expresamente "sigue en bucle sin límite".
    // Pedido explícito de Alberto: el recorrido y la reproducción de la
    // animación son dos contadores independientes — el recorrido se detiene
    // según SU propio fin configurado, la animación sigue reproduciéndose
    // hasta agotar SUS propias repeticiones (o para siempre, si son
    // infinitas), y solo coinciden si Alberto hace coincidir a propósito el
    // número de repeticiones con el número de ciclos del recorrido. Con
    // repeticiones infinitas no hay ningún límite que aplicar aquí: iterT
    // sigue creciendo sin recorte, igual que en modo 'restart'.
    // NO REPETIR: no volver a igualar _stopLimit/el recorte de iterT a
    // repeatCnt de forma incondicional — esa fue precisamente la versión
    // rota. Y NO volver a usar "vueltas completas == repeticiones" como
    // criterio de "recorrido terminado" (bug de v37.99/v37.100): el
    // recorrido SIEMPRE se detiene tras una sola vuelta completa (rawT>=1),
    // sea cual sea el nº de repeticiones de la animación — son contadores
    // independientes salvo que Alberto los haga coincidir a propósito.
    const iterT = (pathEnd === 'stop') ? (repeatCnt > 0 ? Math.min(rawT, _stopLimit - 1e-9) : rawT)
                : (pathEnd === 'rewind') ? (rawT % 2 < 1 ? rawT % 2 : 2 - rawT % 2)
                : (rawT % 1);  // restart: fracción dentro del traversal actual
    // Posición dentro del ciclo actual — respeta pausas por frame si se dispone
    // de cumTime (ver frameProgressAt); si no, reparto uniforme.
    const cycleUnits  = iterT * cycles;
    const cycleIdx    = Math.floor(cycleUnits);
    const fracInCycle = cycleUnits - cycleIdx;
    const _totalMsMp  = cumTime ? cumTime[totalF] : 0;
    const fiInCycle   = (cumTime && _totalMsMp > 0)
      ? frameProgressAt(cumTime, totalF, fracInCycle * _totalMsMp, holds)
      : fracInCycle * totalF;
    const animProgress = cycleIdx * totalF + fiInCycle;
    if (stopAtEnd) return Math.min(Math.floor(animProgress), totalF - 1);
    if (repeatCnt > 0) {
      const _done = (pathEnd === 'stop' && rawT >= _stopLimit)
                 || animProgress >= repeatCnt * totalF;
      return _done ? (circularEnd ? 0 : totalF - 1) : Math.floor(animProgress) % totalF;
    }
    return Math.floor(animProgress) % totalF;
  }

  // ── v42.21 — «Animación → Ejecutar una sola vez» (campo _motionAnimOnce de la capa) ──────────────────────────
  // Pedido de Alberto: una animación con trayectoria en modo sincronizado (ciclos «×») estaba ATADA al recorrido —
  // «Reiniciar» la volvía a empezar en cada vuelta (rawT % 1) y «Rebobinar» la reproducía hacia atrás al volver — así
  // que una animación de 1 repetición con una trayectoria en bucle infinito se reiniciaba una y otra vez. Con la opción
  // «Ejecutar una sola vez» (la otra, «Ejecutar continuamente», es el comportamiento de siempre y la predeterminada) la
  // animación se DESATA de las vueltas: cuenta sus ciclos de forma ACUMULADA desde que arranca (A = rawT × ciclos por
  // recorrido: sin envolver, sin rebotar y sin recortar, sea cual sea el «Al final de la trayectoria»), se reproduce una
  // vez y se queda en su ÚLTIMO fotograma mientras la trayectoria sigue ejecutándose como siempre.
  //   animOnceCap = ciclos de animación que se reproducen en total antes de quedarse:
  //     · «detener al final»      → 1 pasada
  //     · repeticiones finitas R  → R (las mismas que ya valían en el modo continuo)
  //     · repeticiones infinitas  → los ciclos de UN recorrido (el «×» de la trayectoria): «una sola vez» = una sola
  //       pasada del recorrido con su animación
  function animOnceCap(cycles, stopAtEnd, repeatCnt) {
    return stopAtEnd ? 1 : (repeatCnt > 0 ? repeatCnt : cycles);
  }
  function mpOnceFrame(rawT, cycles, totalF, stopAtEnd, repeatCnt, circularEnd, cumTime, holds) {
    const A   = Math.max(0, rawT) * cycles;                         // ciclos de animación transcurridos (acumulados)
    const cap = animOnceCap(cycles, stopAtEnd, repeatCnt);
    // Terminada: último fotograma, o el primero si la animación acaba en «fin circular» (solo con repeticiones finitas,
    // igual que en el modo continuo: ver animParams en editor-animctl.js).
    if (A >= cap) return (circularEnd && repeatCnt > 0 && !stopAtEnd) ? 0 : totalF - 1;
    const cycleIdx = Math.floor(A), frac = A - cycleIdx;
    const totalMs  = cumTime ? cumTime[totalF] : 0;
    const fi = (cumTime && totalMs > 0)
      ? frameProgressAt(cumTime, totalF, frac * totalMs, holds)     // respeta las pausas por fotograma (T)
      : frac * totalF;
    return Math.min(Math.floor(fi), totalF - 1);
  }
  // Progreso CRUDO del recorrido (rawT) con las pausas por fotograma (T) de la animación aplicadas en el DOMINIO DEL
  // TIEMPO: mientras la animación está en una pausa el recorrido se queda quieto (también en el tramo de vuelta de
  // «Rebobinar», porque la animación va siempre hacia delante). En cuanto la animación termina, el recorrido ya no
  // vuelve a congelarse. El congelado es la identidad en cada frontera de ciclo, así que soltarlo (en un ciclo entero:
  // por eso el redondeo hacia arriba de una cuenta fraccionaria) no produce ningún salto. Con la opción activada se
  // pasa este valor a pathPhaseAt SIN función de congelado propia (isSyncPth = false): el congelado ya está dentro.
  function onceWarpRawT(rawT, cycles, cumTime, totalF, holds, stopAtEnd, repeatCnt) {
    if (!(rawT > 0) || !cumTime || !(cycles > 0)) return rawT;
    const limit = Math.ceil(animOnceCap(cycles, stopAtEnd, repeatCnt) - 1e-9) / cycles;
    if (rawT >= limit) return rawT;
    return applyHoldFreeze(cumTime, totalF, holds, cycles, rawT);
  }

  // ── Fase de la trayectoria (stop/rewind/restart) → parámetro t con easing ──────
  // Único punto de verdad para "dado el progreso crudo rawT y el modo de fin de
  // trayectoria, ¿qué punto t (0-1, ya con easing) toca mostrar ahora?".
  // No muta nada ni programa temporizadores — quien llama decide qué hacer con
  // justStopped (marcar la capa, programar el reinicio, etc.), porque esa parte
  // sí difiere legítimamente entre editor y lector (uno usa setTimeout propio,
  // el otro un campo que consume su mismo ticker más adelante).
  //   pathEnd   : 'stop' | 'rewind' | 'restart' (por defecto)
  //   accel     : 'none' | 'start' | 'end' | 'middle'
  //   isSyncPth : true si hay animación sincronizada (aplica congelado por pausas)
  //   freezeFn  : función f(frac01) → frac01 congelada durante pausas (o identidad)
  // Devuelve { relT, justStopped }.
  function pathPhaseAt(rawT, pathEnd, accel, isSyncPth, freezeFn) {
    const freeze = freezeFn || (f => f);
    if (pathEnd === 'stop') {
      if (rawT >= 1) {
        return { relT: 0.9999, justStopped: true };
      }
      const frac = isSyncPth ? freeze(rawT % 1) : rawT;
      return { relT: easeT(frac, accel), justStopped: false };
    }
    if (pathEnd === 'rewind') {
      const cycle = rawT % 2;
      const posT0 = cycle <= 1 ? cycle : (2 - cycle);
      const posT  = isSyncPth ? freeze(posT0) : posT0;
      const isRwd = cycle > 1;
      const rwdAccel = (isRwd && accel === 'start') ? 'end'
                     : (isRwd && accel === 'end')   ? 'start'
                     : accel;
      return { relT: easeT(posT, rwdAccel), justStopped: false };
    }
    // restart (por defecto): loop, congelado durante pausas
    const frac = isSyncPth ? freeze(rawT % 1) : (rawT % 1);
    return { relT: easeT(frac, accel), justStopped: false };
  }

  // ── Aplica el desplazamiento de trayectoria a una capa (y, si forma parte de
  // un grupo, a TODOS sus compañeros de grupo — con o sin orientación
  // automática) más sus capas de dibujo asociadas (fill/pencil/watercolor).
  //
  // layers     : el array real donde viven las capas del grupo — la página que
  //              se está reproduciendo (page.layers en el visor / panel.layers
  //              en el lector / edLayers en el editor de trayectorias). SIEMPRE
  //              debe ser el array de la hoja/panel que se está reproduciendo
  //              AHORA MISMO, nunca una referencia global a "la página abierta
  //              para edición" — dos cosas que pueden no coincidir.
  // l          : la capa que lleva la trayectoria (l._motionPath).
  // memberIdxs : índices dentro de `layers` de los compañeros de grupo de l
  //              (incluye a l mismo), o null/[ ] si l va suelta.
  // rel        : { x, y } — desplazamiento en espacio de página (fracción).
  // angleDeg   : grados de rotación por orientación automática, o null.
  function applyPathOffset(layers, l, memberIdxs, rel, angleDeg, pw, ph) {
    if (!rel) return false;
    const arr = layers || [];
    const propagate = (m) => {
      const uid = m._uid || m._fillLayerId;
      if (!uid) return;
      arr.forEach(lk => {
        if ((lk.type === 'fill' || lk.type === 'pencil' || lk.type === 'watercolor'||lk.type==='oil') && lk._drawLayerId === uid) {
          lk._pathCurX = m._pathCurX; lk._pathCurY = m._pathCurY;
          if (m._pathCurRotDeg != null) lk._pathCurRotDeg = m._pathCurRotDeg; else delete lk._pathCurRotDeg;
        }
      });
    };
    const isGroup = memberIdxs && memberIdxs.length > 1;
    if (angleDeg != null && isGroup) {
      // Grupo con orientación automática activa: el grupo entero rota como un
      // solo objeto rígido — cada miembro ORBITA alrededor del centro común del
      // grupo, en vez de girar cada uno sobre su propio centro.
      let pivX = 0, pivY = 0, pivN = 0;
      memberIdxs.forEach(gi => {
        const m = arr[gi];
        if (!m || m.type === 'draw') return;
        pivX += m.x; pivY += m.y; pivN++;
      });
      if (!pivN) return false;
      pivX /= pivN; pivY /= pivN;
      const rad = angleDeg * Math.PI / 180, cosA = Math.cos(rad), sinA = Math.sin(rad);
      const pivCurX = pivX + rel.x, pivCurY = pivY + rel.y;
      memberIdxs.forEach(gi => {
        const m = arr[gi];
        if (!m) return;
        if (m.type === 'draw') {
          // No soporta rotación propia — se traslada con el grupo, sin orbitar.
          m._pathCurX = (m.x || 0.5) + rel.x;
          m._pathCurY = (m.y || 0.5) + rel.y;
          propagate(m);
          return;
        }
        const offX = (m.x - pivX) * pw, offY = (m.y - pivY) * ph;
        m._pathCurX = pivCurX + (offX * cosA - offY * sinA) / pw;
        m._pathCurY = pivCurY + (offX * sinA + offY * cosA) / ph;
        m._pathCurRotDeg = angleDeg;
        propagate(m);
      });
      return true;
    }
    if (isGroup) {
      // Grupo SIN orientación automática activa: aun así hay que mover a TODOS
      // los miembros, no solo a `l` — la traslación relativa es la misma para
      // cada uno (sin rotación/órbita, no hace falta). Sin este bloque el resto
      // del grupo se queda quieto (bug histórico ya corregido en la
      // previsualización del editor de trayectorias, ahora también aquí para
      // el visor y el lector, que hasta v38.06 lo tenían incompleto).
      memberIdxs.forEach(gi => {
        const m = arr[gi];
        if (!m) return;
        m._pathCurX = (m.x || 0.5) + rel.x;
        m._pathCurY = (m.y || 0.5) + rel.y;
        delete m._pathCurRotDeg;
        propagate(m);
      });
      return true;
    }
    // Objeto suelto (o grupo de 1, o sin memberIdxs resuelto).
    l._pathCurX = (l.x || 0.5) + rel.x;
    l._pathCurY = (l.y || 0.5) + rel.y;
    if (angleDeg != null) l._pathCurRotDeg = angleDeg; else delete l._pathCurRotDeg;
    propagate(l);
    return true;
  }

  // ── v43.19 — Conjunto de una trayectoria: grupo (groupId) + vínculo de multiselección (_mpLink) ───────────────────────
  // Petición de Alberto (2026-12-28): una trayectoria añadida con una multiselección debe afectar a TODOS sus componentes «como
  // si fuera un grupo». Sin agrupar de verdad (eso cambiaría cómo se selecciona, mueve o borra lo que él ha seleccionado), las capas
  // de esa multiselección comparten un identificador _mpLink que escribe el editor al guardar la trayectoria (y que se copia al
  // duplicar/pegar, ver _edMpRemapLinks en editor.js). El «conjunto» de una capa = ella + todo lo que comparte con ella groupId
  // o _mpLink, con cierre transitivo (un grupo dentro de una multiselección se mueve entero). Es la ÚNICA definición: el visor, el
  // lector, el control de animaciones y el editor la usan, y por eso el resultado es el mismo en los tres motores.
  // Devuelve los índices (ascendentes, incluida l) o [] si l va suelta — el mismo contrato que el memberIdxs de applyPathOffset.
  function mpMemberIdxs(layers, l) {
    if (!layers || !l) return [];
    if (!l.groupId && !l._mpLink) return [];
    const gids = new Set(), lks = new Set(), out = new Set();
    if (l.groupId) gids.add(l.groupId);
    if (l._mpLink) lks.add(l._mpLink);
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < layers.length; i++) {
        const m = layers[i];
        if (!m || out.has(i)) continue;
        if ((m.groupId && gids.has(m.groupId)) || (m._mpLink && lks.has(m._mpLink))) {
          out.add(i); grew = true;
          if (m.groupId) gids.add(m.groupId);
          if (m._mpLink) lks.add(m._mpLink);
        }
      }
    }
    return Array.from(out).sort((a, b) => a - b);
  }
  // Capa que GOBIERNA el tiempo de un conjunto con animación: la primera animación (por índice) del conjunto de l, o l misma si es
  // una animación suelta; null si en su conjunto no hay ninguna. isAnim: el predicado propio de cada motor (_edMpIsAnim / _rMpIsAnim).
  // Los miembros que no son animación no se mueven por su cuenta: los mueve la líder con applyPathOffset (todo el conjunto a la vez),
  // así el temporizador de inicio de la animación, el de la trayectoria y el orden antes/después valen para todos por igual.
  function mpLeader(layers, l, isAnim) {
    if (!l) return null;
    const idxs = mpMemberIdxs(layers, l);
    if (!idxs.length) return isAnim(l) ? l : null;
    for (let k = 0; k < idxs.length; k++) { const m = layers[idxs[k]]; if (m && isAnim(m)) return m; }
    return null;
  }

  // ── v43.19 — Secuencia animación ⇄ trayectoria: «Ejecutar antes de trayectoria» / «Ejecutar después de trayectoria» ──────
  // Petición de Alberto (2026-12-28), opciones de «Animación» del comportamiento de la trayectoria (campo _motionAnimOrder):
  //  · 'before' («antes»): se ejecuta la animación y DESPUÉS la trayectoria, con la animación quieta en su ÚLTIMO fotograma.
  //  · 'after' («después»): se ejecuta la trayectoria con la animación quieta en su PRIMER fotograma y DESPUÉS la animación.
  // Los temporizadores se cuentan desde que se llega a la hoja: el de la animación (_gcpStartDelay, S) y el de la trayectoria
  // (_motionPathDelay, D). Sin temporizador, lo segundo arranca cuando acaba lo primero. CON temporizador puede haber conflicto: en
  // «antes», la trayectoria programada para empezar cuando la animación aún no ha terminado (D < fin de la animación); en «después», la
  // animación programada para empezar antes de que acabe la trayectoria (S < fin de la trayectoria). Solo en esos casos se solapan,
  // para que se cumplan TODOS los temporizadores. Todo es función pura del instante t (ms desde que se llega a la hoja): la usan el
  // visor, el lector, la vista previa del editor y el control de animaciones (editor-animctl.js), y por eso coinciden.
  // Decisiones de diseño (documentadas en la nota de la versión): una animación con repeticiones infinitas cuenta UNA pasada (si no
  // el segundo paso no llegaría nunca); en «después», «Reiniciar» cuenta como «Detener» (se recorre una vez y se queda al final) y
  // «Rebobinar» es ida y vuelta; en la secuencia la animación y el recorrido no van atados, así que no se aplican las pausas por
  // fotograma (T) al recorrido; «reiniciar tras N s» (_gcpRestartDelay) repite la secuencia entera cuando termina.
  const SEQ_FADE_IN_MS = 300, SEQ_FADE_OUT_MS = 150;     // los mismos fundidos que usan el visor y el lector (_doStart / _animTickOne)
  // Modo de la capa ('before' | 'after') o null: sin trayectoria o con el comportamiento de siempre (continuo / una sola vez).
  // anyPath: no exige la trayectoria guardada en la capa (la vista previa del editor trabaja con la que se está dibujando).
  function seqMode(l, anyPath) {
    return (l && (anyPath || (l._motionPath && l._motionPath.length >= 2)) && (l._motionAnimOrder === 'before' || l._motionAnimOrder === 'after'))
      ? l._motionAnimOrder : null;
  }
  // Parámetros de seqEval. l = la animación (fotogramas, repeticiones, retardo de inicio, invisibilidad…); lead = la capa que gobierna
  // el recorrido del conjunto (ciclos, duración de ciclo, fin, aceleración, temporizador) — la misma l salvo en un conjunto con varias
  // animaciones. opts.noTimers: sin temporizadores ni reinicio (vista previa del editor de trayectorias). null si no hay modo.
  function seqParams(l, lead, opts) {
    lead = lead || l;
    const mode = seqMode(lead, !!(opts && opts.anyPath));
    if (!mode || !l) return null;
    const pos = v => (v > 0 ? v : 0);
    const noT = !!(opts && opts.noTimers);
    const nF  = layerTotalFrames(l);
    const cum = nF > 0 ? layerCumTimeMs(l, nF) : null;
    const C   = cum ? cum[nF] : pos(+l._motionCyclesDur);
    const nFl = layerTotalFrames(lead);
    const Cl  = nFl > 0 ? layerCumTimeMs(lead, nFl)[nFl] : (pos(+lead._motionCyclesDur) || C);
    const cycles = Math.max(1, +lead._motionCycles || 1);
    return {
      mode, nF, cum, C, holds: l._gcpFrameHolds || null,
      S: noT ? 0 : pos(+l._gcpStartDelay) * 1000,
      D: noT ? 0 : pos(+lead._motionPathDelay) * 1000,
      RD: noT ? 0 : pos(+l._gcpRestartDelay) * 1000,
      stopAtEnd: !!l._gcpStopAtEnd, R: Math.max(0, Math.ceil(+l._gcpRepeatCount || 0)), circ: !!l._gcpCircularEnd,
      invB: !!l._gcpInvisBeforeStart, invE: !!l._gcpInvisAtEnd, grad: l._gcpInvisGradual !== false,
      Tp: Math.max(1, cycles * (Cl || C)),                 // ms de UN recorrido de la trayectoria
      pathEnd: lead._motionPathEnd || 'restart', accel: lead._motionPathAccel || 'none'
    };
  }
  // Instantes (ms) de la secuencia con los temporizadores S y D dados: { startA, endA, startP, endP } (endP/endA = Infinity si no acaba).
  function seqTimes(p, S, D) {
    const dA = p.C > 0 ? (p.stopAtEnd ? 1 : Math.max(1, p.R)) * p.C : 0;     // reproducción de la animación (infinita = 1 pasada)
    let startA, endA, startP, endP;
    if (p.mode === 'after') {
      startP = D;
      endP   = startP + (p.pathEnd === 'rewind' ? 2 : 1) * p.Tp;               // un recorrido (rebobinar = ida y vuelta)
      startA = S > 0 ? S : endP;                                               // con temporizador: a su hora, aunque solape
      endA   = startA + dA;
    } else {
      startA = S;
      endA   = startA + dA;
      startP = D > 0 ? D : endA;                                               // con temporizador: a su hora, aunque solape
      endP   = p.pathEnd === 'stop' ? startP + p.Tp : Infinity;                // «Reiniciar» y «Rebobinar» no acaban nunca
    }
    return { startA, endA, startP, endP };
  }
  // Estado de la secuencia en el instante t (ms desde que se llega a la hoja):
  //   frame       fotograma de la animación
  //   fade        factor de opacidad relativa (null = la natural, 0 = invisible, 0..1 = aparición/desvanecimiento)
  //   relT        fracción de la trayectoria (0..1, con aceleración) — 0 mientras no ha empezado
  //   pathStarted / pathStopped / animPhase (0 espera · 1 reproduciendo · 2 terminada) / done (todo acabado) / run (0 = primera vez)
  function seqEval(p, t) {
    let tt = t > 0 ? t : 0, S = p.S, D = p.D, run = 0;
    let T = seqTimes(p, S, D);
    const E1 = Math.max(T.endA, T.endP);
    if (p.RD > 0 && isFinite(E1) && tt >= E1 + p.RD) {
      // Reinicio automático: vuelve a empezar la secuencia SIN el temporizador de la trayectoria; el de la animación solo se repite
      // si es «invisible hasta el inicio» (el mismo criterio que el reinicio de una animación suelta, ver animParams → SD2).
      S = (p.invB && p.S > 0) ? p.S : 0; D = 0;
      T = seqTimes(p, S, D);
      const per = Math.max(T.endA, T.endP) + p.RD, x = tt - (E1 + p.RD);
      run = 1 + Math.floor(x / per);
      tt = x % per;
    }
    // — fotograma —
    let frame = 0;
    if (p.nF > 0) {
      if (tt >= T.endA) frame = (p.circ && !p.stopAtEnd && p.R > 0) ? 0 : p.nF - 1;
      else if (tt >= T.startA && p.cum && p.C > 0)
        frame = Math.min(Math.floor(frameProgressAt(p.cum, p.nF, (tt - T.startA) % p.C, p.holds)), p.nF - 1);
    }
    // — opacidad: invisible hasta el inicio (solo con retardo) y desvanecimiento al final (solo con repeticiones finitas) —
    let fade = null;
    if (p.invB && S > 0) {
      if (tt < T.startA) fade = 0;
      else if (p.grad && tt - T.startA < SEQ_FADE_IN_MS) fade = (tt - T.startA) / SEQ_FADE_IN_MS;
    }
    if (p.invE && p.R > 0 && tt >= T.endA) fade = p.grad ? Math.max(0, 1 - (tt - T.endA) / SEQ_FADE_OUT_MS) : 0;
    // — trayectoria —
    let relT = 0, pathStopped = false;
    const pathStarted = tt >= T.startP;
    if (pathStarted) {
      const x = (tt - T.startP) / p.Tp;
      if (p.mode === 'after') {
        const rw = p.pathEnd === 'rewind', lim = rw ? 2 : 1;
        pathStopped = x >= lim;
        relT = pathPhaseAt(Math.min(x, lim), rw ? 'rewind' : 'stop', p.accel, false, null).relT;
      } else {
        const ph = pathPhaseAt(x, p.pathEnd, p.accel, false, null);
        relT = ph.relT; pathStopped = !!ph.justStopped;
      }
    }
    const E = Math.max(T.endA, T.endP);
    return {
      frame, fade, relT, pathStarted, pathStopped,
      animPhase: tt < T.startA ? 0 : (tt < T.endA ? 1 : 2),
      done: !(p.RD > 0) && isFinite(E) && tt >= E, run, T, tt
    };
  }
  // ms (desde que se llega a la hoja) hasta que TERMINA lo que tiene final en la secuencia, 0 = nada que esperar (lo usa el bloqueo
  // de avance del lector). Como en el resto de casos: lo que se reinicia solo no bloquea, y un recorrido que reinicia o rebobina en
  // «antes» no acaba (solo cuenta el final de la animación).
  function seqGateEndMs(p) {
    if (!p || p.RD > 0) return 0;
    const T = seqTimes(p, p.S, p.D);
    let e = 0;
    if (p.C > 0 && isFinite(T.endA)) e = Math.max(e, T.endA);
    if (isFinite(T.endP)) e = Math.max(e, T.endP);
    return e;
  }

  // ── v42.90 — Bloqueo de avance del lector: ¿cuánto falta para que TERMINE lo que anima una capa? ──────────────────────
  // Petición de Alberto: durante la lectura se pasaban hojas antes de que sus animaciones se hubieran reproducido; si la hoja tiene
  // animaciones que NO son infinitas, no se debe poder avanzar hasta que acaben (reader/reader.js, _rAnimGateArm). Esta función decide,
  // para UNA capa, cuántos ms faltan (contados desde ctx.now) hasta que acabe todo lo que tiene final; 0 = nada con final (sin
  // animación, o infinita) → esa capa no bloquea. Es matemática pura: lee los campos de la capa y no escribe nada. Replica los criterios
  // del propio motor del lector (_animTickOne y el bloque de trayectorias de _readerGifTick), que son los que deciden cuándo termina de verdad:
  //   · Animación de fotogramas (APNG / GCP «por instrucciones» / animación dentro de un texto) que NO va gobernada por una trayectoria
  //     sincronizada: termina tras «detener al final» (1 pasada) o tras N repeticiones (_gcpRepeatCount > 0); con 0 (infinito) no termina
  //     nunca. Si además tiene «reiniciar tras N s» (_gcpRestartDelay) vuelve a empezar sola → tampoco. Antes de empezar espera su
  //     retardo de inicio (_animStartAt). Un GIF importado se repite sin fin en el lector (no tiene repeticiones): no termina.
  //   · Trayectoria (_motionPath): solo termina con «Al final: detener» (_motionPathEnd 'stop'); «reiniciar» y «rebobinar» son bucles.
  //     Dura longitud ÷ velocidad (px/s) o, sincronizada con la animación (_motionCycles), ciclos × duración de un ciclo.
  //   · Trayectoria sincronizada + «Ejecutar una sola vez» (_motionAnimOnce): la animación se reproduce sus ciclos y se queda quieta
  //     aunque el recorrido siga en bucle; esa parte sí tiene final.
  //   · Si la capa tiene varias cosas con final, termina cuando acaba la última.
  // ctx: { now (ms, el mismo reloj que usa el motor: Date.now()), pw, ph (dimensiones de la hoja en px, para la longitud del recorrido) }.
  // El estado que lee (_animIdx, _animPlayCount, _animStartAt, _pathStartTime, _pathStopped…) es el que deja _resetPanelAnims al llegar a
  // la hoja (recién reiniciado); leerlo en vez de suponerlo permite también las animaciones de un texto, que NO se reinician al llegar.
  function finiteRemainingMs(la, ctx) {
    if (!la) return 0;
    const now = (ctx && ctx.now) || Date.now();
    const pw = (ctx && ctx.pw) || 360, ph = (ctx && ctx.ph) || 780;
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    const sumTo = (arr, n) => { let t = 0; for (let i = 0; i < n && i < arr.length; i++) t += arr[i]; return t; };

    const nFr       = (la._animFrames && la._animFrames.length) || 0;
    const frameAnim = !!la._animReady && nFr > 1;                       // motor _animTickOne
    const hasPath   = !!(la._motionPath && la._motionPath.length >= 2);
    const stopAtEnd = !!la._gcpStopAtEnd;
    const rep       = Math.max(0, Math.floor(num(la._gcpRepeatCount, 0)));
    const rd        = num(la._gcpRestartDelay, 0);
    const totalF    = layerTotalFrames(la);
    const cycleMs   = totalF > 0 ? layerCumTimeMs(la, totalF)[totalF] : 0;
    const cycles    = num(la._motionCycles, NaN);
    const sync      = hasPath && cycleMs > 0 && la._motionCycles != null;  // el recorrido manda sobre los fotogramas
    const pathEnd   = la._motionPathEnd || 'restart';
    let end = 0;

    // v43.19 — «Ejecutar antes / después de trayectoria»: el final lo da la secuencia (AnimClock.seqEval); el estado que lee es el
    // instante al que se llegó a la hoja (_seqT0, lo fija _resetPanelAnims). Un miembro que no es animación de un conjunto con
    // animación no cuenta por su cuenta: lo mueve la animación líder (ver mpLeader).
    if (hasPath && !frameAnim && ctx && ctx.layers && mpLeader(ctx.layers, la, m => layerTotalFrames(m) > 0)) return 0;
    if (frameAnim && seqMode(la) && la._seqT0 != null) {
      const sp = seqParams(la, la);
      const left = sp ? seqGateEndMs(sp) - (now - la._seqT0) : 0;
      return left > 0 ? left : 0;
    }

    // — Animación de fotogramas libre (no gobernada por una trayectoria sincronizada) —
    if (frameAnim && !sync && (stopAtEnd || rep > 0)) {
      if (rd > 0) return 0;                          // al terminar vuelve a empezar sola (y arrastra la trayectoria): no acaba nunca
      const def = num(la._gcpFrameDelay, 0) || 100;
      const d   = Array.from(la._animFrames, f => (f && f.delay) || def);   // el mismo retardo que usa el motor por fotograma
      const one = sumTo(d, d.length);
      const passes = stopAtEnd ? 1 : rep;
      const idx = Math.min(Math.max(0, la._animIdx | 0), d.length);
      const left = passes * one - ((la._animPlayCount | 0) * one + sumTo(d, idx));
      const wait = la._animStartAt ? Math.max(0, la._animStartAt - now) : 0;
      if (left > 0) end = Math.max(end, wait + left);
    }

    // — Trayectoria —
    if (hasPath && !la._pathStopped) {
      let durMs = 0;
      if (sync) {
        if (pathEnd === 'stop' && rd > 0) return 0;  // tras detenerse el motor la reinicia (FIX6): bucle
        if (pathEnd === 'stop' && cycles > 0) durMs = Math.max(durMs, cycles * cycleMs);
        if (la._motionAnimOnce && cycles > 0) durMs = Math.max(durMs, animOnceCap(cycles, stopAtEnd, rep) * cycleMs);
      } else if (pathEnd === 'stop') {
        const speed = num(la._motionSpeed, 0) || 100;                         // el motor usa «|| 100»
        if (speed > 0) durMs = pathArcLengthPx(la._motionPath, !!la._motionPathClosed, pw, ph) / speed * 1000;
      }
      if (durMs > 0) {
        // Arranque: _pathStartTime (puede estar en el futuro: temporizador de la trayectoria) o, mientras vale null, el retardo de
        // inicio de la animación (_animStartAt) o ya.
        // v43.19: con temporizador de la trayectoria de la animación (_pathDueAt) arrancan juntas a la hora mayor de los dos
        const startAt = (la._pathStartTime != null) ? la._pathStartTime : Math.max(la._animStartAt || now, la._pathDueAt || 0);
        end = Math.max(end, startAt + durMs - now);
      }
    }
    return (isFinite(end) && end > 0) ? end : 0;
  }

  return {
    bezierSampleClosed, pinOrigin, pathPositionAt, pathTangentDeg, pathOrientDelta, pathArcLengthPx,
    easeT, layerCumTimeMs, getCycleDurationMs, layerTotalFrames, frameProgressAt,
    applyHoldFreeze, mpSyncFrame, animOnceCap, onceWarpRawT, pathPhaseAt, applyPathOffset, finiteRemainingMs,
    mpMemberIdxs, mpLeader, seqMode, seqParams, seqTimes, seqEval, seqGateEndMs
  };
})();

if (typeof window !== 'undefined') window.AnimClock = AnimClock;
