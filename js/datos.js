/* ==========================================================================
   DATOS DEL EVENTO: «Tenorio en el Coso»
   --------------------------------------------------------------------------
   Este es el ÚNICO sitio donde hay que tocar para cambiar precios, fechas,
   puestos o la carta. La web lee todo de aquí al abrirse.

   Precios de las entradas: Excel «GESTION II corregido (editado por el equipo
   15-12)», pestaña «Ingresos y resultado». Sin IVA, celdas B13:B15 (12, 18 y
   24 €); con el 10 % de IVA, celdas B43:B45 (13,20, 19,80 y 26,40 €), que son
   los que se muestran. Si el equipo los cambia, basta con tocar las tres cifras
   de «precio» de abajo. La carta de las barras no sale del Excel: es orientativa.
   ========================================================================== */

window.TENORIO = {
  evento: {
    nombre: "Tenorio en el Coso",
    fecha: "Sábado 30 de octubre de 2027",
    fechaCorta: "30.10.2027",
    lugar: "Plaza de Toros de Valladolid",
    direccion: "Paseo de Zorrilla, Valladolid",
    accesoPrincipal: "Acceso principal por la calle Coso",
    apertura: "17:30",
    cierre: "01:00",
    aniversario: "210.º aniversario de José Zorrilla"
  },

  /* Entradas. «precio» en euros, con IVA incluido. «cuota» es el reparto del aforo
     (Excel, hoja «Ingresos y resultado») y sirve para dibujar el plano. */
  entradas: [
    { id: "sol",        nombre: "Sol",          precio: 13.20, cuota: 0.40, color: "#e0a94f" },
    { id: "solsombra",  nombre: "Sol y sombra", precio: 19.80, cuota: 0.35, color: "#b8653a" },
    { id: "sombra",     nombre: "Sombra",       precio: 26.40, cuota: 0.25, color: "#7d90b4" }
  ],
  ivaIncluido: true,
  ventaDesde: "6 de septiembre de 2027",
  maxEntradasPorCompra: 8,
  abonados: "Los abonados de la Feria de San Lorenzo tienen una entrada gratis, que se canjea en taquilla hasta el 24 de octubre.",

  programa: [
    { hora: "10:00", fin: "16:30", titulo: "Ruta de las Ánimas", texto: "Visita guiada teatralizada de media hora por corrales, chiqueros y callejón. Grupos de hasta 25 personas. Gratis." },
    { hora: "17:30", fin: "",      titulo: "Apertura de puertas", texto: "Control de entradas en el acceso principal." },
    { hora: "18:30", fin: "21:00", titulo: "Don Juan Tenorio", texto: "De José Zorrilla, por los Amigos del Teatro de Valladolid. Escenario en el centro del ruedo y descanso de 20 minutos." },
    { hora: "21:15", fin: "01:00", titulo: "Gastronomía y música", texto: "Diez food trucks de la provincia, dos barras en el ruedo y música en directo con DJ sobre el mismo escenario." }
  ],

  /* Los 10 food trucks del modelo 3D (Modelo 3D/scripts/evento_tenorio.py).
     «carta» es orientativa: se puede cambiar libremente. */
  puestos: [
    { nombre: "Lechazo asado",              sub: "de Castilla y León",    color: "#a8262d", carta: ["Bocadillo de lechazo", "Chuletillas al sarmiento"] },
    { nombre: "Quesos de Villalón",         sub: "tablas y bocadillos",   color: "#e07a2e", carta: ["Tabla de quesos", "Bocadillo de queso y membrillo"] },
    { nombre: "Pinchos de Valladolid",      sub: "Tierra de Sabor",       color: "#7d8b4a", carta: ["Pinchos de la provincia", "Morcilla y pimientos"] },
    { nombre: "Vinos D.O. Cigales",         sub: "por copas",             color: "#7b1e2b", carta: ["Rosado y tinto de Cigales", "Copa de verdejo"] },
    { nombre: "Empanadas y hornazo",        sub: "recién hechas",         color: "#2f5d6e", carta: ["Empanada de bonito", "Hornazo"] },
    { nombre: "Cerveza artesana",           sub: "de Valladolid",         color: "#1f3a5f", carta: ["Rubia, tostada y negra", "Sin alcohol"] },
    { nombre: "Buñuelos y huesos de santo", sub: "dulces de Difuntos",    color: "#d9a52b", carta: ["Buñuelos de viento", "Huesos de santo"] },
    { nombre: "Burger de ternera",          sub: "Ternera de Castilla",   color: "#f2c230", carta: ["Burger de ternera", "Patatas"] },
    { nombre: "Café y chocolate",           sub: "con churros",           color: "#8fc1a9", carta: ["Chocolate con churros", "Café"] },
    { nombre: "Setas y castañas",           sub: "asadas al momento",     color: "#b9bcbd", carta: ["Castañas asadas", "Setas a la plancha"] }
  ],

  /* Barras: una en el pasillo interior y dos enfrentadas en el ruedo.
     Fuera de la plaza no hay barra. Precios ORIENTATIVOS (Álvaro: caña a unos 5 €). */
  barras: {
    texto: "Dos barras enfrentadas en el ruedo y una en el pasillo interior. Fuera de la plaza no hay barra.",
    carta: [
      { nombre: "Agua",            precio: 2.00 },
      { nombre: "Refresco",        precio: 3.00 },
      { nombre: "Cerveza",         precio: 5.00 },
      { nombre: "Copa de vino",    precio: 5.00 },
      { nombre: "Combinado",       precio: 8.00 }
    ],
    vaso: "Vasos reutilizables con depósito en barras y puestos: el depósito se devuelve al entregar el vaso."
  },

  /* Hora del programa al empezar cada tramo del recorrido (reloj de la web).
     Si falta un tramo, se usa la «hora» del manifiesto de las imágenes. */
  horasTramos: {
    t1: "09:45",
    t2: "09:55",
    t3: "10:00",
    t4: "17:30",
    t5: "18:30",
    t6: "21:00",
    t7: "21:15",
    t8: "01:00"
  },

  /* Nombre de cada tramo en la banda horaria de abajo (igual que los títulos). */
  nombresTramos: {
    t1: "Llegada",
    t2: "Acceso",
    t3: "Ruta de las Ánimas",
    t4: "Se abren las puertas",
    t5: "Don Juan Tenorio",
    t6: "Cae el telón",
    t7: "Gastronomía y música",
    t8: "Hasta la una"
  },

  /* Sobretítulos: la frase que aparece arriba mientras avanza la imagen de cada tramo.
     Si se borra una, se usa la «frase» del manifiesto de las imágenes. */
  sobretitulos: {
    t1: "La Plaza de Toros de Valladolid se convierte en teatro",
    t2: "Del acceso principal a los tendidos",
    t3: "Los faroles de la Ruta salen por la puerta de toriles",
    t4: "Cae la tarde sobre el escenario del ruedo",
    t5: "Segunda parte: el panteón de Don Juan bajo los focos",
    t6: "El escenario se prepara para la música",
    t7: "Food trucks, barras y guirnaldas sobre el ruedo",
    t8: "Un día entero de teatro, gastronomía y música"
  },

  lluvia: {
    fecha: "domingo 31 de octubre",
    aviso: "viernes 29 a las 19:00",
    texto: "Si llueve, la función pasa al domingo 31. Se avisa el viernes 29 a las 19:00, y la entrada vale para el domingo o se puede devolver hasta las 14:00 del sábado."
  },

  accesibilidad: [
    { titulo: "Lengua de signos", texto: "La función cuenta con intérpretes de lengua de signos." },
    { titulo: "Rampa", texto: "Acceso con rampa hasta la zona reservada." },
    { titulo: "Zona reservada", texto: "Espacio reservado para personas con movilidad reducida y sus acompañantes." }
  ],

  proyecto: {
    asignatura: "Gestión II",
    titulacion: "Máster en Ingeniería Industrial",
    universidad: "Universidad de Valladolid",
    curso: "curso 2026-2027",
    equipo: [
      { nombre: "Julia Vaquero Hernando",     papel: "Dirección del proyecto" },
      { nombre: "José Luis Rojo Sánchez",     papel: "Área económica y legal" },
      { nombre: "Sergio Peña Iglesias",       papel: "Área comercial y marketing" },
      { nombre: "Álvaro Villagrá de la Fuente", papel: "Producción y logística" }
    ],
    aviso: "El evento y la venta de entradas no son reales. Es un trabajo académico."
  }
};
