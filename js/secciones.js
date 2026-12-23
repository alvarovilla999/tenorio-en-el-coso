/* Lo que se mueve fuera del recorrido: menú del móvil, entradas suaves de cada sección
   y el telón del final. Necesita gsap y ScrollTrigger (ya cargados). */
(function () {
  "use strict";
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reducido = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Menú del móvil ---------- */
  var boton = $("#abrirMenu"), menu = $("#menuMovil");
  function lenis() { return window.__tenorio && window.__tenorio.lenis(); }
  function menuA(abierto) {
    if (menu.hidden === !abierto) return;
    menu.hidden = !abierto;
    boton.setAttribute("aria-expanded", abierto ? "true" : "false");
    $(".hamburguesa__txt", boton).textContent = abierto ? "Cerrar" : "Menú";
    document.body.classList.toggle("con-menu", abierto);
    ["#escena", "#contenido", ".pie"].forEach(function (s) { var e = $(s); if (e) e.inert = abierto; });
    var l = lenis(); if (l) { if (abierto) l.stop(); else l.start(); }
    if (abierto) $("a", menu).focus({ preventScroll: true });
  }
  boton.addEventListener("click", function () { menuA(menu.hidden); });
  // Antes que el salto suave de recorrido.js, para que el desplazamiento ya esté libre
  menu.addEventListener("click", function (ev) { if (ev.target.closest("a")) menuA(false); });
  $(".cabecera .boton").addEventListener("click", function () { menuA(false); });
  $(".cabecera .marca").addEventListener("click", function () { menuA(false); });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && !menu.hidden) { menuA(false); boton.focus(); }
  });
  window.addEventListener("resize", function () { if (innerWidth > 1100) menuA(false); });

  /* ---------- Entradas suaves ---------- */
  if (!reducido && window.IntersectionObserver) {
    var grupos = [".seccion .titulo", ".compra > *", ".plano", ".acto", ".franja", ".plato", ".mapa-ruedo", ".barra-larga", ".tira figure", ".preguntas__img", ".filas > div", ".preguntas details", ".dias li", ".accesible__lista li", ".cifras > div", ".equipo li", ".modelo figure"];
    var ob = new IntersectionObserver(function (L) {
      L.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visto"); ob.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    grupos.forEach(function (s) {
      $$(s).forEach(function (n) {
        var i = Array.prototype.indexOf.call(n.parentNode.children, n);
        n.classList.add("entra"); n.style.setProperty("--i", Math.min(i, 9)); ob.observe(n);
      });
    });
  }

  /* ---------- Informe y presentación (datos.js, «documentos») ----------
     Cada botón sale solo si su archivo está en la carpeta. */
  function existe(url, si) {
    if (location.protocol !== "file:") {
      fetch(url, { method: "HEAD", cache: "no-cache" }).then(function (r) { if (r.ok) si(); }).catch(function () {});
      return;
    }
    // Con doble clic no se puede usar fetch: se pide como recurso y se mira si llega
    var l = document.createElement("link");
    l.rel = "prefetch"; l.href = url; l.onload = si;
    document.head.appendChild(l);
  }
  /* En la web pública, desde un ordenador, el botón la abre en el PowerPoint instalado (en el
     visor las primeras diapositivas tardan en cargar y pierden la animación), y al lado quedan
     el visor de Microsoft, que admite hasta 10 MB, y la descarga. En el móvil, el visor.
     En el ordenador, sin internet, ese visor no funciona: el botón abre el archivo. */
  function presentacion() {
    var url = new URL(docs.presentacion, document.baseURI), publica = location.protocol === "https:" && !/^(localhost|127\.|\[::1\])/.test(location.host);
    // La versión de la página va en la dirección: así el visor no enseña una copia antigua
    var guion = document.querySelector('script[src*="secciones.js"]'), v = /\?v=\d+/.exec(guion ? guion.src : "");
    var visor = "https://view.officeapps.live.com/op/embed.aspx?src=" + encodeURIComponent(url.href + (v ? v[0] : ""));
    // Windows o Mac; el iPad se presenta como un Mac, pero tiene pantalla táctil
    var ua = navigator.userAgent, ordenador = /Windows NT/.test(ua) || (/Macintosh/.test(ua) && !(navigator.maxTouchPoints > 1));
    $$('[data-doc="presentacion"]').forEach(function (a) {
      if (publica && ordenador) { a.textContent = "Abrir en PowerPoint"; a.removeAttribute("target"); a.href = "ms-powerpoint:ofv|u|" + url.href; }
      else if (publica) a.href = visor;
      else { a.textContent = "Abrir la presentación (PowerPoint)"; a.removeAttribute("target"); a.setAttribute("download", url.pathname.split("/").pop()); }
    });
    if (publica) $$('[data-doc="powerpoint"]').forEach(function (a) { a.href = url.href; a.hidden = false; if (ordenador) a.textContent = "Descargarla"; });
    if (publica && ordenador) $$('[data-doc="visor"]').forEach(function (a) { a.href = visor; a.hidden = false; });
  }
  var docs = (window.TENORIO && window.TENORIO.documentos) || {};
  if (docs.mostrar) ["informe", "presentacion"].forEach(function (id) {
    if (docs[id]) existe(docs[id], function () {
      $$('[data-doc="' + id + '"]').forEach(function (a) { a.href = docs[id]; a.hidden = false; a.parentNode.hidden = false; });
      if (id === "presentacion") presentacion();
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    });
  });

  /* ---------- Telón del final ---------- */
  var final = $("#final");
  if (final && window.gsap && window.ScrollTrigger) {
    if (reducido) final.style.setProperty("--cierre", 1);
    else {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.create({
        trigger: final, start: "top 35%", end: "bottom bottom",
        onUpdate: function (s) { pone(s.progress); }, onRefresh: function (s) { pone(s.progress); }
      });
    }
  }
  function pone(p) {
    final.style.setProperty("--cierre", Math.min(1, p / 0.72).toFixed(4));
    final.classList.toggle("cerrado", p > 0.6);
  }
})();
