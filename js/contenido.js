/* Rellena la página con los datos de datos.js (precios, puestos, carta, equipo...)
   y monta el selector de entradas con el plano de la plaza. */
(function () {
  "use strict";
  var D = window.TENORIO;
  if (!D) return;

  var euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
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
  $$("[data-precio-min]").forEach(function (n) { n.textContent = euro.format(min); });

  /* Precios en el recorrido */
  var ulP = $("#preciosRecorrido");
  if (ulP) D.entradas.forEach(function (e) {
    var li = el("li", "precio");
    li.style.setProperty("--zona", e.color);
    li.appendChild(el("span", "precio__nombre", e.nombre));
    li.appendChild(el("span", "precio__cifra", euro.format(e.precio)));
    ulP.appendChild(li);
  });

  /* Puestos */
  var olP = $("#puestosRecorrido");
  if (olP) D.puestos.forEach(function (p) {
    var li = el("li", "puesto");
    li.style.setProperty("--color", p.color);
    li.appendChild(el("span", "puesto__nombre", p.nombre));
    li.appendChild(el("span", "puesto__sub", p.carta && p.carta.length ? p.carta.join(", ") : p.sub));
    olP.appendChild(li);
  });

  /* Carta de la barra */
  var ulC = $("#cartaBarra");
  if (ulC) D.barras.carta.forEach(function (c) {
    var li = el("li");
    li.appendChild(el("span", "carta__nombre", c.nombre));
    li.appendChild(el("span", "carta__puntos"));
    li.appendChild(el("span", "carta__precio", euro.format(c.precio)));
    ulC.appendChild(li);
  });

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
  function arco(r0, r1, a0, a1) {
    // a0, a1 en grados (0 = este, sentido horario en pantalla)
    var rad = Math.PI / 180, g = a1 - a0 > 180 ? 1 : 0;
    var p = function (r, a) { return [(r * Math.cos(a * rad)).toFixed(2), (r * Math.sin(a * rad)).toFixed(2)]; };
    // Borde exterior poligonal (la plaza tiene 50 lados) e interior redondo (el ruedo)
    var lado = 360 / 50, ext = [p(r1, a0)];
    for (var v = Math.ceil(a0 / lado) * lado; v < a1; v += lado) if (v > a0) ext.push(p(r1 / Math.cos(Math.PI / 50), v));
    ext.push(p(r1, a1));
    var C = p(r0, a1), E = p(r0, a0);
    return "M" + ext.join(" L") + " L" + C + " A" + r0 + "," + r0 + " 0 " + g + " 0 " + E + "Z";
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
    // Sectores: la sombra al oeste (izquierda), el sol al este (derecha) y sol y sombra entre medias.
    var orden = ["sombra", "solsombra", "sol", "solsombra"];
    var porId = {};
    D.entradas.forEach(function (e) { porId[e.id] = e; });
    var cs = porId.solsombra ? porId.solsombra.cuota / 2 : 0;
    var tramos = [
      { id: "sombra", ang: (porId.sombra ? porId.sombra.cuota : 0.25) * 360 },
      { id: "solsombra", ang: cs * 360 },
      { id: "sol", ang: (porId.sol ? porId.sol.cuota : 0.4) * 360 },
      { id: "solsombra", ang: cs * 360 }
    ];
    var ini = 180 - tramos[0].ang / 2; // sombra centrada al oeste
    tramos.forEach(function (t, k) {
      var z = porId[t.id];
      if (!z || t.ang <= 0) return;
      var g = svgEl("path", { d: arco(52, 96, ini + 0.8, ini + t.ang - 0.8), class: "plano__sector", fill: z.color, "data-zona": t.id });
      var tt = svgEl("title", {}); tt.textContent = z.nombre + ", " + euro.format(z.precio);
      g.appendChild(tt);
      svg.appendChild(g);
      (sectores[t.id] = sectores[t.id] || []).push(g);
      ini += t.ang;
    });
    // Callejón y ruedo
    svg.appendChild(svgEl("circle", { r: 50, class: "plano__callejon" }));
    svg.appendChild(svgEl("circle", { r: 46, class: "plano__ruedo" }));
    // Escenario central con pasarela
    svg.appendChild(svgEl("rect", { x: -46, y: -2.2, width: 34, height: 4.4, class: "plano__pasarela" }));
    svg.appendChild(svgEl("circle", { r: 12, class: "plano__escenario" }));
    var tx = svgEl("text", { y: 3.4, class: "plano__texto" }); tx.textContent = "Escenario";
    svg.appendChild(tx);
    // Rótulos de zona
    [["Sombra", -74, 0], ["Sol", 74, 0]].forEach(function (r) {
      var t = svgEl("text", { x: r[1], y: r[2] + 3, class: "plano__zona" }); t.textContent = r[0];
      svg.appendChild(t);
    });
    var tn = svgEl("text", { x: 0, y: -71, class: "plano__zona plano__zona--peq" }); tn.textContent = "Sol y sombra";
    var ts = svgEl("text", { x: 0, y: 77, class: "plano__zona plano__zona--peq" }); ts.textContent = "Sol y sombra";
    svg.appendChild(tn); svg.appendChild(ts);
  }

  /* ---------- Selector de entradas ---------- */
  var zonasBox = $("#zonas"), salida = $("#cantidad"), totalEl = $("#total");
  var estado = { zona: D.entradas[1] ? D.entradas[1].id : D.entradas[0].id, n: 2 };
  function pintar() {
    var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0];
    salida.textContent = estado.n;
    totalEl.textContent = euro.format(z.precio * estado.n);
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
      b.appendChild(el("span", "zona__precio", euro.format(e.precio)));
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

  /* Diálogo de compra simulada */
  var dlg = $("#dialogoCompra"), btn = $("#comprar");
  if (btn && dlg) btn.addEventListener("click", function () {
    var z = D.entradas.filter(function (e) { return e.id === estado.zona; })[0];
    $("#dialogoResumen").textContent = estado.n + (estado.n === 1 ? " entrada de " : " entradas de ") + z.nombre + ", " + euro.format(z.precio * estado.n) + " con IVA. " + D.evento.fecha + ".";
    if (dlg.showModal) dlg.showModal(); else alert($("#dialogoResumen").textContent);
  });
})();
