/* Datos del evento «Tenorio en el Coso». Trabajo académico: el evento no es real. */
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

entradas: [
    { id: "grada", nombre: "Grada",        precio: 18, muestra: { fila: 3, asiento: 41 }, personaje: "El Comendador", matriz: "#8a3a17", color: "#b8653a", anillo: [86, 102] },
    { id: "alto",  nombre: "Tendido alto", precio: 22, muestra: { fila: 12, asiento: 27 }, personaje: "Doña Inés", matriz: "#1f3f66", color: "#7d90b4", anillo: [69, 86] },
    { id: "bajo",  nombre: "Tendido bajo", precio: 26, muestra: { fila: 5, asiento: 14 }, personaje: "Don Juan", matriz: "#85590c", color: "#e0a94f", anillo: [57, 69] }
  ],
  ivaIncluido: true,
  ventaDesde: "6 de septiembre de 2027",
  maxEntradasPorCompra: 8,
  abonados: "¿Eres abonado de la Feria de San Lorenzo? Tienes una entrada gratis: canjéala en taquilla hasta el 24 de octubre.",

programa: [
    { hora: "10:00", fin: "16:30", pausa: ["14:00", "15:00"], titulo: "Ruta de las Ánimas", ver: "animas",
      texto: "Media hora de visita teatralizada por corrales, chiqueros y callejón, en grupos de hasta 25 personas. Por la mañana, de 10:00 a 14:00, y por la tarde, de 15:00 a 16:30. No hace falta entrada para la función, solo reservar turno.", dato: "Gratis y para cualquiera" },
    { hora: "17:30", fin: "", titulo: "Se abren las puertas", ver: "puertas",
      texto: "Se entra por la calle Coso. Queda una hora para encontrar tu sitio mientras cae la tarde.", dato: "Con tu entrada" },
    { hora: "18:30", fin: "21:00", titulo: "Don Juan Tenorio", ver: "obra",
      texto: "La obra de José Zorrilla en verso, por los Amigos del Teatro de Valladolid, con el público alrededor del escenario.", dato: "Descanso de 20 minutos" },
    { hora: "21:15", fin: "01:00", titulo: "Cena en el ruedo", ver: "puestos",
      texto: "Bajas a la arena por el túnel de cuadrillas. Te esperan diez food trucks y las barras.", dato: "Diez puestos y tres barras" },
    { hora: "21:15", fin: "01:00", titulo: "Y a bailar", ver: "dj",
      texto: "El panteón se recoge y el mismo escenario se queda para la música en directo y el DJ, hasta la una.", dato: "Mismo escenario" }
  ],

puestos: [
    { nombre: "La Majada de Torozos",    sub: "Lechazo asado",               color: "#a8262d", ang: 106.5, carta: ["Bocadillo de lechazo", "Chuletillas al sarmiento"] },
    { nombre: "La Cincha de Campos",     sub: "Quesos de Villalón",          color: "#e07a2e", ang: 124, carta: ["Tabla de quesos", "Bocadillo de queso y membrillo"] },
    { nombre: "Los Pinchos de Ciutti",   sub: "Pinchos de Valladolid",       color: "#7d8b4a", ang: 142.5, carta: ["Pinchos de la provincia", "Morcilla y pimientos"] },
    { nombre: "Hostería Buttarelli",     sub: "Vinos D.O. Cigales",          color: "#7b1e2b", ang: 160.5, carta: ["Rosado y tinto de Cigales", "Copa de verdejo"] },
    { nombre: "El Horno de la Hornija",  sub: "Empanadas y hornazo",         color: "#2f5d6e", ang: -128.5, carta: ["Empanada de bonito", "Hornazo"] },
    { nombre: "Dos Esguevas",            sub: "Cerveza artesana",            color: "#1f3a5f", ang: -110.5, carta: ["Rubia, tostada y negra", "Sin alcohol"] },
    { nombre: "El Dulce Panteón",        sub: "Buñuelos y huesos de santo",  color: "#d9a52b", ang: -51.5, carta: ["Buñuelos de viento", "Huesos de santo"] },
    { nombre: "Burlador Burger",         sub: "Burger de ternera",           color: "#f2c230", ang: -33, carta: ["Burger de ternera", "Patatas"] },
    { nombre: "Chocolates La Tornera",   sub: "Café y chocolate",            color: "#8fc1a9", ang: -16.5, carta: ["Chocolate con churros", "Café"] },
    { nombre: "La Lumbre de Pinares",    sub: "Setas y castañas",            color: "#b9bcbd", ang: 0, carta: ["Castañas asadas", "Setas a la plancha"] }
  ],

