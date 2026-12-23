/* ==========================================================================
   RECORRIDO: secuencia de imágenes del modelo 3D controlada por el scroll
   --------------------------------------------------------------------------
   1. Lee assets/frames/manifest.json (o, si aún no existe, el de ejemplo).
   2. Reparte el scroll por tramos y añade una pausa en cada parada.
   3. Carga las imágenes por tramos y en orden (primero una de cada 8, luego
      el resto), dando prioridad al tramo en el que está el visitante.
   4. Dibuja en un canvas la imagen que toca y sincroniza los textos, el reloj
      del día, los versos y las frases de paso.
   No hay que tocar nada aquí para cambiar a las imágenes finales.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------------- Ajustes ---------------- */
  var AJUSTES = {
    pantallasPorImagen: 15 / 1167, // scroll que ocupa cada imagen: si un tramo gana imágenes, los demás no cambian de ritmo
    minimoPorTramo: 1.1,       // pantallas mínimas por tramo
    pausa: 0.5,                // pantallas que dura cada parada (un bloque puede pedir otra con data-pausa)
    pausaVerso: 0.95,          // pantallas que duran los versos entre la función y la obra
    fundido: 0.22,             // pantallas que tarda un texto en aparecer o irse
    horaFinal: "01:00",        // hora al final del recorrido
    cargasSimultaneas: 6,      // descargas a la vez
    ventanaDelante: 28,        // imágenes descomprimidas por delante de la actual
    ventanaAtras: 10,          // y por detrás
    margenLiberar: 16,         // se liberan las que quedan más lejos que esto
    decodSimultaneas: 4,       // imágenes que se descomprimen a la vez
    lenta: 1.5e6,              // por debajo de estos bytes por segundo se piden las imágenes ligeras (12 Mb/s)
    lejos: 8,                  // si la imagen más cercana está a más de esto, se considera que falta
    esperaTecla: 5000,         // lo máximo que espera una tecla a que llegue la imagen de la parada (ms)
    rutas: ["assets/frames/"],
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
  // Tratamiento del texto de la portada: datos.js, portada.texto. Para comparar sin tocar nada: index.html?texto=T2
  var tp = (/[?&]texto=(T[123])\b/.exec(location.search) || [])[1] || (D.portada && D.portada.texto);
  if (/^T[123]$/.test(tp)) document.documentElement.setAttribute("data-portada", tp);
  // index.html?diagnostico muestra en el pie el estado de las imágenes
  if (/[?&]diagnostico\b/.test(location.search)) document.documentElement.setAttribute("data-diagnostico", "");
  var reducido = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var lienzo = $("#lienzo"), ctx = lienzo.getContext("2d", { alpha: false });
  var recorridoEl = $("#recorrido"), escena = $("#escena"), versoEl = $("#verso");
  var sobretitulo = $("#sobretitulo"), sobreTxt = $(".sobretitulo__texto"), sobreCita = $(".sobretitulo__cita");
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
          if (f >= 1 && f <= n) info[f] = { id: String(p.id || p.bloque || p.nombre || ""), lado: String(p.lado || ""), foco: p.foco };
          return f;
        }
        return Math.round(+p);
      }).filter(function (p) { return p >= 1 && p <= n; });
      par = par.filter(function (p, i) { return par.indexOf(p) === i; }).sort(function (a, b) { return a - b; });
      // «disponibles» solo está en el manifiesto provisional: números de imagen que ya existen
      var disp = Array.isArray(t.disponibles) ? t.disponibles.map(function (d) { return d - 1; }) : null;
      return {
        id: id, num: num, n: n, paradas: par, info: info, disp: disp,
        titulo: (D.nombresTramos && D.nombresTramos["t" + num]) || t.titulo || t.título || id,
        frase: t.frase || "",
        hora: minutos(D.horasTramos && D.horasTramos["t" + num]) != null ? minutos(D.horasTramos["t" + num])
          : minutos(t.hora) != null ? minutos(t.hora) : minutos(HORAS_DEFECTO[num - 1] || "10:00"),
        carpeta: String(t.carpeta || id).replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop(),
        formato: String(t.formato || fmt).replace(".", "")
      };
    }).filter(function (t) { return t.n > 0; });
    tramos.sort(function (a, b) { return a.num - b.num; });
    return { calidad: m.calidad || m.calidad_imagenes || "", resolucion: res, tramos: tramos, version: String(m.generado || "").replace(/\D/g, "") };
  }

  /* ---------------- 2. Plan del scroll ---------------- */
  function construirPlan() {
    var puntos = [];   // {u, t, f} f = imagen local (1..n), con interpolación lineal entre puntos del mismo tramo
    var pausas = [];   // {t, j, u0, u1, f}
    var verso = null;  // {u0, u1}: los versos, a medio camino entre dos paradas
    var tramosU = [];  // {u0, u1}
    var bloques = $$(".bloque");
    var u = 0;

    // Bloques unidos por id a una parada del manifiesto (pueden cambiar de tramo)
    var porId = {};
    M.tramos.forEach(function (T) {
      Object.keys(T.info).forEach(function (f) { if (T.info[f].id) porId[T.info[f].id] = { num: T.num, f: +f, lado: T.info[f].lado, foco: T.info[f].foco }; });
    });
    bloques.forEach(function (b) {
      var id = b.getAttribute("data-id"), m = id && porId[id];
      b._union = m && b.hasAttribute("data-parada") && b.getAttribute("data-parada") !== "inicio" ? m : null;
      b._tramo = b._union ? b._union.num : +b.getAttribute("data-tramo");
      if (b._union && /^(izq|der|centro)$/.test(b._union.lado)) b.setAttribute("data-lado", b._union.lado);
      if (b.getAttribute("data-parada") === "inicio") {
        var lp = (porId.inicio && porId.inicio.lado) || (D.portada && D.portada.lado);
        if (/^(izq|der)$/.test(lp)) b.setAttribute("data-lado", lp);
      }
    });

    M.tramos.forEach(function (T, ti) {
      var inicio = bloques.some(function (b) { return b._tramo === T.num && b.getAttribute("data-parada") === "inicio"; });
      // Bloques que van por id y bloques que van por orden (data-parada 0, 1, 2...)
      var unidos = bloques.filter(function (b) { return b._union && b._union.num === T.num; });
      var enOrden = bloques.filter(function (b) {
        var v = b.getAttribute("data-parada");
        return !b._union && b._tramo === T.num && v !== null && v !== "inicio";
      }).sort(function (a, b) { return +a.getAttribute("data-parada") - +b.getAttribute("data-parada"); });
      var fUnidos = unidos.map(function (b) { return b._union.f; });
      var libres = T.paradas.filter(function (p) { return !(inicio && p === 1) && fUnidos.indexOf(p) < 0; });
      // Si el manifiesto trae menos paradas que textos, se reparten las que faltan
      var ocupadas = libres.concat(fUnidos);
      for (var k = libres.length; k < enOrden.length; k++) {
        var cand = Math.round(1 + (T.n - 1) * (k + 1) / (enOrden.length + 1)), intentos = 0;
        while ((ocupadas.indexOf(cand) >= 0 || (inicio && cand === 1)) && intentos++ < T.n) cand = cand % T.n + 1;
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
      var mov = Math.max(AJUSTES.minimoPorTramo, AJUSTES.pantallasPorImagen * T.n);
      var r = T.n > 1 ? mov / (T.n - 1) : 0;
      var u0 = u, f = 1;
      puntos.push({ u: u, t: ti, f: 1 });

      var eventos = par.map(function (p, j) { return { f: p, tipo: "parada", j: j, b: bloqueDe[p] }; });
      if (inicio) eventos.push({ f: 1, tipo: "parada", j: "inicio", b: bloqueInicio });
      if (versoEl) {
        var ex = versoEl.getAttribute("data-entre").split(" ").map(function (id) { return porId[id]; });
        if (ex[0] && ex[1] && ex[0].num === T.num && ex[1].num === T.num) eventos.push({ f: Math.round(ex[0].f + (ex[1].f - ex[0].f) * 0.88), tipo: "verso" }); // cerca de la obra, que ya es de noche
      }
      // Textos sin parada propia que salen con una imagen concreta (data-imagen): la imagen espera mientras se leen
      bloques.forEach(function (b) {
        if (b._tramo === T.num) b._quieto = null;
        var fi = b._tramo === T.num && !b.hasAttribute("data-parada") ? +b.getAttribute("data-imagen") : 0;
        if (fi >= 1 && fi <= T.n) eventos.push({ f: fi, tipo: "quieto", b: b });
      });
      eventos.sort(function (a, b) { return a.f - b.f || (a.j === "inicio" ? -1 : b.j === "inicio" ? 1 : 0); });

      eventos.forEach(function (ev) {
        if (ev.f < f) return;
        u += (ev.f - f) * r; f = ev.f;
        puntos.push({ u: u, t: ti, f: f });
        if (ev.tipo === "parada") {
          var dp = durPausa(ev.b);
          pausas.push({ t: ti, num: T.num, j: ev.j, u0: u, u1: u + dp, f: f, b: ev.b || null });
          u += dp;
          puntos.push({ u: u, t: ti, f: f });
        } else if (ev.tipo === "quieto") {
          ev.b._quieto = { u0: u, u1: u + durPausa(ev.b) };
          u = ev.b._quieto.u1;
          f = Math.max(f, Math.min(T.n, +ev.b.getAttribute("data-hasta") || f)); // con data-hasta, la imagen sigue avanzando mientras se lee
          puntos.push({ u: u, t: ti, f: f });
        } else {
          var dv = parseFloat(versoEl.getAttribute("data-pausa")) || AJUSTES.pausaVerso;
          verso = { u0: u, u1: u + dv };
          u += dv + 0.25; // la imagen espera a que se vayan los versos
          puntos.push({ u: u, t: ti, f: f });
        }
      });
      u += (T.n - f) * r;
      puntos.push({ u: u, t: ti, f: T.n });
      tramosU.push({ u0: u0, u1: u });
    });

    // Bloques de texto -> ventana de visibilidad (data-fundido: lo que tarda en aparecer e irse, si no es lo normal)
    var fundidoDe = function (b) { return parseFloat(b.getAttribute("data-fundido")) || AJUSTES.fundido; };
    var vis = bloques.map(function (b) {
      var num = b._tramo;
      var ti = M.tramos.findIndex(function (T) { return T.num === num; });
      if (ti < 0) return { el: b, u0: -9, u1: -9 };
      if (b._quieto) return { el: b, u0: b._quieto.u0, u1: b._quieto.u1 };
      if (b.hasAttribute("data-parada")) {
        var p = pausas.filter(function (q) { return q.b === b; })[0];
        if (p) return { el: b, u0: p.u0, u1: p.u1, pausa: p };
      }
      var tu = tramosU[ti], L = tu.u1 - tu.u0;
      return { el: b, u0: tu.u0 + L * 0.4, u1: tu.u0 + L * 0.6 };
    });

    // Huecos entre un texto y el siguiente: en cada uno sale su frase de paso (datos.js)
    var ventanas = vis.map(function (v) {
      return { id: v.el.getAttribute("data-id") || v.el.getAttribute("data-parada"), u0: v.u0, u1: v.u1, fu: fundidoDe(v.el) };
    }).filter(function (v) { return v.u1 > 0; });
    if (verso) ventanas.push({ id: "verso", u0: verso.u0, u1: verso.u1, fu: AJUSTES.fundido });
    ventanas.sort(function (a, b) { return a.u0 - b.u0; });
    var huecos = [];
    for (var h = 0; h < ventanas.length - 1; h++) {
      var fr = D.frases && D.frases[ventanas[h].id];
      if (fr) huecos.push({ u0: ventanas[h].u1 + ventanas[h].fu, u1: ventanas[h + 1].u0 - ventanas[h + 1].fu, texto: fr.texto, cita: fr.cita || "" });
    }
    // Encuadre en vertical: parte de la imagen que se ve en cada parada
    var focos = [];
    ventanas.forEach(function (v) {
      // Manda el «foco» de la parada en el manifiesto; si no lo trae, el de datos.js
      var pm = porId[v.id], x = pm && pm.foco != null ? +pm.foco : D.focoMovil && D.focoMovil[v.id];
      if (x != null) focos.push({ u: v.u0, x: x }, { u: v.u1, x: x });
    });

    vis.forEach(function (v) { v.fu = fundidoDe(v.el); });
    return { U: u, puntos: puntos, pausas: pausas, verso: verso, tramosU: tramosU, vis: vis, huecos: huecos, focos: focos, ventanas: ventanas };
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

  function focoEn(u) {
    var F = plan.focos;
    if (!F.length) return 0.5;
    if (u <= F[0].u) return F[0].x;
    for (var i = 1; i < F.length; i++) if (u <= F[i].u) {
      var a = F[i - 1], b = F[i];
      return a.x + (b.x - a.x) * suave((u - a.u) / ((b.u - a.u) || 1));
    }
    return F[F.length - 1].x;
  }

  // El fondo del final y los del programa son la misma imagen que su parada en el manifiesto:
  // si cambian los fotogramas o el cierre se alarga, estas imágenes cambian con ellos.
  function imagenesDeParadas() {
    var de = function (id) {
      var r = null;
      M.tramos.forEach(function (T, t) {
        Object.keys(T.info).forEach(function (f) { if (T.info[f].id === id && !T.disp) r = ruta(t, +f - 1); });
      });
      return r;
    };
    var fin = $(".final__plaza"), rf = de("cierre");
    if (fin && rf) fin.src = rf;
    $$(".programa__img").forEach(function (el, n) {
      var rp = D.programa && D.programa[n] && de(D.programa[n].ver);
      if (rp) el.style.backgroundImage = 'url("' + rp + '")';
    });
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
    // Con servidor, la fecha del manifiesto va en la dirección: al cambiar los fotogramas no salen los viejos de la caché
    return (ligero ? AJUSTES.movil.ruta : base) + T.carpeta + "/" + n + "." + T.formato + (M.version && location.protocol !== "file:" ? "?v=" + M.version : "");
  }
  var cola = [], urgentes = [], enCurso = 0, cargadas = 0, totalImgs = 0;
  var offs = [];            // índice global de la primera imagen de cada tramo
  var bms = {}, decod = {}, decodEnCurso = 0, gActual = 0, dir = 1;
  var intentos = {};        // reintentos por imagen (descargas o decodificaciones fallidas)
  var generacion = 0;       // cambia cuando cambia el tamaño al que se descomprimen las imágenes
  function reintentar(t, i) {
    var k = t + "_" + i;
    intentos[k] = (intentos[k] || 0) + 1;
    if (intentos[k] > 6) return;
    setTimeout(function () { cola[t][0].push(i); bombear(); }, Math.min(8000, 1000 * intentos[k]));
  }

  /* Conexión lenta: se mide lo que llega y, si es poco, el resto se pide a 1280x720 (la mitad de peso) */
  var ligero = false, medida = { bytes: 0, t: 0 };
  function medirRed(bytes, msCuerpo) {
    if (ligero || base !== AJUSTES.rutas[0] || rutaForzada) return;
    var ms = performance.now() - medida.t;
    medida.bytes += bytes;
    // La primera viene sola: si ya baja a menos de 7 Mb/s, las siguientes se piden ligeras.
    // Después se mira cada 3 MB o cada 4 segundos, porque hay varias descargas a la vez.
    var pronto = !cargadas && bytes / Math.max(1, msCuerpo) * 1000 < 0.6 * AJUSTES.lenta;
    if (!pronto && !cargadas) { medida.bytes = 0; medida.t = performance.now(); return; }
    if (!pronto && medida.bytes < 3e6 && ms < 4000) return;
    if (pronto || medida.bytes / ms * 1000 < AJUSTES.lenta) { ligero = true; document.documentElement.setAttribute("data-frames", "ligeros"); }
    medida.bytes = 0; medida.t = performance.now();
  }
  function gIdx(t, i) { return offs[t] + i; }
  function tiDe(g) {
    for (var t = M.tramos.length - 1; t >= 0; t--) if (g >= offs[t]) return { t: t, i: g - offs[t] };
    return { t: 0, i: 0 };
  }
  function prepararColas() {
    // Primero la imagen de cada parada; después, en cada tramo, 1 de cada 8, luego 4, 2 y todas.
    urgentes = []; cola = M.tramos.map(function (T, t) {
      var visto = {};
      if (T.disp) return [T.disp.slice(), [], [], []];
      T.paradas.forEach(function (f) { if (!visto[f - 1]) { visto[f - 1] = 1; urgentes.push({ t: t, i: f - 1 }); } });
      return [8, 4, 2, 1].map(function (paso) {
        var orden = [];
        for (var i = 0; i < T.n; i += paso) if (!visto[i]) { visto[i] = 1; orden.push(i); }
        if (!visto[T.n - 1]) { visto[T.n - 1] = 1; orden.push(T.n - 1); }
        return orden;
      });
    });
    imgs = M.tramos.map(function (T) { return new Array(T.n); });
    listas = M.tramos.map(function (T) { return new Array(T.n); });
    offs = []; totalImgs = 0;
    M.tramos.forEach(function (T) { offs.push(totalImgs); totalImgs += T.n; });
  }
  // Imagen existente más cercana (solo cambia algo con el manifiesto provisional)
  var reales = null;
  function real(g) {
    if (!reales) {
      if (!M.tramos.some(function (T) { return T.disp; })) return g;
      reales = [];
      M.tramos.forEach(function (T, t) { (T.disp || []).forEach(function (i) { reales.push(offs[t] + i); }); });
    }
    var mejor = g, d = Infinity;
    reales.forEach(function (x) { if (Math.abs(x - g) < d) { d = Math.abs(x - g); mejor = x; } });
    return mejor;
  }
  function siguienteTrabajo() {
    // Prioridad: 1 de cada 8 del tramo actual, las paradas, 1 de cada 8 de todos los tramos
    // y luego el resto. Tramos: el actual, el siguiente, el anterior y los demás en orden.
    // Dentro de cada lista, la más cercana a donde está el visitante.
    if (!cargadas && !gActual && cola[0][0][0] === 0) return { t: 0, i: cola[0][0].shift() };
    var orden = [actual.t, actual.t + 1, actual.t - 1], n, o, t;
    for (var k = 0; k < M.tramos.length; k++) orden.push(k);
    var saca = function (t, n) {
      var L = cola[t] && cola[t][n], m = 0;
      if (!L || !L.length) return null;
      for (var j = 1; j < L.length; j++) if (Math.abs(gIdx(t, L[j]) - gActual) < Math.abs(gIdx(t, L[m]) - gActual)) m = j;
      return { t: t, i: L.splice(m, 1)[0] };
    };
    var job = saca(actual.t, 0);
    if (job) return job;
    if (urgentes.length) {
      var u = 0;
      for (n = 1; n < urgentes.length; n++) if (Math.abs(gIdx(urgentes[n].t, urgentes[n].i) - gActual) < Math.abs(gIdx(urgentes[u].t, urgentes[u].i) - gActual)) u = n;
      return urgentes.splice(u, 1)[0];
    }
    for (o = 0; o < orden.length; o++) if ((job = saca(orden[o], 0))) return job;
    if (!conEsqueleto) { conEsqueleto = true; document.body.classList.remove("armando"); imagenesDeParadas(); }
    for (o = 0; o < orden.length; o++) for (n = 1; n < 4; n++) if ((job = saca(orden[o], n))) return job;
    return null;
  }
  var conEsqueleto = false; // ya está pedida 1 de cada 8 imágenes de todo el recorrido
  function bombear() {
    // La primera imagen va sola, para que se vea cuanto antes
    while (enCurso < (cargadas || intentos["0_0"] ? AJUSTES.cargasSimultaneas : 1)) {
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
      // Si una descarga se queda colgada, se corta a los 40 s y se vuelve a pedir
      var corte = window.AbortController ? new AbortController() : null;
      var reloj40 = setTimeout(function () { if (corte) corte.abort(); }, 40000);
      var tCuerpo = 0;
      if (!medida.t) medida.t = performance.now();
      fetch(ruta(t, i), { signal: corte ? corte.signal : undefined, priority: cargadas ? "auto" : "high" }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        tCuerpo = performance.now();
        return r.blob();
      }).then(function (b) { clearTimeout(reloj40); medirRed(b.size, performance.now() - tCuerpo); terminada(t, i, b); }, function () { clearTimeout(reloj40); terminada(t, i, null); });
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
      if ((k < L[0] - m || k > L[1] + m) && k !== apoyo) { bms[k].close(); delete bms[k]; }
    });
    var del = VENT.del, atr = VENT.atr;
    // Si todavía no ha llegado ninguna de alrededor, se usa la más cercana del mismo tramo
    var pt = tiDe(gActual), ci = cercana(pt.t, pt.i);
    apoyo = ci >= 0 && Math.abs(ci - pt.i) > atr ? gIdx(pt.t, ci) : -1;
    if (apoyo >= 0) pedirBitmap(apoyo);
    for (var d = 0; d <= del && decodEnCurso < AJUSTES.decodSimultaneas; d++) {
      pedirBitmap(gActual + dir * d);
      if (d % 2 === 1 && (d + 1) / 2 <= atr) pedirBitmap(gActual - dir * ((d + 1) / 2));
    }
  }
  var apoyo = -1;
  function opcionesBitmap() {
    var r = M.resolucion;
    if (!r || !r[0]) return undefined;
    var s = Math.max(lienzo.width / r[0], lienzo.height / r[1]);
    if (s > 0.6) return undefined; // en ordenadores se pinta la imagen entera: reducirla antes daba tirones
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
      if ((g < L[0] - m || g > L[1] + m) && g !== apoyo) bm.close();
      else {
        bms[g] = bm;
        if (Math.abs(g - gActual) <= VENT.atr || g === apoyo) pedirDibujo();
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
    if (T.disp) { if (T.disp.some(function (k) { return Lt[k]; }) || cargadas > 8) abrir(); return; }
    var necesarias = Math.ceil(T.n / 8) + 1, tengo = 0;
    for (var i = 0; i < T.n; i += 8) if (Lt[i]) tengo++;
    if (Lt[T.n - 1]) tengo++;
    var p = Math.min(1, tengo / necesarias);
    barraCarga.style.transform = "scaleX(" + p.toFixed(3) + ")";
    var primera = modoBlob ? cercanaBitmap(gActual) >= 0 : Lt.some(Boolean);
    var hayAlguna = cargadas > 0;
    // Con una conexión lenta no se espera a tanto: basta con la primera imagen y 1,5 segundos
    if (primera && (p >= 1 || performance.now() - t0 > 1500) || (hayAlguna && performance.now() - t0 > 6000)) abrir();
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
    return apoyo >= 0 && bms[apoyo] ? apoyo : -1;
  }
  // ¿Falta la imagen del punto u? Vale si hay una a menos de 8 (AJUSTES.lejos)
  function falta(u) {
    var e = estadoEn(u), i = Math.max(0, Math.min(M.tramos[e.t].n - 1, Math.round(e.f) - 1)), c = cercana(e.t, i);
    return M.tramos[e.t].disp || (c >= 0 && Math.abs(c - i) <= AJUSTES.lejos) ? null : { t: e.t, i: i };
  }
  var avisoCarga = $("#avisoCarga"), faltaDesde = 0;
  setInterval(function () {
    if (!listo && plan) progresoCarga();
    if (!avisoCarga || !plan || !listo) return;
    var f = esperando || (trigger && scrollY <= trigger.end && falta(actual.u));
    faltaDesde = f ? faltaDesde || performance.now() : 0;
    avisoCarga.hidden = !f || performance.now() - faltaDesde < 350;
  }, 150);
  var fundidoMovil = null, foco = { x: 0.5 };
  function pintar(fuente, iw, ih) {
    var cw = lienzo.width, ch = lienzo.height;
    // Móvil en vertical: la imagen ocupa la parte de arriba (se ve más ancha y el
    // centro de la escena queda por encima de los textos, que van abajo).
    var vertical = ch > cw * 1.15;
    var s = vertical ? Math.max(cw / iw, ch * 0.72 / ih) : Math.max(cw / iw, ch / ih), w = iw * s, h = ih * s;
    if (!vertical) { ctx.drawImage(fuente, (cw - w) / 2, (ch - h) / 2, w, h); return; }
    ctx.fillStyle = "#08090c";
    ctx.fillRect(0, h - 2, cw, ch - h + 2);
    ctx.drawImage(fuente, (cw - w) * foco.x, 0, w, h);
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
    var quiero = real(gIdx(actual.t, actual.i)), g, fx = foco.x;
    if (modoBlob) {
      g = cercanaBitmap(quiero);
      if (g < 0 || (dibujado.g === g && dibujado.fx === fx)) { if (g !== quiero) pedirDibujoLuego(); return; }
      var bm = bms[g];
      pintar(bm, bm.width, bm.height);
    } else {
      var i = cercana(actual.t, actual.i);
      if (i < 0) return;
      g = gIdx(actual.t, i);
      if (dibujado.g === g && dibujado.fx === fx) { if (g !== quiero) pedirDibujoLuego(); return; }
      var im = imgs[actual.t][i];
      pintar(im, im.naturalWidth, im.naturalHeight);
    }
    dibujado.g = g; dibujado.fx = fx;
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
        var vista = cercanaBitmap(gActual);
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
    if (reloj.v === null || reducido) { reloj.v = h; reloj.destino = null; relojHora.textContent = fmtHora(h); return; }
    if (Math.abs(h - reloj.v) < 6) { gsap.killTweensOf(reloj); reloj.v = h; reloj.destino = null; relojHora.textContent = fmtHora(h); return; }
    if (reloj.destino === h) return;
    reloj.destino = h;
    gsap.to(reloj, { v: h, duration: 0.9, ease: "power2.inOut", overwrite: true,
      onUpdate: function () { relojHora.textContent = fmtHora(reloj.v); } });
  }
  var ultimoTramo = -1, rotulado = -1;
  function suave(x) { return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); }
  function actualizar(progreso) {
    var u = progreso * plan.U;
    actual.u = u;
    var e = estadoEn(u), T = M.tramos[e.t];
    var i = Math.max(0, Math.min(T.n - 1, Math.round(e.f) - 1));
    if (e.t !== actual.t || i !== actual.i) {
      actual.t = e.t; actual.i = i;
      var g = real(gIdx(e.t, i));
      if (g !== gActual) { dir = g > gActual ? 1 : -1; gActual = g; }
      ventana();
      pedirDibujo();
    }

    // Encuadre en vertical
    if (lienzo.height > lienzo.width * 1.15) {
      var fx = Math.round(focoEn(u) * 1000) / 1000;
      if (fx !== foco.x) { foco.x = fx; pedirDibujo(); }
    }

    // Reloj del día: en cada parada marca su hora (la del tramo o la de D.horasParadas)
    // y entre una y otra corre hacia la siguiente.
    var sig = M.tramos[e.t + 1] ? M.tramos[e.t + 1].hora : minutos(AJUSTES.horaFinal);
    var HP = D.horasParadas || {}, tuR = plan.tramosU[e.t], ya = false;
    var hA = T.hora, uA = tuR.u0, hB = sig, uB = tuR.u1;
    plan.pausas.forEach(function (q) {
      if (q.t !== e.t || ya) return;
      var h = minutos(HP[q.b && q.b.getAttribute("data-id")]);
      if (h === null) h = hA;
      if (u > q.u1) { hA = h; uA = q.u1; } else { hB = h; uB = q.u0; ya = true; }
    });
    var hora = hA + (hB - hA) * Math.pow(Math.max(0, Math.min(1, (u - uA) / ((uB - uA) || 1))), 1.8);
    ponerHora(hora);
    var enPortada = plan.pausas.length && plan.pausas[0].j === "inicio" && u < plan.pausas[0].u1;
    if (document.body._portada !== enPortada) { document.body._portada = enPortada; document.body.classList.toggle("en-portada", !!enPortada); }

    // El rótulo pasa al tramo siguiente en cuanto el reloj marca ya su hora
    var rot = M.tramos[e.t + 1] && Math.round(hora) >= sig ? e.t + 1 : e.t;
    if (rot !== rotulado) {
      rotulado = rot;
      relojTramo.textContent = M.tramos[rot].titulo;
      $$(".rail__punto", rail).forEach(function (b, n) {
        b.classList.toggle("activo", n === rot);
        if (n === rot) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
    }
    if (e.t !== ultimoTramo) { ultimoTramo = e.t; bombear(); }
    var tu = plan.tramosU[e.t];
    rail.style.setProperty("--avance", ((e.t + Math.min(1, Math.max(0, (u - tu.u0) / (tu.u1 - tu.u0 || 1)))) / M.tramos.length).toFixed(4));

    // Textos
    var F = AJUSTES.fundido;
    plan.vis.forEach(function (v) {
      var a, F = v.fu;
      if (v.u0 <= 0.001 && u < v.u1) a = 1;                      // portada: visible desde el principio
      else a = Math.min(suave((u - (v.u0 - F)) / F), 1 - suave((u - v.u1) / F));
      if (v.a === a) return;
      v.a = a;
      var visible = a > 0.001;
      v.el.style.opacity = a.toFixed(3);
      v.el.style.visibility = visible ? "visible" : "hidden";
      // Los párrafos de cada texto entran escalonados (la distancia la reparte el CSS)
      v.el.style.setProperty("--d", reducido ? "0" : ((1 - a) * (u < v.u0 ? 30 : -22)).toFixed(1));
      v.el.classList.toggle("activo", a > 0.5);
      v.el.setAttribute("aria-hidden", visible ? "false" : "true");
    });

    // Versos: cada uno entra cuando le toca, según se avanza
    var o = 0, V = plan.verso;
    if (V) {
      o = Math.min(suave((u - (V.u0 - F)) / F), 1 - suave((u - V.u1) / F));
      if (versoEl._u !== u && (o > 0 || versoEl._o > 0)) {
        var kV = (u - V.u0 + F) / ((V.u1 - V.u0) * 0.72 + F);
        versoLineas.forEach(function (l, n) {
          var kl = reducido ? 1 : suave((kV * (versoLineas.length + 0.6) - n) / 1.3);
          l.style.opacity = kl.toFixed(3);
          l.style.setProperty("--x", ((1 - kl) * 26).toFixed(1) + "px");
        });
      }
      versoEl._u = u;
      if (versoEl._o !== o) {
        versoEl._o = o;
        versoEl.style.opacity = o.toFixed(3);
        versoEl.style.visibility = o > 0.001 ? "visible" : "hidden";
        document.body.classList.toggle("en-verso", o > 0.15);
      }
    }

    // Frase de paso: una distinta en cada hueco entre dos textos
    var hueco = null;
    plan.huecos.forEach(function (q) { if (u > q.u0 && u < q.u1) hueco = q; });
    var aS = 0;
    if (hueco) {
      var ent = Math.min(0.22, (hueco.u1 - hueco.u0) / 3);
      aS = Math.min(suave((u - hueco.u0) / ent), 1 - suave((u - hueco.u1 + ent) / ent));
      if (sobretitulo._h !== hueco) {
        sobretitulo._h = hueco;
        sobreTxt.textContent = hueco.texto; sobreCita.textContent = hueco.cita;
      }
    }
    if (sobretitulo._a !== aS) {
      sobretitulo._a = aS;
      sobretitulo.style.opacity = aS.toFixed(3);
    }
  }
  var versoLineas = $$("#verso p span");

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
      b.addEventListener("click", function () { parar(); irA(posTramo(t)); });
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
  function posParada(id) {
    var p = plan.pausas.filter(function (q) { return q.b && q.b.getAttribute("data-id") === id; })[0];
    return p ? posU(p.u0 + (p.u1 - p.u0) * 0.45) : null;
  }
  function posTramo(t) {
    var p = plan.pausas.filter(function (q) { return q.t === t; })[0];
    // La caída del telón no tiene pausa propia: se va a su texto
    var tel = $$('.bloque[data-id="telon"]').some(function (b) { return +b.getAttribute("data-tramo") === t + 1; });
    if (!p && tel) return posTelon();
    return posU(p ? p.u0 + (p.u1 - p.u0) * 0.45 : plan.tramosU[t].u0 + 0.01);
  }
  function posTelon() {
    var v = plan.ventanas.filter(function (q) { return q.id === "telon"; })[0];
    return v ? posU(v.u0 + (v.u1 - v.u0) * 0.95) : 0; // al final del texto, cuando ya asoma el ruedo
  }
  function paradas() {
    var lista = plan.pausas.map(function (p) { return p.u0 < 0.01 ? 0 : posU(p.u0 + (p.u1 - p.u0) * 0.45); });
    if (plan.verso) lista.push(posU(plan.verso.u0 + (plan.verso.u1 - plan.verso.u0) * 0.86));
    lista.push(posTelon());
    // Cada frase de paso es también una parada, para que dé tiempo a leerla
    plan.huecos.forEach(function (q) { lista.push(posU((q.u0 + q.u1) / 2)); });
    // Las secciones que no caben en la pantalla tienen más de una parada.
    // Con data-para se marca un sitio donde conviene parar (cifras, Gantt).
    $$("main > .seccion").forEach(function (s) {
      var y = topeDe(s), fin = s.getBoundingClientRect().bottom + scrollY - innerHeight;
      lista.push(y);
      $$("[data-para]", s).forEach(function (m) {
        var ym = Math.round(m.getBoundingClientRect().top + scrollY - 96);
        while (ym - y > innerHeight - 20) { y = Math.round(y + innerHeight * 0.8); lista.push(y); }
        y = ym; lista.push(y);
      });
      while (y < fin - 60) { y = Math.min(y + innerHeight * 0.8, fin); lista.push(Math.round(y)); }
    });
    lista.push(document.documentElement.scrollHeight - innerHeight - pieAlto());
    return lista.sort(function (a, b) { return a - b; });
  }
  // Dónde hay que parar para ver una sección: las que llevan aire arriba lo dicen con data-aire
  function topeDe(s) {
    var c = s.querySelector("[data-tope]") || s;
    return Math.round(c.getBoundingClientRect().top + scrollY);
  }
  function pieAlto() { var p = $(".pie"); return p ? p.offsetHeight : 0; }
  function irA(y, rapido) {
    var dist = Math.abs(y - scrollY);
    var dur = Math.min(4.2, Math.max(1.1, dist / 1600));
    if (lenis && !reducido) lenis.scrollTo(y, { duration: rapido ? Math.min(dur, 1.6) : dur, easing: function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; } });
    else window.scrollTo(0, y);
  }
  // Las teclas no pasan a una parada hasta que ha llegado su imagen (como mucho, 5 segundos)
  var esperando = null;
  function irCuandoEste(y) {
    var f = y <= trigger.end ? falta(Math.max(0, (y - trigger.start) / (trigger.end - trigger.start || 1)) * plan.U) : null;
    if (!f) { esperando = null; irA(y); return; }
    var L = cola[f.t], n, k, turno = esperando = { y: y }, t1 = performance.now();
    // Se pone la primera de la lista, si no estaba ya pidiéndose
    for (n = 0; n < 4; n++) if ((k = L[n].indexOf(f.i)) >= 0) { L[n].splice(k, 1); urgentes.push({ t: f.t, i: f.i }); }
    var j = urgentes.filter(function (q) { return q.t === f.t && Math.abs(q.i - f.i) <= AJUSTES.lejos; })[0];
    if (j) { urgentes.splice(urgentes.indexOf(j), 1); enCurso++; cargarUna(j.t, j.i); }
    (function mira() {
      if (esperando !== turno) return;
      var c = cercana(f.t, f.i);
      if ((c >= 0 && Math.abs(c - f.i) <= AJUSTES.lejos) || performance.now() - t1 > AJUSTES.esperaTecla) { esperando = null; irA(y); return; }
      setTimeout(mira, 80);
    })();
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
    if (ev.key === "p" || ev.key === "P") { ev.preventDefault(); if (auto) parar(); else arrancar(); return; }
    if (document.body.classList.contains("con-menu")) return;
    if (ev.key === " " && document.activeElement === solo) return; // ya lo para su propio clic
    if (/^(Arrow|Page|Home|End| )/.test(ev.key)) parar();
    var adelante = ev.key === "ArrowRight" || ev.key === "PageDown" || (ev.key === "ArrowDown" && ev.shiftKey);
    var atras = ev.key === "ArrowLeft" || ev.key === "PageUp" || (ev.key === "ArrowUp" && ev.shiftKey);
    if (!adelante && !atras) return;
    if (ev.repeat) { ev.preventDefault(); return; }
    var y = lenis && lenis.isScrolling ? lenis.targetScroll : scrollY, L = paradas(), dest = null;
    if (adelante) { for (var i = 0; i < L.length; i++) if (L[i] > y + 8) { dest = L[i]; break; } }
    else { for (var j = L.length - 1; j >= 0; j--) if (L[j] < y - 8) { dest = L[j]; break; } if (dest === null) dest = 0; }
    if (dest === null) return;
    ev.preventDefault();
    if (esperando && esperando.y === dest) return;
    irCuandoEste(dest);
  }

  /* ---------------- Recorrido automático: avanza solo y frena en los textos ---------------- */
  var auto = null, solo = $("#solo");
  function pintarSolo() {
    solo.setAttribute("aria-pressed", auto ? "true" : "false");
    $(".solo__txt", solo).textContent = auto ? "Parar" : "Ver sin tocar nada";
    document.body.classList.toggle("en-auto", !!auto);
  }
  function parar() { if (!auto) return; gsap.ticker.remove(auto.paso); auto = null; pintarSolo(); }
  // Segundos que se queda cada texto en pantalla cuando el recorrido va solo
  var SEGUNDOS = { inicio: 6, entradas: 9, acceso: 12, animas: 20, puertas: 10, funcion: 6, verso: 9, obra: 18, telon: 3, puestos: 14, barras: 14, dj: 7, cierre: 8 };
  function arrancar() {
    if (auto) return;
    if (scrollY > trigger.end - 4) irDirecto(0);
    var u = scrollY <= trigger.end ? actual.u : 0, v = 0, antes = performance.now();
    auto = { paso: function () {
      var ahora = performance.now(), dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
      if (falta(Math.min(plan.U, u + 0.12))) { v = 0; return; } // la imagen que viene no ha llegado: espera
      var q = plan.ventanas.filter(function (w) { return u > w.u0 - 0.1 && u < w.u1; })[0];
      var frase = plan.huecos.filter(function (h) { return u > h.u0 && u < h.u1; })[0];
      var meta = q ? (q.u1 - q.u0 + 0.1) / (SEGUNDOS[q.id] || 8) : frase ? Math.min(0.42, (frase.u1 - frase.u0) / 4.5) : 0.42; // cada frase, unos 4,5 segundos
      v += (meta - v) * Math.min(1, dt * 3);
      u = Math.min(plan.U, u + v * dt);
      irDirecto(posU(u));
      if (u >= plan.U) parar();
    } };
    gsap.ticker.add(auto.paso); pintarSolo();
  }
  function irDirecto(y) { if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); }
  if (solo) solo.addEventListener("click", function () { if (auto) parar(); else arrancar(); });
  ["wheel", "touchstart"].forEach(function (n) { window.addEventListener(n, function (ev) { if (!(ev.target.closest && ev.target.closest("#solo"))) parar(); }, { passive: true }); });

  /* ---------------- 7. Montaje ---------------- */
  function medir() {
    recorridoEl.style.height = Math.round((plan.U + 1) * innerHeight) + "px";
  }
  // Rueda: cada golpe avanza según el alto, para que en 4K no haga falta el doble y en ventanas bajas no salte
  function rueda() { return Math.max(0.9, 1.1 * innerHeight / 1080); }
  function montarScroll() {
    gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
    if (!reducido && window.Lenis) {
      lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: rueda() });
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
    // Al acabar el recorrido la plaza se va quedando a oscuras debajo del programa
    ScrollTrigger.create({
      trigger: "#programa", start: "top bottom", end: "top 20%",
      onUpdate: function (self) { escena.style.setProperty("--salida", self.progress.toFixed(3)); escena.classList.toggle("saliendo", self.progress > 0.01); },
      onLeaveBack: function () { escena.style.setProperty("--salida", 0); escena.classList.remove("saliendo"); }
    });
    // La escena se oculta cuando las secciones de después la tapan del todo
    ScrollTrigger.create({
      trigger: "#programa",
      start: function () { return "top -" + Math.round(innerHeight * 0.33) + "px"; },
      onEnter: function () { escena.classList.add("tapada"); document.body.classList.add("fuera"); },
      onLeaveBack: function () { escena.classList.remove("tapada"); document.body.classList.remove("fuera"); }
    });
    ScrollTrigger.create({
      trigger: "#programa",
      start: "top 20%",
      onEnter: function () { document.body.classList.add("tras-recorrido"); },
      onLeaveBack: function () { document.body.classList.remove("tras-recorrido"); }
    });
    actualizar(0);

    // Enlaces internos con desplazamiento suave
    document.addEventListener("click", function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute("href");
      var ver = a.getAttribute("data-ver");
      var y = null;
      if (ver) y = posParada(ver);
      if (y === null) {
        if (id === "#inicio" || id === "#recorrido") y = 0;
        else {
          var dest = document.querySelector(id);
          if (!dest) return;
          y = topeDe(dest);
        }
      }
      ev.preventDefault();
      parar();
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
      if (lenis && lenis.virtualScroll && lenis.virtualScroll.options) lenis.virtualScroll.options.wheelMultiplier = rueda();
      // Se guarda dónde estaba el visitante para volver al mismo punto con la altura nueva
      if (uG === null && yFuera === null) {
        var fin = trigger.end;
        if (scrollY <= fin) uG = actual.u;
        else { var ent = $("#programa"); yFuera = ent ? scrollY - (ent.getBoundingClientRect().top + scrollY) : null; }
      }
      clearTimeout(tRes);
      tRes = setTimeout(function () {
        medir(); ajustarLienzo(); ScrollTrigger.refresh();
        var y = null;
        if (uG !== null) y = posU(uG);
        else if (yFuera !== null) { var ent = $("#programa"); if (ent) y = ent.getBoundingClientRect().top + scrollY + yFuera; }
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
    textos: function () { return { u: actual.u, frase: sobretitulo._a > 0.02 ? sobreTxt.textContent : "", bloques: plan.vis.filter(function (v) { return v.a > 0.02; }).map(function (v) { return v.el.getAttribute("data-id") || "inicio"; }), verso: versoEl._o || 0 }; },
    irU: function (u) { irDirecto(posU(u)); ScrollTrigger.update(); }, plan: function () { return plan; },
    lenis: function () { return lenis; }, irA: irA,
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
    if (modoBlob) document.body.classList.add("armando"); else imagenesDeParadas(); // con servidor se cambian cuando ya está pedido lo importante
    gActual = real(0);
    montarRail();
    ajustarLienzo();
    montarScroll();
    bombear();
    setTimeout(function () { if (!listo && cargadas) abrir(); }, 10000);
    setTimeout(function () { if (!listo) estadoCarga.textContent = "La conexión va lenta, un momento"; }, 8000);
    setTimeout(function () { if (!listo && !cargadas) fallo("El recorrido no ha podido cargarse. Recarga la página o sigue bajando para ver el programa."); }, 45000);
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
      if (dest) setTimeout(function () { irDirecto(topeDe(dest)); }, 120);
    }
  }).catch(function (err) {
    console.error(err);
    fallo("El recorrido no ha podido cargarse. Recarga la página o sigue bajando para ver el programa.");
  });
})();
