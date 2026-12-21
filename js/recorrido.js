/* ==========================================================================
   RECORRIDO: secuencia de imágenes del modelo 3D controlada por el scroll
   --------------------------------------------------------------------------
   1. Lee assets/frames/manifest.json (o, si aún no existe, el de ejemplo).
   2. Reparte el scroll por tramos y añade una pausa en cada parada.
   3. Carga las imágenes por tramos y en orden (primero una de cada 8, luego
      el resto), dando prioridad al tramo en el que está el visitante.
   4. Dibuja en un canvas la imagen que toca y sincroniza los textos, el reloj
      del día y el momento de oscuro.
   No hay que tocar nada aquí para cambiar a las imágenes finales.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------------- Ajustes ---------------- */
  var AJUSTES = {
    pantallasMovimiento: 15,   // pantallas de scroll para recorrer todas las imágenes
    minimoPorTramo: 1.1,       // pantallas mínimas por tramo
    pausa: 0.5,                // pantallas que dura cada parada (un bloque puede pedir otra con data-pausa)
    pausaOscuro: 1.2,          // pantallas que dura el oscuro de la función
    fundido: 0.22,             // pantallas que tarda un texto en aparecer o irse
    horaFinal: "01:00",        // hora al final del recorrido
    cargasSimultaneas: 6,      // descargas a la vez
    ventanaDelante: 28,        // imágenes descomprimidas por delante de la actual
    ventanaAtras: 10,          // y por detrás
    margenLiberar: 16,         // se liberan las que quedan más lejos que esto
    decodSimultaneas: 4,       // imágenes que se descomprimen a la vez
    rutas: ["assets/frames/", "assets/frames_ejemplo/"],
    // En pantallas pequeñas (móvil) se cargan las mismas imágenes a 1280x720
    movil: { ruta: "assets/frames_movil/", resolucion: [1280, 720] }
  };
  var rutaForzada = false;

  // Para pruebas: index.html?frames=assets/otra_carpeta/ usa esa carpeta primero
  try {
    var q = new URLSearchParams(location.search).get("frames");
    if (q && /^[\w\/.-]+$/.test(q) && q.indexOf("..") < 0) { AJUSTES.rutas.unshift(q.replace(/\/?$/, "/")); rutaForzada = true; }
  } catch (e) {}

  var D = window.TENORIO || {};
  // index.html?diagnostico muestra en el pie el estado de las imágenes
  if (/[?&]diagnostico\b/.test(location.search)) document.documentElement.setAttribute("data-diagnostico", "");
  var reducido = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var lienzo = $("#lienzo"), ctx = lienzo.getContext("2d", { alpha: false });
  var recorridoEl = $("#recorrido"), escena = $("#escena"), oscuroEl = $("#oscuro");
  var sobretitulo = $("#sobretitulo");
  var relojHora = $("#relojHora"), relojTramo = $("#relojTramo"), rail = $("#rail");
  var cargador = $("#cargador"), barraCarga = $("#cargadorBarra"), estadoCarga = $("#cargadorEstado");

  var M = null;            // manifiesto normalizado
  var base = "";           // carpeta del manifiesto
  var plan = null;         // puntos clave del scroll
  var imgs = [];           // imgs[t][i] -> Image (i desde 0)
  var listas = [];         // listas[t][i] -> true si está decodificada
  var actual = { t: 0, i: 0, u: 0 };
  var dibujado = { g: -1 };
  var lenis = null, trigger = null;

  /* ---------------- 1. Manifiesto ---------------- */
  function cargarScript(src) {
    return new Promise(function (ok, mal) {
      var s = document.createElement("script");
      s.src = src + "?v=" + Date.now();
      s.onload = function () { ok(); };
      s.onerror = function () { s.remove(); mal(new Error("sin " + src)); };
      document.head.appendChild(s);
    });
  }
  function leerManifiesto(i, intentos) {
    intentos = intentos || 0;
    if (i >= AJUSTES.rutas.length) return Promise.reject(new Error("No hay manifiesto"));
    var ruta = AJUSTES.rutas[i];
    var intento;
    if (location.protocol === "file:") {
      window.__MANIFIESTO__ = null;
      intento = cargarScript(ruta + "manifest.js").then(function () {
        if (!window.__MANIFIESTO__) throw new Error("vacío");
        return window.__MANIFIESTO__;
      });
    } else {
      intento = fetch(ruta + "manifest.json", { cache: "no-cache" }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    }
    return intento.then(function (m) {
      base = ruta;
      return m;
    }).catch(function (err) {
      // Un manifiesto a medio escribir (JSON cortado) se vuelve a pedir antes de pasar al de ejemplo
      if (err && err.name === "SyntaxError" && intentos < 3) {
        return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () { return leerManifiesto(i, intentos + 1); });
      }
      return leerManifiesto(i + 1);
    });
  }

  function minutos(h) {
    var m = /(\d{1,2})[:.h](\d{2})/.exec(String(h || ""));
    if (!m) return null;
    var v = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    if (v < 6 * 60) v += 24 * 60; // pasada la medianoche
    return v;
  }
  function fmtHora(v) {
    v = Math.round(v) % (24 * 60);
    var h = Math.floor(v / 60), mi = v % 60;
    return (h < 10 ? "0" : "") + h + ":" + (mi < 10 ? "0" : "") + mi;
  }
  var HORAS_DEFECTO = [ "09:40", "09:55", "10:00", "17:30", "18:30", "21:00", "21:15", "00:30" ];

  function normalizar(m) {
    var lista = m.tramos || m.secuencias || [];
    var fmt = String(m.formato || m.extension || "webp").replace(".", "");
    var res = m.resolucion || m.resolución || [m.ancho, m.alto];
    if (typeof res === "string") res = res.split(/[x×]/).map(Number);
    var tramos = lista.map(function (t, k) {
      var id = String(t.id || t.carpeta || ("t" + (k + 1)));
      var num = parseInt((/^t(\d+)/i.exec(id) || [0, k + 1])[1], 10);
      var n = parseInt(t.imagenes || t.n_imagenes || t.num_imagenes || t.frames || t.n || 0, 10);
      // Cada parada puede ser un número de imagen (1..n) o un objeto
      // { "imagen": 150, "id": "barras", "lado": "der" }: el id la une al bloque
      // de texto con data-id igual, y el lado (izq, der o centro) coloca su texto.
      var info = {};
      var par = (t.paradas || []).map(function (p) {
        if (p && typeof p === "object") {
          var f = Math.round(+(p.imagen != null ? p.imagen : p.fotograma != null ? p.fotograma : p.f != null ? p.f : p.n));
          if (f >= 1 && f <= n) info[f] = { id: String(p.id || p.bloque || p.nombre || ""), lado: String(p.lado || "") };
          return f;
        }
        return Math.round(+p);
      }).filter(function (p) { return p >= 1 && p <= n; });
      par = par.filter(function (p, i) { return par.indexOf(p) === i; }).sort(function (a, b) { return a - b; });
      var osc = t.oscuro && t.oscuro.length === 2 ? [Math.max(1, +t.oscuro[0]), Math.min(n, +t.oscuro[1])] : null;
      return {
        id: id, num: num, n: n, paradas: par, info: info, oscuro: osc,
        titulo: (D.nombresTramos && D.nombresTramos["t" + num]) || t.titulo || t.título || id,
        frase: t.frase || "",
        hora: minutos(D.horasTramos && D.horasTramos["t" + num]) != null ? minutos(D.horasTramos["t" + num])
          : minutos(t.hora) != null ? minutos(t.hora) : minutos(HORAS_DEFECTO[num - 1] || "10:00"),
        carpeta: String(t.carpeta || id).replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop(),
        formato: String(t.formato || fmt).replace(".", "")
      };
    }).filter(function (t) { return t.n > 0; });
    tramos.sort(function (a, b) { return a.num - b.num; });
    return { calidad: m.calidad || m.calidad_imagenes || "", resolucion: res, tramos: tramos };
  }

  /* ---------------- 2. Plan del scroll ---------------- */
  function construirPlan() {
    var total = M.tramos.reduce(function (s, t) { return s + t.n; }, 0);
    var puntos = [];   // {u, t, f} f = imagen local (1..n), con interpolación lineal entre puntos del mismo tramo
    var pausas = [];   // {t, j, u0, u1, f}
    var oscuros = [];  // {u0, u1}
    var tramosU = [];  // {u0, u1}
    var bloques = $$(".bloque");
    var u = 0;

    // Bloques unidos por id a una parada del manifiesto (pueden cambiar de tramo)
    var porId = {};
    M.tramos.forEach(function (T) {
      Object.keys(T.info).forEach(function (f) { if (T.info[f].id) porId[T.info[f].id] = { num: T.num, f: +f, lado: T.info[f].lado }; });
    });
    bloques.forEach(function (b) {
      var id = b.getAttribute("data-id"), m = id && porId[id];
      b._union = m && b.hasAttribute("data-parada") && b.getAttribute("data-parada") !== "inicio" ? m : null;
      b._tramo = b._union ? b._union.num : +b.getAttribute("data-tramo");
      if (b._union && /^(izq|der|centro)$/.test(b._union.lado)) b.setAttribute("data-lado", b._union.lado);
    });

    M.tramos.forEach(function (T, ti) {
      var enOscuro = function (p) { return T.oscuro && p >= T.oscuro[0] && p <= T.oscuro[1]; };
      var inicio = bloques.some(function (b) { return b._tramo === T.num && b.getAttribute("data-parada") === "inicio"; });
      // Bloques que van por id y bloques que van por orden (data-parada 0, 1, 2...)
      var unidos = bloques.filter(function (b) { return b._union && b._union.num === T.num; });
      var enOrden = bloques.filter(function (b) {
        var v = b.getAttribute("data-parada");
        return !b._union && b._tramo === T.num && v !== null && v !== "inicio";
      }).sort(function (a, b) { return +a.getAttribute("data-parada") - +b.getAttribute("data-parada"); });
      var fUnidos = unidos.map(function (b) { return b._union.f; });
      var libres = T.paradas.filter(function (p) { return !enOscuro(p) && !(inicio && p === 1) && fUnidos.indexOf(p) < 0; });
      // Si el manifiesto trae menos paradas que textos, se reparten las que faltan
      var ocupadas = libres.concat(fUnidos);
      for (var k = libres.length; k < enOrden.length; k++) {
        var cand = Math.round(1 + (T.n - 1) * (k + 1) / (enOrden.length + 1)), intentos = 0;
        while ((ocupadas.indexOf(cand) >= 0 || enOscuro(cand) || (inicio && cand === 1)) && intentos++ < T.n) cand = cand % T.n + 1;
        libres.push(cand); ocupadas.push(cand);
      }
      libres.sort(function (a, b) { return a - b; });
      var bloqueDe = {};
      enOrden.forEach(function (b, k) { bloqueDe[libres[k]] = b; });
      unidos.forEach(function (b) { bloqueDe[b._union.f] = b; });
      var par = libres.concat(fUnidos).filter(function (p, i, l) { return l.indexOf(p) === i; }).sort(function (a, b) { return a - b; });
      T.inicio = inicio;
      var bloqueInicio = bloques.filter(function (b) { return b._tramo === T.num && b.getAttribute("data-parada") === "inicio"; })[0];
      var durPausa = function (b) {
        var v = b && parseFloat(b.getAttribute("data-pausa"));
        return v > 0 ? v : AJUSTES.pausa;
      };
      var mov = Math.max(AJUSTES.minimoPorTramo, AJUSTES.pantallasMovimiento * T.n / total);
      var r = T.n > 1 ? mov / (T.n - 1) : 0;
      var u0 = u, f = 1;
      puntos.push({ u: u, t: ti, f: 1 });

      var eventos = par.map(function (p, j) { return { f: p, tipo: "parada", j: j, b: bloqueDe[p] }; });
      if (inicio) eventos.push({ f: 1, tipo: "parada", j: "inicio", b: bloqueInicio });
      if (T.oscuro) eventos.push({ f: T.oscuro[0], tipo: "oscuro", fin: T.oscuro[1] });
      eventos.sort(function (a, b) { return a.f - b.f || (a.j === "inicio" ? -1 : b.j === "inicio" ? 1 : 0) || (a.tipo === "oscuro" ? 1 : -1); });

      eventos.forEach(function (ev) {
        if (ev.f < f) return;
        u += (ev.f - f) * r; f = ev.f;
        puntos.push({ u: u, t: ti, f: f });
        if (ev.tipo === "parada") {
          var dp = durPausa(ev.b);
          pausas.push({ t: ti, num: T.num, j: ev.j, u0: u, u1: u + dp, f: f, b: ev.b || null });
          u += dp;
          puntos.push({ u: u, t: ti, f: f });
        } else {
          oscuros.push({ u0: u, u1: u + AJUSTES.pausaOscuro });
          u += AJUSTES.pausaOscuro; f = ev.fin;
          puntos.push({ u: u, t: ti, f: f });
        }
      });
      u += (T.n - f) * r;
      puntos.push({ u: u, t: ti, f: T.n });
      tramosU.push({ u0: u0, u1: u });
    });

    // Bloques de texto -> ventana de visibilidad
    var vis = bloques.map(function (b) {
      var num = b._tramo;
      var ti = M.tramos.findIndex(function (T) { return T.num === num; });
      if (ti < 0) return { el: b, u0: -9, u1: -9 };
      if (b.hasAttribute("data-parada")) {
        var p = pausas.filter(function (q) { return q.b === b; })[0];
        if (p) return { el: b, u0: p.u0, u1: p.u1, pausa: p };
      }
      var tu = tramosU[ti], L = tu.u1 - tu.u0;
      return { el: b, u0: tu.u0 + L * 0.3, u1: tu.u0 + L * 0.62 };
    });

    return { U: u, puntos: puntos, pausas: pausas, oscuros: oscuros, tramosU: tramosU, vis: vis };
  }

  function estadoEn(u) {
    var P = plan.puntos, lo = 0, hi = P.length - 1;
    if (u <= P[0].u) return { t: P[0].t, f: P[0].f };
    if (u >= P[hi].u) return { t: P[hi].t, f: P[hi].f };
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (P[mid].u <= u) lo = mid; else hi = mid; }
    var a = P[lo], b = P[hi];
    if (a.t !== b.t) return { t: b.t, f: b.f };
    var k = b.u > a.u ? (u - a.u) / (b.u - a.u) : 0;
    return { t: a.t, f: a.f + (b.f - a.f) * k };
  }

  /* ---------------- 3. Carga de imágenes ----------------
     Con servidor (http): cada imagen se descarga como Blob y solo se descomprimen
     (ImageBitmap, fuera del hilo principal) las que están cerca de la posición
     actual; las lejanas se liberan. Así dibujar cuesta unos 2 ms y no 35 ms.
     Con doble clic (file://): se usan elementos <img>, más simple y algo más lento. */
  var modoBlob = location.protocol !== "file:" && !!window.fetch && !!window.createImageBitmap;
  function ruta(t, i) {
    var T = M.tramos[t], n = String(i + 1);
    while (n.length < 4) n = "0" + n;
    return base + T.carpeta + "/" + n + "." + T.formato;
  }
  var cola = [], enCurso = 0, cargadas = 0, totalImgs = 0;
  var offs = [];            // índice global de la primera imagen de cada tramo
  var bms = {}, decod = {}, decodEnCurso = 0, gActual = 0, dir = 1;
  var intentos = {};        // reintentos por imagen (descargas o decodificaciones fallidas)
  var generacion = 0;       // cambia cuando cambia el tamaño al que se descomprimen las imágenes
  function reintentar(t, i) {
    var k = t + "_" + i;
    intentos[k] = (intentos[k] || 0) + 1;
    if (intentos[k] > 3) return;
    setTimeout(function () { cola[t].push(i); bombear(); }, 1000 * intentos[k]);
  }
  function gIdx(t, i) { return offs[t] + i; }
  function tiDe(g) {
    for (var t = M.tramos.length - 1; t >= 0; t--) if (g >= offs[t]) return { t: t, i: g - offs[t] };
    return { t: 0, i: 0 };
  }
  function prepararColas() {
    // Para cada tramo, orden progresivo: 1 de cada 8, luego 4, 2 y todas.
    cola = M.tramos.map(function (T) {
      var orden = [], visto = {};
      [8, 4, 2, 1].forEach(function (paso) {
        for (var i = 0; i < T.n; i += paso) if (!visto[i]) { visto[i] = 1; orden.push(i); }
        if (!visto[T.n - 1]) { visto[T.n - 1] = 1; orden.push(T.n - 1); }
      });
      return orden;
    });
    imgs = M.tramos.map(function (T) { return new Array(T.n); });
    listas = M.tramos.map(function (T) { return new Array(T.n); });
    offs = []; totalImgs = 0;
    M.tramos.forEach(function (T) { offs.push(totalImgs); totalImgs += T.n; });
  }
  function siguienteTrabajo() {
    // Prioridad: tramo actual, el siguiente, el anterior y luego el resto en orden.
    var orden = [actual.t, actual.t + 1, actual.t - 1];
    for (var k = 0; k < M.tramos.length; k++) orden.push(k);
    for (var o = 0; o < orden.length; o++) {
      var t = orden[o];
      if (t < 0 || t >= cola.length) continue;
      if (cola[t].length) return { t: t, i: cola[t].shift() };
    }
    return null;
  }
  function bombear() {
    while (enCurso < AJUSTES.cargasSimultaneas) {
      var job = siguienteTrabajo();
      if (!job) return;
      enCurso++;
      cargarUna(job.t, job.i);
    }
  }
  function terminada(t, i, dato) {
    enCurso--;
    if (dato) {
      imgs[t][i] = dato; listas[t][i] = true; cargadas++;
      if (modoBlob) ventana(); else if (t === actual.t) pedirDibujo();
      if (!modoBlob && (!M.resolucion || !M.resolucion[0]) && dato.naturalWidth) {
        M.resolucion = [dato.naturalWidth, dato.naturalHeight];
        ajustarLienzo();
      }
    } else reintentar(t, i);
    progresoCarga();
    bombear();
  }
  function cargarUna(t, i) {
    if (modoBlob) {
      fetch(ruta(t, i)).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.blob();
      }).then(function (b) { terminada(t, i, b); }, function () { terminada(t, i, null); });
      return;
    }
    var im = new Image();
    im.decoding = "async";
    im.onload = function () {
      if (im.decode) im.decode().then(function () { terminada(t, i, im); }, function () { terminada(t, i, im); });
      else terminada(t, i, im);
    };
    im.onerror = function () { terminada(t, i, null); };
    im.src = ruta(t, i);
  }

  /* Ventana de imágenes descomprimidas alrededor de la posición actual */
  // Tamaño de la ventana según lo que ocupa cada imagen descomprimida (unos 400 MB como máximo)
  var VENT = { del: AJUSTES.ventanaDelante, atr: AJUSTES.ventanaAtras, m: AJUSTES.margenLiberar };
  function calcularVentana() {
    var op = opcionesBitmap(), r = M && M.resolucion;
    var w = op ? op.resizeWidth : (r && r[0]) || 1920, h = op ? op.resizeHeight : (r && r[1]) || 1080;
    var cabe = Math.floor(400e6 / (w * h * 4));
    var pide = AJUSTES.ventanaDelante + AJUSTES.ventanaAtras + 2 * AJUSTES.margenLiberar;
    var k = Math.min(1, cabe / pide);
    VENT = { del: Math.max(8, Math.round(AJUSTES.ventanaDelante * k)), atr: Math.max(3, Math.round(AJUSTES.ventanaAtras * k)), m: Math.max(4, Math.round(AJUSTES.margenLiberar * k)) };
  }
  function limites() {
    var del = VENT.del, atr = VENT.atr;
    return dir > 0 ? [gActual - atr, gActual + del] : [gActual - del, gActual + atr];
  }
  function ventana() {
    if (!modoBlob || !M) return;
    var L = limites(), m = VENT.m;
    Object.keys(bms).forEach(function (k) {
      k = +k;
      if (k < L[0] - m || k > L[1] + m) { bms[k].close(); delete bms[k]; }
    });
    var del = VENT.del, atr = VENT.atr;
    for (var d = 0; d <= del && decodEnCurso < AJUSTES.decodSimultaneas; d++) {
      pedirBitmap(gActual + dir * d);
      if (d % 2 === 1 && (d + 1) / 2 <= atr) pedirBitmap(gActual - dir * ((d + 1) / 2));
    }
  }
  function opcionesBitmap() {
    var r = M.resolucion;
    if (!r || !r[0]) return undefined;
    var s = Math.max(lienzo.width / r[0], lienzo.height / r[1]);
    if (s > 0.9) return undefined; // el lienzo es igual o mayor: sin redimensionar
    return { resizeWidth: Math.round(r[0] * s), resizeHeight: Math.round(r[1] * s), resizeQuality: "high" };
  }
  function pedirBitmap(g) {
    if (g < 0 || g >= totalImgs || bms[g] || decod[g] || decodEnCurso >= AJUSTES.decodSimultaneas) return;
    var p = tiDe(g), blob = imgs[p.t] && imgs[p.t][p.i];
    if (!blob) return;
    decod[g] = 1; decodEnCurso++;
    var op = opcionesBitmap(), gen = generacion;
    (op ? createImageBitmap(blob, op) : createImageBitmap(blob)).then(function (bm) {
      delete decod[g]; decodEnCurso--;
      if (gen !== generacion) { bm.close(); ventana(); return; }
      if ((!M.resolucion || !M.resolucion[0]) && !op) { M.resolucion = [bm.width, bm.height]; ajustarLienzo(); }
      var L = limites(), m = VENT.m;
      if (g < L[0] - m || g > L[1] + m) bm.close();
      else {
        bms[g] = bm;
        if (Math.abs(g - gIdx(actual.t, actual.i)) <= VENT.atr) pedirDibujo();
      }
      if (!listo) progresoCarga();
      ventana();
    }, function () {
      // Imagen corrupta o a medio escribir: se descarta y se vuelve a descargar (hasta 3 veces)
      delete decod[g]; decodEnCurso--;
      if (imgs[p.t][p.i]) { imgs[p.t][p.i] = null; listas[p.t][p.i] = false; cargadas--; reintentar(p.t, p.i); }
      ventana();
    });
  }

  var listo = false, t0 = performance.now();
  function progresoCarga() {
    if (listo) return actualizarPie();
    // Se abre cuando el tramo en el que está el visitante tiene 1 de cada 8 imágenes
    var t = actual.t, T = M.tramos[t], Lt = listas[t];
    var necesarias = Math.ceil(T.n / 8) + 1, tengo = 0;
    for (var i = 0; i < T.n; i += 8) if (Lt[i]) tengo++;
    if (Lt[T.n - 1]) tengo++;
    var p = Math.min(1, tengo / necesarias);
    barraCarga.style.transform = "scaleX(" + p.toFixed(3) + ")";
    var primera = modoBlob ? cercanaBitmap(gActual) >= 0 : Lt.some(Boolean);
    var hayAlguna = cargadas > 0;
    if ((p >= 1 && primera) || (hayAlguna && performance.now() - t0 > 6000)) abrir();
  }
  function abrir() {
    if (listo) return;
    listo = true;
    estadoCarga.textContent = "Adelante";
    document.body.classList.remove("cargando");
    document.body.classList.add("abierto");
    pedirDibujo();
    setTimeout(function () { cargador.setAttribute("hidden", ""); }, 1400);
    actualizarPie();
  }
  function actualizarPie() {
    var pie = $("#estadoImagenes");
    if (!pie || !M) return;
    var cal = String(M.calidad).toLowerCase();
    var r = M.resolucion && M.resolucion[0] ? M.resolucion[0] + "x" + M.resolucion[1] : "";
    pie.textContent = "Recorrido: " + totalImgs + " imágenes" + (r ? " de " + r : "") +
      (cal ? ", versión " + cal : "") + (base.indexOf("ejemplo") >= 0 ? " (ejemplo provisional)" : "") +
      (cargadas < totalImgs ? ". Cargadas " + cargadas + "." : ".");
  }

  /* ---------------- 4. Dibujo ---------------- */
  var pendiente = false;
  function pedirDibujo() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(dibujar);
  }
  function cercana(t, i) {
    var L = listas[t];
    if (!L) return -1;
    if (L[i]) return i;
    for (var d = 1; d < L.length; d++) {
      if (i - d >= 0 && L[i - d]) return i - d;
      if (i + d < L.length && L[i + d]) return i + d;
    }
    return -1;
  }
  function cercanaBitmap(g) {
    if (bms[g]) return g;
    for (var d = 1; d <= 40; d++) {
      if (bms[g - dir * d]) return g - dir * d;
      if (bms[g + dir * d]) return g + dir * d;
    }
    return -1;
  }
  var fundidoMovil = null;
  function pintar(fuente, iw, ih) {
    var cw = lienzo.width, ch = lienzo.height;
    // Móvil en vertical: la imagen ocupa la parte de arriba (se ve más ancha y el
    // centro de la escena queda por encima de los textos, que van abajo).
    var vertical = ch > cw * 1.15;
    var s = vertical ? Math.max(cw / iw, ch * 0.72 / ih) : Math.max(cw / iw, ch / ih), w = iw * s, h = ih * s;
    if (!vertical) { ctx.drawImage(fuente, (cw - w) / 2, (ch - h) / 2, w, h); return; }
    ctx.fillStyle = "#08090c";
    ctx.fillRect(0, h - 2, cw, ch - h + 2);
    ctx.drawImage(fuente, (cw - w) / 2, 0, w, h);
    if (!fundidoMovil || fundidoMovil.h !== h) {
      var gr = ctx.createLinearGradient(0, h * 0.78, 0, h);
      gr.addColorStop(0, "rgba(8, 9, 12, 0)"); gr.addColorStop(1, "rgba(8, 9, 12, 1)");
      fundidoMovil = { h: h, g: gr };
    }
    ctx.fillStyle = fundidoMovil.g;
    ctx.fillRect(0, h * 0.78, cw, h * 0.22 + 1);
  }
  function dibujar() {
    pendiente = false;
    var quiero = gIdx(actual.t, actual.i), g;
    if (modoBlob) {
      g = cercanaBitmap(quiero);
      if (g < 0 || dibujado.g === g) { if (g !== quiero) pedirDibujoLuego(); return; }
      var bm = bms[g];
      pintar(bm, bm.width, bm.height);
    } else {
      var i = cercana(actual.t, actual.i);
      if (i < 0) return;
      g = gIdx(actual.t, i);
      if (dibujado.g === g) { if (g !== quiero) pedirDibujoLuego(); return; }
      var im = imgs[actual.t][i];
      pintar(im, im.naturalWidth, im.naturalHeight);
    }
    dibujado.g = g;
    if (g !== quiero) pedirDibujoLuego();
  }
  var reintento = null;
  function pedirDibujoLuego() {
    if (reintento) return;
    reintento = setTimeout(function () { reintento = null; pedirDibujo(); }, 120);
  }
  function ajustarLienzo() {
    var antes = M && modoBlob ? JSON.stringify(opcionesBitmap() || null) : "";
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var anchoFuente = (M && M.resolucion && M.resolucion[0]) || 1920;
    var w = Math.min(innerWidth * dpr, Math.max(innerWidth, anchoFuente));
    var k = w / innerWidth;
    lienzo.width = Math.round(innerWidth * k);
    lienzo.height = Math.round(innerHeight * k);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (M && modoBlob) {
      calcularVentana();
      if (JSON.stringify(opcionesBitmap() || null) !== antes) {
        // El lienzo ha cambiado de tamaño: se descomprimen de nuevo a la medida nueva.
        // Se conserva la imagen que está en pantalla hasta que llegue la nueva.
        generacion++;
        var vista = cercanaBitmap(gIdx(actual.t, actual.i));
        Object.keys(bms).forEach(function (k) { if (+k !== vista) { bms[k].close(); delete bms[k]; } });
        ventana();
      }
    }
    dibujado.g = -1;
    pedirDibujo();
  }

  /* ---------------- 5. Sincronía con el scroll ---------------- */
  var reloj = { v: null };
  function ponerHora(h) {
    if (reloj.v === null || reducido) { reloj.v = h; relojHora.textContent = fmtHora(h); return; }
    if (Math.abs(h - reloj.v) < 6) { gsap.killTweensOf(reloj); reloj.v = h; relojHora.textContent = fmtHora(h); return; }
    if (reloj.destino === h) return;
    reloj.destino = h;
    gsap.to(reloj, { v: h, duration: 0.9, ease: "power2.inOut", overwrite: true,
      onUpdate: function () { relojHora.textContent = fmtHora(reloj.v); } });
  }
  var ultimoTramo = -1;
  function suave(x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); }
  function actualizar(progreso) {
    var u = progreso * plan.U;
    actual.u = u;
    var e = estadoEn(u), T = M.tramos[e.t];
    var i = Math.max(0, Math.min(T.n - 1, Math.round(e.f) - 1));
    if (e.t !== actual.t || i !== actual.i) {
      actual.t = e.t; actual.i = i;
      var g = gIdx(e.t, i);
      if (g !== gActual) { dir = g > gActual ? 1 : -1; gActual = g; }
      ventana();
      pedirDibujo();
    }

    // Reloj del día: en las paradas marca la hora del tramo (la misma que el texto);
    // pasada la última parada del tramo, corre hacia la hora del tramo siguiente.
    var sig = M.tramos[e.t + 1] ? M.tramos[e.t + 1].hora : minutos(AJUSTES.horaFinal);
    var tuR = plan.tramosU[e.t], desde = tuR.u0, quedan = false;
    plan.pausas.forEach(function (q) {
      if (q.t !== e.t) return;
      if (q.u1 <= u) desde = Math.max(desde, q.u1); else quedan = true;
    });
    plan.oscuros.forEach(function (q) { if (q.u0 >= tuR.u0 && q.u1 <= tuR.u1 && q.u0 > u) quedan = true; });
    var kR = quedan ? 0 : Math.max(0, Math.min(1, (u - desde) / ((tuR.u1 - desde) || 1)));
    var hora = T.hora + (sig - T.hora) * Math.pow(kR, 1.8);
    ponerHora(hora);
    var enPortada = plan.pausas.length && plan.pausas[0].j === "inicio" && u < plan.pausas[0].u1;
    if (document.body._portada !== enPortada) { document.body._portada = enPortada; document.body.classList.toggle("en-portada", !!enPortada); }

    if (e.t !== ultimoTramo) {
      ultimoTramo = e.t;
      relojTramo.textContent = T.titulo;
      var st = (D.sobretitulos && D.sobretitulos["t" + T.num]) || T.frase || "";
      if (sobretitulo.textContent !== st) sobretitulo.textContent = st;
      $$(".rail__punto", rail).forEach(function (b, n) {
        b.classList.toggle("activo", n === e.t);
        if (n === e.t) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
      bombear();
    }
    var tu = plan.tramosU[e.t];
    rail.style.setProperty("--avance", ((e.t + Math.min(1, Math.max(0, (u - tu.u0) / (tu.u1 - tu.u0 || 1)))) / M.tramos.length).toFixed(4));

    // Textos
    var F = AJUSTES.fundido;
    plan.vis.forEach(function (v) {
      var a;
      if (v.u0 <= 0.001 && u < v.u1) a = 1;                      // portada: visible desde el principio
      else a = Math.min(suave((u - (v.u0 - F)) / F), 1 - suave((u - v.u1) / F));
      if (v.a === a) return;
      v.a = a;
      var visible = a > 0.001;
      v.el.style.opacity = a.toFixed(3);
      v.el.style.visibility = visible ? "visible" : "hidden";
      v.el.style.transform = reducido ? "" : "translate3d(0," + ((1 - a) * (u < v.u0 ? 34 : -26)).toFixed(1) + "px,0)";
      v.el.classList.toggle("activo", a > 0.5);
      v.el.setAttribute("aria-hidden", visible ? "false" : "true");
    });

    // Oscuro de la función
    var o = 0;
    plan.oscuros.forEach(function (q) {
      var L = q.u1 - q.u0;
      o = Math.max(o, Math.min(suave((u - q.u0) / (L * 0.22)), 1 - suave((u - (q.u1 - L * 0.22)) / (L * 0.22))));
    });
    if (oscuroEl._o !== o) {
      oscuroEl._o = o;
      oscuroEl.style.opacity = o.toFixed(3);
      oscuroEl.style.visibility = o > 0.001 ? "visible" : "hidden";
      oscuroEl.classList.toggle("activo", o > 0.6);
      document.body.classList.toggle("en-oscuro", o > 0.15);
    }

    // Sobretítulo: solo mientras no hay ningún texto en pantalla
    var hayTexto = plan.vis.some(function (v) { return v.a > 0.02; });
    var tu2 = plan.tramosU[e.t], dentro = Math.min(suave((u - tu2.u0) / 0.25), 1 - suave((u - tu2.u1 + 0.25) / 0.25));
    var aS = hayTexto ? 0 : Math.max(0, dentro) * (1 - o);
    if (sobretitulo._a !== aS) {
      sobretitulo._a = aS;
      sobretitulo.style.opacity = aS.toFixed(3);
    }

  }

  /* ---------------- 6. Raíl, paradas y teclado ---------------- */
  function montarRail() {
    rail.innerHTML = "";
    var ol = document.createElement("ol");
    M.tramos.forEach(function (T, t) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "rail__punto";
      b.innerHTML = '<span class="rail__hora">' + fmtHora(T.hora) + '</span><span class="rail__nombre"></span>';
      b.querySelector(".rail__nombre").textContent = T.titulo;
      b.setAttribute("aria-label", "Ir a " + T.titulo + ", " + fmtHora(T.hora));
      b.addEventListener("click", function () { irA(posTramo(t)); });
      li.appendChild(b); ol.appendChild(li);
    });
    rail.appendChild(ol);
    var barra = document.createElement("span");
    barra.className = "rail__avance";
    rail.appendChild(barra);
  }
  function posU(u) {
    var ini = trigger.start, fin = trigger.end;
    return ini + (fin - ini) * (u / plan.U);
  }
  function posTramo(t) {
    var p = plan.pausas.filter(function (q) { return q.t === t; })[0];
    return posU(p ? p.u0 + (p.u1 - p.u0) * 0.45 : plan.tramosU[t].u0 + 0.01);
  }
  function paradas() {
    var lista = plan.pausas.map(function (p) { return p.u0 < 0.01 ? 0 : posU(p.u0 + (p.u1 - p.u0) * 0.45); });
    plan.oscuros.forEach(function (q) { lista.push(posU((q.u0 + q.u1) / 2)); });
    $$("main > .seccion").forEach(function (s) { lista.push(s.getBoundingClientRect().top + scrollY); });
    return lista.sort(function (a, b) { return a - b; });
  }
  function irA(y, rapido) {
    var dist = Math.abs(y - scrollY);
    var dur = Math.min(4.2, Math.max(1.1, dist / 1600));
    if (lenis && !reducido) lenis.scrollTo(y, { duration: rapido ? Math.min(dur, 1.6) : dur, easing: function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; } });
    else window.scrollTo(0, y);
  }
  function teclado(ev) {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if ($("#dialogoCompra").open) return;
    if ((ev.key === "f" || ev.key === "F") && document.documentElement.requestFullscreen) {
      ev.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {});
      return;
    }
    var adelante = ev.key === "ArrowRight" || ev.key === "PageDown" || (ev.key === "ArrowDown" && ev.shiftKey);
    var atras = ev.key === "ArrowLeft" || ev.key === "PageUp" || (ev.key === "ArrowUp" && ev.shiftKey);
    if (!adelante && !atras) return;
    if (ev.repeat) { ev.preventDefault(); return; }
    var y = lenis && lenis.isScrolling ? lenis.targetScroll : scrollY, L = paradas(), dest = null;
    if (adelante) { for (var i = 0; i < L.length; i++) if (L[i] > y + 8) { dest = L[i]; break; } }
    else { for (var j = L.length - 1; j >= 0; j--) if (L[j] < y - 8) { dest = L[j]; break; } if (dest === null) dest = 0; }
    if (dest === null) return;
    ev.preventDefault();
    irA(dest);
  }

  /* ---------------- 7. Montaje ---------------- */
  function medir() {
    recorridoEl.style.height = Math.round((plan.U + 1) * innerHeight) + "px";
  }
  function montarScroll() {
    gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
    if (!reducido && window.Lenis) {
      lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9 });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    }
    medir();
    trigger = ScrollTrigger.create({
      trigger: recorridoEl,
      start: "top top",
      end: "bottom bottom",
      onUpdate: function (self) { actualizar(self.progress); },
      onRefresh: function (self) { actualizar(self.progress); }
    });
    // La escena se oculta cuando las secciones de después la tapan del todo
    ScrollTrigger.create({
      trigger: "#entradas",
      start: "top top",
      onEnter: function () { escena.classList.add("tapada"); document.body.classList.add("fuera"); },
      onLeaveBack: function () { escena.classList.remove("tapada"); document.body.classList.remove("fuera"); }
    });
    ScrollTrigger.create({
      trigger: "#entradas",
      start: "top 70%",
      onEnter: function () { document.body.classList.add("tras-recorrido"); },
      onLeaveBack: function () { document.body.classList.remove("tras-recorrido"); }
    });
    actualizar(0);

    // Enlaces internos con desplazamiento suave
    document.addEventListener("click", function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute("href");
      var ir = a.getAttribute("data-ir");
      var y = null;
      if (ir) {
        var t = M.tramos.findIndex(function (T) { return T.id.indexOf(ir) === 0 || ("t" + T.num) === ir; });
        if (t >= 0) y = posTramo(t);
      }
      if (y === null) {
        if (id === "#inicio" || id === "#recorrido") y = 0;
        else {
          var dest = document.querySelector(id);
          if (!dest) return;
          y = dest.getBoundingClientRect().top + scrollY;
        }
      }
      ev.preventDefault();
      if (a.classList.contains("saltar")) {
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
        var foco = document.querySelector(id);
        if (foco) { foco.tabIndex = -1; foco.focus({ preventScroll: true }); }
      } else irA(y, true);
      if (history.replaceState) history.replaceState(null, "", id);
    });
    document.addEventListener("keydown", teclado);

    var tRes = null, uG = null, yFuera = null;
    window.addEventListener("resize", function () {
      // Se guarda dónde estaba el visitante para volver al mismo punto con la altura nueva
      if (uG === null && yFuera === null) {
        var fin = trigger.end;
        if (scrollY <= fin) uG = actual.u;
        else { var ent = $("#entradas"); yFuera = ent ? scrollY - (ent.getBoundingClientRect().top + scrollY) : null; }
      }
      clearTimeout(tRes);
      tRes = setTimeout(function () {
        medir(); ajustarLienzo(); ScrollTrigger.refresh();
        var y = null;
        if (uG !== null) y = posU(uG);
        else if (yFuera !== null) { var ent = $("#entradas"); if (ent) y = ent.getBoundingClientRect().top + scrollY + yFuera; }
        if (y !== null) { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); ScrollTrigger.update(); }
        uG = null; yFuera = null;
      }, 150);
    });
    // F5 en plena presentación: vuelve al mismo punto
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("pagehide", function () {
      try { sessionStorage.setItem("tenorio_pos", JSON.stringify({ u: scrollY <= trigger.end ? actual.u : null, y: scrollY })); } catch (e) {}
    });
  }

  // Diagnóstico (consola): __tenorio.medir() dibuja todas las imágenes cargadas y mide cuánto tarda cada una
  window.__tenorio = {
    medir: function () {
      var t = [], c = document.createElement("canvas");
      c.width = lienzo.width; c.height = lienzo.height;
      var x = c.getContext("2d", { alpha: false });
      var fuentes = modoBlob ? Object.keys(bms).map(function (k) { return [bms[k]]; }) : imgs;
      fuentes.forEach(function (lista) {
        lista.forEach(function (im) {
          if (!im) return;
          var a = performance.now();
          x.drawImage(im, 0, 0, c.width, c.height);
          x.getImageData(0, 0, 1, 1);
          t.push(performance.now() - a);
        });
      });
      t.sort(function (a, b) { return a - b; });
      var media = t.reduce(function (s, v) { return s + v; }, 0) / (t.length || 1);
      return { imagenes: t.length, mediaMs: +media.toFixed(2), p95Ms: +(t[Math.floor(t.length * 0.95)] || 0).toFixed(2), maxMs: +(t[t.length - 1] || 0).toFixed(2), lienzo: c.width + "x" + c.height };
    },
    // __tenorio.ir(n) salta sin animación a la parada n (0 = portada)
    ir: function (n) {
      var L = paradas(), y = L[Math.max(0, Math.min(n, L.length - 1))] || 0;
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
      ScrollTrigger.update();
      return L.length;
    },
    estado: function () { return { modo: modoBlob ? "blob+bitmap" : "img", cargadas: cargadas, total: totalImgs, bitmaps: Object.keys(bms).length, quiero: gActual, dibujada: dibujado.g, base: base, U: plan && plan.U }; }
  };

  function posGuardada() {
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (!nav || nav.type !== "reload") return null;
      var v = JSON.parse(sessionStorage.getItem("tenorio_pos") || "null");
      return v && (typeof v.u === "number" || typeof v.y === "number") ? v : null;
    } catch (e) { return null; }
  }
  function fallo(msg) {
    estadoCarga.textContent = msg;
    document.body.classList.remove("cargando");
    document.body.classList.add("sin-recorrido");
    cargador.setAttribute("hidden", "");
  }

  function pantallaPequena() {
    var tactil = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    return innerWidth <= 820 || (tactil && Math.min(screen.width, screen.height) <= 900);
  }

  leerManifiesto(0).then(function (m) {
    M = normalizar(m);
    // Mismo manifiesto, imágenes más ligeras en el móvil
    if (!rutaForzada && base === AJUSTES.rutas[0] && pantallaPequena()) {
      base = AJUSTES.movil.ruta;
      M.resolucion = AJUSTES.movil.resolucion.slice();
      document.documentElement.setAttribute("data-frames", "movil");
    }
    if (!M.tramos.length) throw new Error("manifiesto sin tramos");
    document.documentElement.setAttribute("data-calidad", String(M.calidad).toLowerCase());
    plan = construirPlan();
    prepararColas();
    montarRail();
    ajustarLienzo();
    montarScroll();
    bombear();
    setTimeout(function () { if (!listo && cargadas) abrir(); }, 10000);
    setTimeout(function () { if (!listo && !cargadas) fallo("No llegan las imágenes del recorrido. Comprueba la carpeta assets\\frames."); }, 20000);
    if (base.indexOf("ejemplo") >= 0) document.documentElement.setAttribute("data-ejemplo", "");
    // index.html?parada=N abre directamente en la parada N (0 = portada)
    var qp = null;
    try { qp = new URLSearchParams(location.search).get("parada"); } catch (e) {}
    if (qp !== null && /^\d+$/.test(qp)) {
      setTimeout(function () {
        var L = paradas(), y = L[Math.min(+qp, L.length - 1)] || 0;
        if (lenis) lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y);
        ScrollTrigger.update();
      }, 80);
    } else if (posGuardada()) {
      var pg = posGuardada();
      setTimeout(function () {
        var y = pg.u !== null && pg.u !== undefined ? posU(pg.u) : pg.y;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
        ScrollTrigger.update();
      }, 80);
    } else if (location.hash && location.hash.length > 1 && location.hash !== "#inicio") {
      var dest = document.querySelector(location.hash);
      if (dest) setTimeout(function () { window.scrollTo(0, dest.getBoundingClientRect().top + scrollY); }, 60);
    }
  }).catch(function (err) {
    console.error(err);
    fallo("No se encuentran las imágenes del recorrido. Abre la web con abrir_web.bat.");
  });
})();