barras: {
    texto: "Hay dos barras en el ruedo, la del Comendador y la de don Luis, y otra en el pasillo interior, la de Brígida.",
    enRuedo: [
      { nombre: "La barra del Comendador", ang: 32.1 },
      { nombre: "La barra de Don Luis",    ang: 212.1 }
    ],
    carta: [
      { nombre: "Agua",            precio: 2.00 },
      { nombre: "Refresco",        precio: 3.00 },
      { nombre: "Cerveza",         precio: 5.00 },
      { nombre: "Calimocho",       precio: 5.00 },
      { nombre: "Combinado",       precio: 8.00 }
    ],
    vaso: "El vaso es reutilizable, cuesta 1 € y te lo llevas de recuerdo."
  },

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

horasParadas: { obra: "20:30", barras: "22:00", dj: "23:30" },

nombresTramos: {
    t1: "Llegada",
    t2: "Acceso",
    t3: "Ruta de las Ánimas",
    t4: "Se abren las puertas",
    t5: "Don Juan Tenorio",
    t6: "Cae el telón",
    t7: "Cena y música",
    t8: "Hasta la una"
  },

frases: {
    inicio:  { texto: "«Aquí está don Juan Tenorio para quien quiera algo de él.»", cita: "Cartel de don Juan en Roma" },
    entradas:{ texto: "«Yo a las cabañas bajé, yo a los palacios subí.»", cita: "Don Juan, presumiendo" },
    acceso:  { texto: "Pasa sin miedo. Los muertos no salen a escena hasta la noche." },
    animas:  { texto: "De las ánimas no te preocupes. El peligroso es el que sale a las seis y media." },
    puertas: { texto: "«¡Cuál gritan esos malditos!»", cita: "Don Juan, nada más empezar la obra" },
    obra:    { texto: "Convidó a cenar a un muerto. Y el muerto se presentó." },
    telon:   { texto: "«Mas sigamos con la cena; vuelva cada uno a su puesto.»", cita: "Don Juan, sin perder el apetito" },
    puestos: { texto: "«Brindemos a su memoria, y más en él no pensemos.»", cita: "El capitán Centellas, copa en mano" },
    barras:  { texto: "En la hostería, don Juan y don Luis se jugaron la vida. Tú juégate la próxima ronda." },
    dj:      { texto: "Doña Inés le salvó el alma. Lo de llegar pronto a casa ya es cosa tuya." }
  },

focoMovil: {
    inicio: 0.34, entradas: 0.18, acceso: 0.79, animas: 0.52, puertas: 0.7, funcion: 0.44, verso: 0.66, obra: 0.66,
    puestos: 0.78, barras: 0.68, dj: 0.23, cierre: 0.5
  },

portada: {
    lado: "der",
    texto: "T2"
  },

documentos: {
    mostrar: true,
    informe: "documentos/Plan_de_Proyecto_Tenorio_Grupo_2L_Equipo_3.pdf",
    presentacion: "documentos/Presentacion_Tenorio_Grupo_2L_Equipo_3.pptx"
  },

  lluvia: {
    fecha: "domingo 31 de octubre",
    aviso: "viernes 29 a las 19:00",
    texto: "Si se espera lluvia, la función pasa al domingo 31. Te avisamos el viernes 29 a las 19:00 y tu entrada vale para el nuevo día. Si prefieres devolverla, tienes hasta las 14:00 del sábado. Si el cambio se decide el mismo sábado, hasta las 14:00 del domingo."
  },

  preguntas: [
    { p: "¿Cuánto dura la función?", r: "De 18:30 a 21:00, con un descanso de 20 minutos." },
    { p: "¿Se ve bien desde cualquier sitio?", r: "Desde casi todos. El escenario está en el centro del ruedo y el decorado se ha adaptado para verse en redondo. Si un food truck tapa algo desde alguna localidad, no se vende a precio completo." },
    { p: "¿Cuándo salen a la venta las entradas?", r: "El 6 de septiembre de 2027. Puedes llevarte hasta 8 por compra." },
    { p: "Soy abonado de la Feria de San Lorenzo", r: "Entonces tienes una entrada gratis. Canjéala en taquilla hasta el 24 de octubre." },
    { p: "¿Hay que pagar la Ruta de las Ánimas?", r: "No, es gratis y puede venir cualquiera, aunque no tenga entrada para la función. Dura media hora y va en grupos de hasta 25 personas. Por la mañana el primero sale a las 10:00 y el último, a las 13:30. Por la tarde, de las 15:00 a las 16:00. Reserva tu turno donde se compran las entradas. Si quedan plazas, se dan en la puerta." },
    { p: "¿Qué hago con el vaso?", r: "Llévatelo a casa de recuerdo. Cuesta 1 €, sin depósito, y es reutilizable." },
    { p: "¿Puedo bajar al ruedo cuando acabe?", r: "Sí, con tu entrada. El paso se controla en la puerta y, si el ruedo está lleno, puedes esperar en el tendido hasta que salga gente." },
    { p: "Si cambia la fecha y no puedo ir, ¿me devolvéis el dinero?", r: "Sí. Si te avisamos el viernes, pídelo antes de las 14:00 del sábado 30. Si el cambio se decide el mismo sábado, tienes hasta las 14:00 del domingo 31." }
  ],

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
