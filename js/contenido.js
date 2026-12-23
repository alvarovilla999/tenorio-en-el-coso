/* Rellena la página con los datos de datos.js (precios, puestos, carta, equipo...)
   y monta el selector de entradas con el plano de la plaza. */
(function () {
  "use strict";
  var D = window.TENORIO;
  if (!D) return;

  var euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
  /* Entradas: sin decimales si el importe es redondo (18 €, 19,50 €) */
  function importe(v) { return euro.format(v).replace(/,00(?=\D*$)/, ""); }
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function dato(ruta) {
    return ruta.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, D);
  }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  /* Textos sueltos: <span data-dato="ruta.del.dato"> */
  $$("[data-dato]").forEach(function (n) {
    var v = dato(n.getAttribute("data-dato"));
    if (typeof v === "string") n.textContent = v;
  });

  /* Precio mínimo */
  var min = Math.min.apply(null, D.entradas.map(function (e) { return e.precio; }));
  $$("[data-precio-min]").forEach(function (n) { n.textContent = importe(min); });

  /* Precios en el recorrido */
  var ulP = $("#preciosRecorrido");
  if (ulP) D.entradas.forEach(function (e) {
    var li = el("li", "precio");
    li.style.setProperty("--zona", e.color);
    li.appendChild(el("span", "precio__nombre", e.nombre));
    li.appendChild(el("span", "precio__cifra", importe(e.precio)));
    ulP.appendChild(li);
  });

  /* Puestos */
  var olP = $("#puestosRecorrido");
  if (olP) D.puestos.forEach(function (p) {
    var li = el("li", "puesto");
    li.style.setProperty("--color", p.color);
    li.appendChild(el("span", "puesto__nombre", p.nombre));
    li.appendChild(el("span", "puesto__sub", p.sub));
    olP.appendChild(li);
  });

  /* Carta de la barra */
  $$("#cartaBarra, #cartaCena").forEach(function (ulC) { D.barras.carta.forEach(function (c) {
    var li = el("li");
    li.appendChild(el("span", "carta__nombre", c.nombre));
    li.appendChild(el("span", "carta__puntos"));
    li.appendChild(el("span", "carta__precio", importe(c.precio)));
    ulC.appendChild(li);
  }); });

  /* Accesibilidad */
  var ulA = $("#listaAccesible");
  if (ulA) D.accesibilidad.forEach(function (a) {
    var li = el("li");
    li.appendChild(el("h3", null, a.titulo));
    li.appendChild(el("p", null, a.texto));
    ulA.appendChild(li);
  });

  /* Equipo */
  var ulE = $("#equipo");
  if (ulE) D.proyecto.equipo.forEach(function (m) {
    var li = el("li");
    li.appendChild(el("span", "equipo__nombre", m.nombre));
    li.appendChild(el("span", "equipo__papel", m.papel));
    ulE.appendChild(li);
  });

  /* ---------- Plano de la plaza (SVG) ---------- */
  var svg = $("#planoPlaza");
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, at) {
    var e = document.createElementNS(NS, tag);
    for (var k in at) e.setAttribute(k, at[k]);
    return e;
  }
  function anillo(r0, r1) {
    // Anillo entero: borde exterior de 50 lados (como la fachada) y hueco redondo
    var R = r1 / Math.cos(Math.PI / 50), ext = [];
    for (var i = 0; i < 50; i++) ext.push((R * Math.cos(i * Math.PI / 25)).toFixed(2) + "," + (R * Math.sin(i * Math.PI / 25)).toFixed(2));
    return "M" + ext.join(" L") + "Z M" + r0 + ",0 A" + r0 + "," + r0 + " 0 1 0 " + (-r0) + ",0 A" + r0 + "," + r0 + " 0 1 0 " + r0 + ",0Z";
  }
  var sectores = {};
  if (svg) {
    // Fachada poligonal de 50 lados
    var pts = [];
    for (var i = 0; i < 50; i++) {
      var a = (i / 50) * Math.PI * 2;
      pts.push((104 * Math.cos(a)).toFixed(2) + "," + (104 * Math.sin(a)).toFixed(2));
    }
    svg.appendChild(svgEl("polygon", { points: pts.join(" "), class: "plano__fachada" }));
    // Zonas en tres anillos, con las proporciones de la vista cenital del recorrido:
    // tendido bajo junto al ruedo, tendido alto detrás y grada bajo la cubierta.
    D.entradas.forEach(function (z) {
      var g = svgEl("path", { d: anillo(z.anillo[0], z.anillo[1]), "fill-rule": "evenodd", class: "plano__sector", fill: z.color, "data-zona": z.id });
      var tt = svgEl("title", {}); tt.textContent = z.nombre + ", " + importe(z.precio);
      g.appendChild(tt);
      svg.appendChild(g);
      sectores[z.id] = [g];
    });
    // Escaleras de los tendidos
    var tendidos = D.entradas.filter(function (z) { return z.id !== "grada"; });
    var r0 = Math.min.apply(null, tendidos.map(function (z) { return z.anillo[0]; }));
    var r1 = Math.max.apply(null, tendidos.map(function (z) { return z.anillo[1]; }));
    for (var k = 0; k < 20; k++) {
      var b = (k + 0.5) * Math.PI / 10, c = Math.cos(b), s = Math.sin(b);
      svg.appendChild(svgEl("line", { x1: (r0 * c).toFixed(2), y1: (r0 * s).toFixed(2), x2: (r1 * c).toFixed(2), y2: (r1 * s).toFixed(2), class: "plano__escalera" }));
    }
    // Callejón y ruedo
    svg.appendChild(svgEl("circle", { r: 56.4, class: "plano__callejon" }));
    svg.appendChild(svgEl("circle", { r: 52, class: "plano__ruedo" }));
    // Escenario central con pasarela, hacia el mismo lado que en el recorrido
    svg.appendChild(svgEl("rect", { x: -53, y: -1.6, width: 41, height: 3.2, class: "plano__pasarela" }));
    svg.appendChild(svgEl("circle", { r: 14, class: "plano__escenario" }));
    var tx = svgEl("text", { y: 1.8, class: "plano__texto" }); tx.textContent = "Escenario";
    svg.appendChild(tx);
    // Rótulos de zona, siguiendo la curva de cada anillo
    D.entradas.forEach(function (z) {
      var r = (z.anillo[0] + z.anillo[1]) / 2 - 2.6, id = "curva-" + z.id;
      svg.appendChild(svgEl("path", { id: id, d: "M" + (-r) + ",0 A" + r + "," + r + " 0 0 1 " + r + ",0", fill: "none" }));
      var t = svgEl("text", { class: "plano__zona" }), tp = svgEl("textPath", { href: "#" + id, startOffset: "50%" });
      tp.textContent = z.nombre;
      t.appendChild(tp); svg.appendChild(t);
    });
  }

  /* ---------- Selector de entradas ---------- */
  var zonasBox = $("#zonas"), salida = $("#cantidad"), totalEl = $("#total");
  var estado = { zona: D.entradas[1] ? D.entradas[1].id : D.entradas[0].id, n: 2 };
  function pintar() {
    var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0];
    salida.textContent = estado.n;
    totalEl.textContent = importe(z.precio * estado.n);
    $$(".zona", zonasBox).forEach(function (b) {
      var on = b.getAttribute("data-zona") === estado.zona;
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    Object.keys(sectores).forEach(function (id) {
      sectores[id].forEach(function (p) { p.classList.toggle("activo", id === estado.zona); });
    });
    if (svg) svg.classList.add("con-seleccion");
  }
  if (zonasBox) {
    D.entradas.forEach(function (e) {
      var b = el("button", "zona");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("data-zona", e.id);
      b.style.setProperty("--zona", e.color);
      b.appendChild(el("span", "zona__muestra"));
      b.appendChild(el("span", "zona__nombre", e.nombre));
      b.appendChild(el("span", "zona__precio", importe(e.precio)));
      b.addEventListener("click", function () { estado.zona = e.id; pintar(); });
      zonasBox.appendChild(b);
    });
    zonasBox.addEventListener("keydown", function (ev) {
      var ids = D.entradas.map(function (e) { return e.id; });
      var i = ids.indexOf(estado.zona);
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") i = (i + 1) % ids.length;
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") i = (i - 1 + ids.length) % ids.length;
      else return;
      ev.preventDefault(); ev.stopPropagation();
      estado.zona = ids[i]; pintar();
      $('.zona[data-zona="' + ids[i] + '"]', zonasBox).focus();
    });
    Object.keys(sectores).forEach(function (id) {
      sectores[id].forEach(function (p) {
        p.addEventListener("click", function () { estado.zona = id; pintar(); });
      });
    });
    $("#menos").addEventListener("click", function () { estado.n = Math.max(1, estado.n - 1); pintar(); });
    $("#mas").addEventListener("click", function () { estado.n = Math.min(D.maxEntradasPorCompra || 8, estado.n + 1); pintar(); });
    pintar();
  }

  /* ---------- Programa del día ---------- */
  var olG = $("#listaPrograma"), fondo = $("#programaFondo"), franja = $("#franja");
  if (olG) {
    var filas = [];
    var mins = function (h) { var p = h.split(":"), v = +p[0] * 60 + +p[1]; return v < 360 ? v + 1440 : v; };
    var DIA0 = 600, DIA1 = 1500; // de 10:00 a 01:00
    var elegir = function (n) {
      filas.forEach(function (f, k) {
        var on = k === n;
        f.li.classList.toggle("activo", on);
        f.b.setAttribute("aria-expanded", on ? "true" : "false");
        f.img.classList.toggle("activo", on);
        f.tramo.classList.toggle("activo", on);
        f.a.tabIndex = on ? 0 : -1;
      });
    };
    D.programa.forEach(function (g, n) {
      var li = el("li", "acto"), b = el("button", "acto__boton"), c = el("div", "acto__cuerpo"), d = el("div");
      b.type = "button"; b.setAttribute("aria-controls", "acto-" + n); c.id = "acto-" + n;
      b.appendChild(el("span", "acto__hora", g.hora));
      b.appendChild(el("span", "acto__titulo", g.titulo));
      b.appendChild(el("span", "acto__fin", g.fin ? (g.fin === "01:00" ? "hasta la " : "hasta las ") + g.fin : ""));
      d.appendChild(el("p", null, g.texto));
      var pie = el("p", "acto__pie"); pie.appendChild(el("strong", null, g.dato));
      var a = el("a", null, "Verlo en la plaza"); a.href = "#recorrido"; a.setAttribute("data-ver", g.ver);
      a.setAttribute("aria-label", "Ver en la plaza: " + g.titulo);
      pie.appendChild(a); d.appendChild(pie); c.appendChild(d);
      li.appendChild(b); li.appendChild(c); olG.appendChild(li);
      var img = el("div", "programa__img"); img.style.backgroundImage = 'url("assets/img/escenas/' + g.ver + '.webp")';
      fondo.appendChild(img);
      var t = el("span", "franja__tramo"), a0 = mins(g.hora), a1 = g.fin ? mins(g.fin) : a0 + 60;
      t.style.left = (100 * (a0 - DIA0) / (DIA1 - DIA0)) + "%"; t.style.width = (100 * (a1 - a0) / (DIA1 - DIA0)) + "%";
      if (g.pausa) { // hueco en la franja mientras no hay actividad
        var h0 = (100 * (mins(g.pausa[0]) - a0) / (a1 - a0)) + "%", h1 = (100 * (mins(g.pausa[1]) - a0) / (a1 - a0)) + "%";
        t.style.webkitMaskImage = t.style.maskImage = "linear-gradient(90deg, #000 " + h0 + ", transparent " + h0 + ", transparent " + h1 + ", #000 " + h1 + ")";
      }
      if (n === 4) t.classList.add("franja__tramo--baja");
      franja.appendChild(t);
      b.addEventListener("click", function () { elegir(n); });
      filas.push({ li: li, b: b, img: img, tramo: t, a: a });
    });
    [["10:00", 0], ["14:00", 240], ["18:00", 480], ["22:00", 720], ["01:00", 900]].forEach(function (h) {
      var m = el("span", "franja__hora", h[0]); m.style.left = (100 * h[1] / 900) + "%"; franja.appendChild(m);
    });
    elegir(2);
  }

  /* ---------- Puestos en el plano del ruedo ---------- */
  var ruedo = $("#planoCena"), olM = $("#menuPuestos");
  if (ruedo && olM) {
    var pone = function (tag, at, donde) { var e = svgEl(tag, at); (donde || ruedo).appendChild(e); return e; };
    pone("circle", { r: 118, class: "ruedo__tendido" });
    pone("circle", { r: 106, class: "ruedo__barrera" });
    pone("circle", { r: 101, class: "ruedo__arena" });
    pone("rect", { x: -103, y: -4, width: 76, height: 8, class: "ruedo__pasarela" });
    pone("circle", { r: 29, class: "ruedo__escenario" });
    var te = pone("text", { y: 3, class: "ruedo__texto" }); te.textContent = "Escenario";
    var en = function (r, g) { var a = g * Math.PI / 180; return [r * Math.cos(a), -r * Math.sin(a)]; };
    D.barras.enRuedo.forEach(function (b) {
      var q = en(88, b.ang), g = pone("g", { transform: "translate(" + q[0].toFixed(1) + " " + q[1].toFixed(1) + ") rotate(" + (90 - b.ang) + ")", class: "ruedo__barra" });
      pone("rect", { x: -15, y: -5.5, width: 30, height: 11, rx: 1.5 }, g);
      var t = pone("text", { y: 2.6, transform: b.ang > 180 ? "rotate(180)" : "rotate(0)" }, g); t.textContent = "Barra";
      var ti = pone("title", {}, g); ti.textContent = b.nombre;
    });
    var pins = [], filasP = [];
    var elegido = $("#puestoElegido");
    var elegirP = function (n) {
      var P = D.puestos[n];
      elegido.textContent = "";
      elegido.appendChild(el("strong", null, (n + 1) + ". " + P.nombre));
      elegido.appendChild(el("span", null, P.sub));
      pins.forEach(function (g, k) { g.classList.toggle("activo", k === n); g.setAttribute("aria-pressed", k === n ? "true" : "false"); });
      filasP.forEach(function (f, k) { f.li.classList.toggle("activo", k === n); f.b.setAttribute("aria-pressed", k === n ? "true" : "false"); });
    };
    D.puestos.forEach(function (p, n) {
      var q = en(86, p.ang);
      var g = pone("g", { transform: "translate(" + q[0].toFixed(1) + " " + q[1].toFixed(1) + ")", class: "ruedo__puesto", tabindex: "0", role: "button", "aria-label": p.nombre + ", " + p.sub });
      pone("circle", { r: 14, class: "ruedo__toque" }, g);
      pone("circle", { r: 10.5, class: "ruedo__pin" }, g);
      var t = pone("text", { y: 4 }, g); t.textContent = n + 1;
      g.addEventListener("click", function () { elegirP(n); });
      g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); elegirP(n); } });
      pins.push(g);
      var li = el("li"), b = el("button", "plato"); b.type = "button";
      b.appendChild(el("span", "plato__n", n + 1));
      b.appendChild(el("span", "plato__nombre", p.nombre));
      b.appendChild(el("span", "plato__sub", p.sub));
      b.appendChild(el("span", "plato__carta", p.carta[0] + ", " + p.carta[1].charAt(0).toLowerCase() + p.carta[1].slice(1)));
      b.addEventListener("click", function () { elegirP(n); });
      li.appendChild(b); olM.appendChild(li); filasP.push({ li: li, b: b });
    });
    elegirP(0);
  }

  /* ---------- Plano del barrio ---------- */
  var barrio = $("#planoBarrio"), MP = window.TENORIO_MAPA;
  if (barrio && MP) {
    var q = function (tag, at, txt) { var e = svgEl(tag, at); if (txt) e.textContent = txt; barrio.appendChild(e); return e; };
    q("path", { d: MP.calles, class: "barrio__calle" });
    q("path", { d: MP.peatonal, class: "barrio__peatonal" });
    q("path", { d: MP.grandes, class: "barrio__grande" });
    q("path", { d: MP.arboles, class: "barrio__arbol" });
    q("path", { d: MP.edificios, class: "barrio__edificio" });
    q("circle", { r: 46.5, class: "barrio__plaza" });
    q("circle", { r: 25, class: "barrio__ruedo" });
    q("circle", { r: 46.5, class: "barrio__pulso" });
    q("path", { id: "ejePaseo", d: "M-137 184L-100 66L-69 -74L-20 -205", fill: "none" });
    var tp = q("text", { class: "barrio__rotulo", dy: 4 }), tpp = svgEl("textPath", { href: "#ejePaseo", startOffset: "50%" });
    tpp.textContent = "Paseo de Zorrilla"; tp.appendChild(tpp);
    q("text", { x: 0, y: 5, class: "barrio__nombre" }, "La plaza");
    q("path", { d: "M-6 -48L-12 -58L0 -58Z", class: "barrio__entrada" });
    q("text", { x: -6, y: -64, class: "barrio__puerta" }, "Entrada, calle Coso");
  }

  /* ---------- Preguntas ---------- */
  var cajaQ = $("#listaPreguntas");
  if (cajaQ) D.preguntas.forEach(function (x) {
    var d = el("details"); d.appendChild(el("summary", null, x.p)); d.appendChild(el("p", null, x.r)); cajaQ.appendChild(d);
  });

  /* ---------- Cuenta atrás ---------- */
  var ca = $("#cuentaAtras");
  if (ca) {
    var hoy = new Date(), dias = Math.round((Date.UTC(2027, 9, 30) - Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 864e5);
    ca.textContent = dias > 1 ? "Faltan " + dias + " días" : dias === 1 ? "Es mañana" : dias === 0 ? "Es hoy" : "";
  }

  /* ---------- Compra simulada: el boleto ---------- */
  var dlg = $("#dialogoCompra"), btn = $("#comprar"), cajaB = $("#dialogoBoleto"), cual = 0;
  function campo(dl, nombre, valor, clase) {
    var d = el("div", clase); d.appendChild(el("dt", null, nombre)); d.appendChild(el("dd", null, valor)); dl.appendChild(d);
  }
  function crearBoleto(z, k, papel) {
    var ob = D.programa.filter(function (g) { return g.ver === "obra"; })[0], m = z.muestra || { fila: 1, asiento: 1 };
    var asiento = m.asiento + k, num = "TC-" + z.id.toUpperCase() + "-" + ("0" + m.fila).slice(-2) + "-" + ("00" + asiento).slice(-3);
    var b = el("article", "boleto"); b.setAttribute("data-zona", z.id); b.style.setProperty("--zona", z.color); b.style.setProperty("--matriz", z.matriz);
    b.setAttribute("aria-label", "Entrada de " + z.nombre + ", fila " + m.fila + ", asiento " + asiento);
    var pic = el("picture", "boleto__fondo"), so = el("source"), im = el("img");
    so.media = "(max-width: 720px)"; so.srcset = "assets/img/boleto/" + z.id + "_vertical.webp"; im.src = "assets/img/boleto/" + z.id + "_horizontal.webp"; im.alt = "";
    if (!papel) pic.appendChild(so); // en papel, siempre el apaisado
    pic.appendChild(im); b.appendChild(pic);
    var c = el("div", "boleto__cuerpo"), t = el("p", "boleto__titulo");
    c.appendChild(el("p", "boleto__obra", "Don Juan Tenorio, de José Zorrilla"));
    t.appendChild(document.createTextNode("Tenorio ")); t.appendChild(el("i", null, "en el")); t.appendChild(document.createTextNode(" Coso")); c.appendChild(t);
    c.appendChild(el("p", "boleto__fecha", D.evento.fecha + ", " + ob.hora));
    c.appendChild(el("p", "boleto__lugar", D.evento.lugar + ". Puertas a las " + D.evento.apertura));
    var dl = el("dl", "boleto__datos");
    campo(dl, "Zona", z.nombre, "boleto__zona"); campo(dl, "Fila", String(m.fila)); campo(dl, "Asiento", String(asiento)); campo(dl, "Precio", importe(z.precio));
    c.appendChild(dl); b.appendChild(c);
    var mt = el("div", "boleto__matriz"); mt.setAttribute("aria-hidden", "true");
    mt.appendChild(el("p", "boleto__mzona", z.nombre)); mt.appendChild(el("p", "boleto__mpers", z.personaje)); mt.appendChild(el("p", "boleto__mfila", "Fila " + m.fila)); mt.appendChild(el("p", "boleto__mfila", "Asiento " + asiento));
    // Barras de adorno: no codifican nada
    var sv = svgEl("svg", { viewBox: "0 0 120 40", preserveAspectRatio: "none", class: "boleto__barras" }), x = 0, r = m.fila * 97 + asiento * 31 + z.precio;
    while (x < 118) { r = (r * 73 + 41) % 997; var w = 1 + r % 3; sv.appendChild(svgEl("rect", { x: x, y: 0, width: w, height: 40 })); x += w + 1 + (r >> 3) % 3; }
    mt.appendChild(sv); mt.appendChild(el("p", "boleto__num", num)); mt.appendChild(el("p", "boleto__muestra", "Muestra sin valor")); b.appendChild(mt);
    return b;
  }
  function verBoleto() {
    var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0];
    cajaB.textContent = ""; cajaB.appendChild(crearBoleto(z, cual));
    $("#pasaBoletos").hidden = estado.n < 2;
    $("#boletoCual").textContent = "Entrada " + (cual + 1) + " de " + estado.n;
    $("#boletoAntes").disabled = cual === 0; $("#boletoSigue").disabled = cual === estado.n - 1;
  }
  if (btn && dlg) {
    btn.addEventListener("click", function () {
      var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0];
      $("#dialogoTitulo").textContent = "Nos vemos en " + (z.id === "grada" ? "la " : "el ") + z.nombre.toLowerCase();
      $("#dialogoResumen").textContent = estado.n + (estado.n === 1 ? " entrada, " : " entradas, ") + importe(z.precio * estado.n) + " con IVA";
      cual = 0; verBoleto();
      if (dlg.showModal) { dlg.showModal(); dlg.scrollTop = 0; } else alert($("#dialogoResumen").textContent);
    });
    // Se imprimen todas las entradas de la compra; desde ahí el navegador deja guardar en PDF
    $("#imprimirBoleto").addEventListener("click", function () {
      var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0], hoja = $("#impresion"), fotos = [];
      hoja.textContent = "";
      for (var k = 0; k < estado.n; k++) hoja.appendChild(crearBoleto(z, k, true));
      $$("img", hoja).forEach(function (i) { if (i.decode) fotos.push(i.decode().catch(function () {})); });
      Promise.all(fotos).then(function () { window.print(); });
    });
    $("#boletoAntes").addEventListener("click", function () { cual = Math.max(0, cual - 1); verBoleto(); });
    $("#boletoSigue").addEventListener("click", function () { cual = Math.min(estado.n - 1, cual + 1); verBoleto(); });
  }
})();
