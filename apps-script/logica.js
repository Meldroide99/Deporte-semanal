/* ARCHIVO GENERADO por herramientas/generar-gs.mjs. No editar a mano. Lo carga apps-script/Cargador.gs. */

/* Datos y reglas del deporte semanal. Fuente única para la web y las pruebas.
   La copia en apps-script/Codigo.gs debe coincidir (lo comprueba tests/pruebas.mjs). */
(function (raiz) {
  const DIAS = ["L", "M", "X", "J", "V", "S"];
  const DIAS_LARGO = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado" };
  const INST = ["G", "C", "N"];
  const INST_LARGO = { G: "Gimnasio", C: "Carpa", N: "Granero" };
  const VENTANAS = [
    { id: "MAN", nombre: "Mañana", horas: "07:30–09:30" },
    { id: "FIN", nombre: "Final de mañana", horas: "10:30–12:00" },
    { id: "TAR", nombre: "Tarde", horas: "15:30–17:00" },
  ];
  // Casillas fijas: nunca cambian.
  const FIJAS = {
    "L-FIN": { G: "CAB" }, "J-FIN": { G: "CAB" }, "M-FIN": { C: "CAB" },
    "V-FIN": { C: "CAB" }, "X-FIN": { N: "CAB" }, "S-FIN": { N: "CAB" },
    "L-TAR": { G: "ART" }, "J-TAR": { G: "ART" }, "M-TAR": { C: "ART" },
    "V-TAR": { C: "ART" }, "X-TAR": { N: "ART" },
  };
  const CIAS_GT = ["A", "B", "C", "D", "E", "CSS"];
  const CICLOS = ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"];
  const CICLOS_LARGO = { TRAINING: "Training", FTX: "FTX", MOUT: "MOUT", LFX: "LFX", SUPPORT: "Support" };

  /** Describe una casilla día-ventana. tipo: MAN (mañana de GT), LOTE o LIBRE. */
  function casilla(dia, ventana) {
    const id = dia + "-" + ventana;
    if (dia === "S" && ventana === "TAR") return { id, dia, ventana, tipo: "LIBRE", inst: INST.slice(), fijas: {} };
    if (ventana === "MAN") return { id, dia, ventana, tipo: "MAN", inst: INST.slice(), fijas: {} };
    const fijas = FIJAS[id] || {};
    const inst = INST.filter((i) => !fijas[i]);
    return { id, dia, ventana, tipo: "LOTE", inst, fijas };
  }

  /** Todas las casillas de la semana, por ventana y día. */
  function semana() {
    const filas = [];
    for (const v of VENTANAS) for (const d of DIAS) filas.push(casilla(d, v.id));
    return filas;
  }

  /** Clave única de quien pide: GT-A … GT-CSS, CAB, ART. */
  function clave(unidad, cia) {
    return unidad === "GT" ? "GT-" + cia : unidad;
  }

  /** ¿Puede esta unidad pedir esta casilla? Las mañanas son solo de GT. */
  function pedible(unidad, c) {
    if (c.tipo === "LIBRE") return false;
    if (c.tipo === "MAN") return unidad === "GT";
    return c.inst.length > 0;
  }

  /** Comprueba una petición. Devuelve lista de errores (vacía si es válida). */
  function validar(p) {
    const err = [];
    if (!p || typeof p !== "object") return ["Petición vacía"];
    if (!["GT", "CAB", "ART"].includes(p.unidad)) err.push("Unidad no válida");
    if (p.unidad === "GT") {
      if (!CIAS_GT.includes(p.cia)) err.push("Compañía no válida");
      if (!CICLOS.includes(p.ciclo)) err.push("Ciclo no válido");
    }
    if (!Array.isArray(p.ventanas)) err.push("Ventanas no válidas");
    else {
      const vistas = new Set();
      for (const id of p.ventanas) {
        const [d, v] = String(id).split("-");
        if (!DIAS.includes(d) || !VENTANAS.some((x) => x.id === v)) { err.push("Casilla no válida: " + id); continue; }
        if (vistas.has(id)) err.push("Casilla repetida: " + id);
        vistas.add(id);
        if (!pedible(p.unidad, casilla(d, v))) err.push("Casilla no pedible: " + id);
      }
    }
    return err;
  }

  /** Orden de cada casilla dentro de su día: 1 = primera ventana, 2 = segunda… */
  function ordenDelDia(ventanas) {
    const cuenta = {};
    const res = {};
    for (const id of ventanas) {
      const d = id.split("-")[0];
      cuenta[d] = (cuenta[d] || 0) + 1;
      res[id] = cuenta[d];
    }
    return res;
  }

  /* ---------- Asignación (v2) ---------- */
  // Orden de ciclos de GT en cada ventana. Final de mañana: Support primero; el resto, iguales.
  const PRIORIDAD_CICLO = {
    MAN: ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"],
    FIN: ["SUPPORT"],
    TAR: ["LFX", "MOUT", "FTX", "TRAINING", "SUPPORT"],
  };
  // Orden (Balú, 17-12-2026): 1.ª GT > 2.ª GT > CAB > ART > 2.ª CAB > 2.ª ART. Dentro de GT, por ciclo.
  const PASOS = { 1: "GT por ciclo", 2: "GT, 2.ª ventana del día", 3: "CAB", 4: "ART", 5: "CAB, 2.ª ventana del día", 6: "ART, 2.ª ventana del día" };

  /** Rango de una petición en una casilla: [paso, subrango]. Menor gana. */
  function rango(p, ventana, ordenDia) {
    const segunda = ordenDia > 1;
    let paso, sub = 0;
    if (p.unidad === "GT") {
      paso = segunda ? 2 : 1;
      const lista = PRIORIDAD_CICLO[ventana];
      const i = lista.indexOf(p.ciclo);
      sub = i >= 0 ? i : lista.length;
    } else if (p.unidad === "CAB") paso = segunda ? 5 : 3;
    else paso = segunda ? 6 : 4;
    return [paso, sub];
  }

  function motivo(paso, p) {
    if (paso <= 2) return PASOS[paso] + ", ciclo " + CICLOS_LARGO[p.ciclo];
    return PASOS[paso];
  }

  /**
   * peticiones: [{clave, unidad, cia, ciclo, ventanas}]
   * Devuelve {casillaId: {estado: "ASIGNADA"|"EMPATE"|"LIBRE", ganador, candidatos, motivo, pedidas}}
   */
  function asignar(peticiones) {
    const res = {};
    const pedidas = {};
    for (const p of peticiones) {
      const orden = ordenDelDia(p.ventanas);
      for (const id of p.ventanas) {
        (pedidas[id] = pedidas[id] || []).push({ p, orden: orden[id] });
      }
    }
    for (const c of semana()) {
      if (c.tipo === "LIBRE") continue;
      const lista = (pedidas[c.id] || []).map((x) => ({ ...x, r: rango(x.p, c.ventana, x.orden) }));
      if (!lista.length) { res[c.id] = { estado: "LIBRE", ganador: "", candidatos: [], motivo: "Nadie lo pide", pedidas: [] }; continue; }
      lista.sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1]);
      const mejor = lista[0].r;
      const top = lista.filter((x) => x.r[0] === mejor[0] && x.r[1] === mejor[1]);
      const pedidasPor = lista.map((x) => x.p.clave);
      if (top.length === 1) {
        res[c.id] = { estado: "ASIGNADA", ganador: top[0].p.clave, candidatos: [], motivo: motivo(mejor[0], top[0].p), pedidas: pedidasPor };
      } else {
        res[c.id] = { estado: "EMPATE", ganador: "", candidatos: top.map((x) => x.p.clave), motivo: "Empate: " + motivo(mejor[0], top[0].p), pedidas: pedidasPor };
      }
    }
    return res;
  }

  /** Conteo semanal por unidad. decisiones: {casillaId: clave} elegidas por Balú en empates. */
  function conteo(peticiones, resultado, decisiones) {
    decisiones = decisiones || {};
    return peticiones.map((p) => {
      const orden = ordenDelDia(p.ventanas);
      const fila = { clave: p.clave, ciclo: p.ciclo || "", pedidas: p.ventanas.length, primeras: 0, segundas: 0, obtenidas: 0, empates: 0, detalle: [] };
      for (const id of p.ventanas) {
        if (orden[id] > 1) fila.segundas++; else fila.primeras++;
        const r = resultado[id];
        const final = decisiones[id] || (r && r.ganador) || "";
        if (final === p.clave) { fila.obtenidas++; fila.detalle.push(id + " ✓"); }
        else if (r && r.estado === "EMPATE" && !decisiones[id] && r.candidatos.includes(p.clave)) { fila.empates++; fila.detalle.push(id + " ?"); }
        else fila.detalle.push(id + " ✗");
      }
      return fila;
    });
  }

  /* ---------- Fechas de la semana ---------- */
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  function lunesISO(anio, semana) {
    const d = new Date(Date.UTC(anio, 0, 4));
    const dia = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - dia + 1 + (semana - 1) * 7);
    return d;
  }

  /** Lunes de la semana escrita por Balú: "52" (semana ISO, la más cercana a hoy) o "21-27 dic". Null si no se entiende. */
  function lunesDeSemana(texto, hoy) {
    hoy = hoy || new Date();
    const t = String(texto || "").trim().toLowerCase();
    let m = t.match(/^(?:s|sem|semana)?\s*(\d{1,2})$/);
    if (m && +m[1] >= 1 && +m[1] <= 53) {
      const n = +m[1], y = hoy.getUTCFullYear();
      let mejor = null;
      for (const a of [y - 1, y, y + 1]) {
        const l = lunesISO(a, n);
        if (!mejor || Math.abs(l - hoy) < Math.abs(mejor - hoy)) mejor = l;
      }
      return mejor;
    }
    const nums = t.match(/\d{1,2}/g);
    const palabra = t.match(/[a-záéíóú]{3,}/);
    if (nums && palabra) {
      let mes = MESES.findIndex((x) => x.startsWith(palabra[0].slice(0, 3)));
      if (mes < 0) return null;
      const d1 = +nums[0];
      // "29-4 ene": el segundo número va antes del mes y es menor → el lunes cae en el mes anterior
      const antes = t.slice(0, palabra.index).match(/\d{1,2}/g) || [];
      if (antes.length > 1 && +antes[1] < d1) mes -= 1;
      const y = hoy.getUTCFullYear();
      let mejor = null;
      for (const a of [y - 1, y, y + 1]) {
        const f = new Date(Date.UTC(a, mes, d1));
        if (!mejor || Math.abs(f - hoy) < Math.abs(mejor - hoy)) mejor = f;
      }
      return mejor;
    }
    return null;
  }

  /** {L: 21, M: 22, ...} y título de mes ("Diciembre 2026" o "Diciembre 2026 – Enero 2027"). */
  function fechasSemana(texto, hoy) {
    const l = lunesDeSemana(texto, hoy);
    if (!l) return null;
    const dias = {};
    let ultimo = null;
    DIAS.concat(["D"]).forEach((d, i) => {
      const f = new Date(l.getTime() + i * 86400000);
      if (d !== "D") dias[d] = f.getUTCDate();
      ultimo = f;
    });
    const nombre = (f) => MESES[f.getUTCMonth()].replace(/^./, (c) => c.toUpperCase()) + " " + f.getUTCFullYear();
    const mes = nombre(l) === nombre(ultimo) ? nombre(l) : nombre(l) + " – " + nombre(ultimo);
    return { dias, mes };
  }

  const API = { DIAS, DIAS_LARGO, INST, INST_LARGO, VENTANAS, FIJAS, CIAS_GT, CICLOS, CICLOS_LARGO,
    PRIORIDAD_CICLO, lunesDeSemana, fechasSemana, casilla, semana, clave, pedible, validar, ordenDelDia, rango, asignar, conteo };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.REGLAS = API;
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Servidor de peticiones de deporte (Google Apps Script, dentro de la Hoja de Balú).
   Pestañas: Control, Peticiones, Historial.
   Usa REGLAS (reglas.js), que va pegado antes de este bloque en Codigo.gs. */

const HOJA_CONTROL = "Control";
const HOJA_PETICIONES = "Peticiones";
const HOJA_HISTORIAL = "Historial";
const CAB_PETICIONES = ["Semana", "Clave", "Unidad", "Compañía", "Ciclo", "Ventanas", "Última modificación"];
const CAB_HISTORIAL = ["Fecha", "Semana", "Clave", "Acción", "Ciclo", "Ventanas"];

/** Ejecutar una vez desde el editor: crea y da formato a las pestañas. */
function preparar() {
  const libro = SpreadsheetApp.getActive();
  let c = libro.getSheetByName(HOJA_CONTROL) || libro.insertSheet(HOJA_CONTROL);
  c.getRange("A1:B2").setValues([["Semana", ""], ["Plazo abierto", false]]);
  c.getRange("A3").setValue("Clave de Balú").setFontWeight("bold");
  c.getRange("B2").insertCheckboxes();
  c.getRange("A1:A2").setFontWeight("bold");
  c.setColumnWidth(1, 140); c.setColumnWidth(2, 220);
  for (const [nombre, cab] of [[HOJA_PETICIONES, CAB_PETICIONES], [HOJA_HISTORIAL, CAB_HISTORIAL]]) {
    const h = libro.getSheetByName(nombre) || libro.insertSheet(nombre);
    h.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
    h.setFrozenRows(1);
  }
}

function leerControl_() {
  const c = SpreadsheetApp.getActive().getSheetByName(HOJA_CONTROL);
  const semana = String(c.getRange("B1").getDisplayValue() || "").trim();
  const abierto = c.getRange("B2").getValue() === true;
  const claveBalu = String(c.getRange("B3").getDisplayValue() || "").trim();
  return { semana, abierto, claveBalu };
}

function respuesta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function buscarFila_(hoja, semana, clave) {
  const n = hoja.getLastRow();
  if (n < 2) return { fila: -1, datos: null };
  const datos = hoja.getRange(2, 1, n - 1, CAB_PETICIONES.length).getValues();
  for (let i = 0; i < datos.length; i++) {
    if (String(datos[i][0]) === semana && String(datos[i][1]) === clave) return { fila: i + 2, datos: datos[i] };
  }
  return { fila: -1, datos: null };
}

function aPeticion_(fila) {
  if (!fila) return null;
  return {
    unidad: String(fila[2]), cia: String(fila[3] || ""), ciclo: String(fila[4] || ""),
    ventanas: String(fila[5] || "").split(",").map((s) => s.trim()).filter(Boolean),
    modificada: fila[6] instanceof Date ? fila[6].toISOString() : String(fila[6] || ""),
  };
}

/** GET ?clave=GT-A → estado del plazo y petición vigente de esa clave. */
function doGet(e) {
  const ctl = leerControl_();
  const clave = (e && e.parameter && e.parameter.clave) || "";
  let peticion = null;
  if (clave && ctl.semana) {
    const hoja = SpreadsheetApp.getActive().getSheetByName(HOJA_PETICIONES);
    peticion = aPeticion_(buscarFila_(hoja, ctl.semana, clave).datos);
  }
  const asignacion = !ctl.abierto && ctl.semana ? leerAsignacion_(ctl.semana) : null;
  const ver = (e && e.parameter && e.parameter.semana) || "";
  const empates = asignacion ? leerEmpates_(ctl.semana) : null;
  const historico = ver ? { semana: ver, asignacion: ver === ctl.semana && asignacion ? asignacion : leerArchivo_(ver) } : null;
  return respuesta_({ ok: true, semana: ctl.semana, abierto: ctl.abierto, peticion, asignacion, semanas: semanasArchivadas_(), historico, empates });
}

/** POST (texto JSON) {accion:"guardar"|"borrar", unidad, cia, ciclo, ventanas}. */
function doPost(e) {
  const cerrojo = LockService.getScriptLock();
  cerrojo.waitLock(20000);
  try {
    let p;
    try { p = JSON.parse(e.postData.contents); } catch (x) { return respuesta_({ ok: false, error: "Datos ilegibles" }); }
    const ctl = leerControl_();
    if (!ctl.semana) return respuesta_({ ok: false, error: "Semana sin fijar" });
    if (p.accion === "decidir") return respuesta_(decidir_(p, ctl));
    if (!ctl.abierto) return respuesta_({ ok: false, error: "Plazo cerrado" });
    if (p.unidad !== "GT") { p.cia = ""; p.ciclo = ""; }
    const errores = REGLAS.validar(p);
    if (errores.length) return respuesta_({ ok: false, error: errores.join("; ") });
    const clave = REGLAS.clave(p.unidad, p.cia);
    const libro = SpreadsheetApp.getActive();
    const hoja = libro.getSheetByName(HOJA_PETICIONES);
    const { fila } = buscarFila_(hoja, ctl.semana, clave);
    const ahora = new Date();
    const borrar = p.accion === "borrar" || p.ventanas.length === 0;
    if (borrar) {
      if (fila > 0) hoja.deleteRow(fila);
    } else {
      const valores = [[ctl.semana, clave, p.unidad, p.cia, p.ciclo, p.ventanas.join(", "), ahora]];
      if (fila > 0) hoja.getRange(fila, 1, 1, valores[0].length).setValues(valores);
      else hoja.appendRow(valores[0]);
    }
    libro.getSheetByName(HOJA_HISTORIAL).appendRow([ahora, ctl.semana, clave, borrar ? "Borrar" : (fila > 0 ? "Modificar" : "Nueva"), p.ciclo, p.ventanas.join(", ")]);
    return respuesta_({ ok: true, semana: ctl.semana, abierto: true, peticion: borrar ? null : { unidad: p.unidad, cia: p.cia, ciclo: p.ciclo, ventanas: p.ventanas, modificada: ahora.toISOString() } });
  } finally {
    cerrojo.releaseLock();
  }
}

/* ---------- v2: asignación al cerrar el plazo ---------- */
const HOJA_ASIGNACION = "Asignación";
const HOJA_CONTEO = "Conteo";
const CAB_ASIGNACION = ["Casilla", "Día", "Ventana", "Instalaciones", "Fija", "Resultado", "Motivo", "Pedida por", "Decisión de Balú"];
const CAB_CONTEO = ["Unidad", "Ciclo", "Pedidas", "1.ª ventana", "2.ª ventana", "Obtenidas", "En empate", "Detalle"];
const COL_DECISION = 9;

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Deporte")
    .addItem("Asignar ahora", "asignarAhora")
    .addSeparator()
    .addItem("Resetear semana actual…", "resetearSemana")
    .addToUi();
}

/** Cerrar el plazo (desmarcar Control!B2) asigna. Elegir en «Decisión de Balú» recalcula el Conteo. */
function onEdit(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet().getName();
  if (hoja === HOJA_CONTROL && e.range.getA1Notation() === "B2" && e.range.getValue() !== true) asignarAhora();
  else if (hoja === HOJA_ASIGNACION && e.range.getColumn() === COL_DECISION) { escribirConteo_(); escribirRejilla_(); archivar_(); }
}

function nombre_(clave) { return String(clave || "").replace(/^GT-/, ""); }

function leerPeticiones_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_PETICIONES);
  const n = h.getLastRow();
  if (n < 2) return [];
  return h.getRange(2, 1, n - 1, CAB_PETICIONES.length).getValues()
    .filter((f) => String(f[0]) === semana)
    .map((f) => ({ clave: String(f[1]), ...aPeticion_(f) }))
    .filter((p) => REGLAS.validar(p).length === 0);
}

function hoja_(nombre) {
  const libro = SpreadsheetApp.getActive();
  return libro.getSheetByName(nombre) || libro.insertSheet(nombre);
}

/** Decisiones de Balú ya escritas para esta semana: {casilla: clave}. */
function leerDecisiones_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  if (!h || String(h.getRange("B1").getValue()) !== semana) return {};
  const n = h.getLastRow();
  if (n < 4) return {};
  const res = {};
  for (const f of h.getRange(4, 1, n - 3, CAB_ASIGNACION.length).getValues()) {
    const d = String(f[COL_DECISION - 1] || "").trim();
    if (d) res[String(f[0])] = d.length <= 3 && d !== "CAB" && d !== "ART" ? "GT-" + d : d;
  }
  return res;
}

function asignarAhora() {
  const ctl = leerControl_();
  if (!ctl.semana) return;
  const peticiones = leerPeticiones_(ctl.semana);
  const decisiones = leerDecisiones_(ctl.semana);
  const res = REGLAS.asignar(peticiones);
  const h = hoja_(HOJA_ASIGNACION);
  h.clear();
  h.getRange("A1:B1").setValues([["Semana", ctl.semana]]);
  h.getRange("A1").setFontWeight("bold");
  h.getRange(3, 1, 1, CAB_ASIGNACION.length).setValues([CAB_ASIGNACION]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
  h.setFrozenRows(3);
  const filas = [], fondos = [];
  for (const c of REGLAS.semana()) {
    if (c.tipo === "LIBRE") continue;
    const r = res[c.id];
    const v = REGLAS.VENTANAS.find((x) => x.id === c.ventana);
    const fija = Object.entries(c.fijas).map(([i, u]) => u + " " + i).join(", ");
    const resultado = r.estado === "ASIGNADA" ? nombre_(r.ganador) : r.estado === "EMPATE" ? "EMPATE: " + r.candidatos.map(nombre_).join(" / ") : "Uso libre";
    const dec = r.estado === "EMPATE" && decisiones[c.id] && r.candidatos.includes(decisiones[c.id]) ? nombre_(decisiones[c.id]) : "";
    filas.push([c.id, REGLAS.DIAS_LARGO[c.dia], v.nombre, c.inst.join(" + "), fija, resultado, r.motivo, r.pedidas.map(nombre_).join(", "), dec]);
    const color = r.estado === "EMPATE" ? (dec ? "#e3f1e6" : "#fff2b3") : r.estado === "LIBRE" ? "#eeeeee" : "#ffffff";
    fondos.push(new Array(CAB_ASIGNACION.length).fill(color));
  }
  const rango = h.getRange(4, 1, filas.length, CAB_ASIGNACION.length);
  rango.setValues(filas).setBackgrounds(fondos);
  filas.forEach((f, i) => {
    const r = res[f[0]];
    if (r.estado === "EMPATE") {
      const regla = SpreadsheetApp.newDataValidation().requireValueInList(r.candidatos.map(nombre_), true).build();
      h.getRange(4 + i, COL_DECISION).setDataValidation(regla);
    }
  });
  escribirConteo_();
  escribirRejilla_();
  archivar_();
}

function escribirConteo_() {
  const ctl = leerControl_();
  if (!ctl.semana) return;
  const peticiones = leerPeticiones_(ctl.semana);
  const decisiones = leerDecisiones_(ctl.semana);
  const filas = REGLAS.conteo(peticiones, REGLAS.asignar(peticiones), decisiones).map((f) => [
    nombre_(f.clave), f.ciclo ? REGLAS.CICLOS_LARGO[f.ciclo] : "", f.pedidas, f.primeras, f.segundas, f.obtenidas, f.empates, f.detalle.join("  "),
  ]);
  const h = hoja_(HOJA_CONTEO);
  h.clear();
  h.getRange("A1:B1").setValues([["Semana", ctl.semana]]);
  h.getRange("A1").setFontWeight("bold");
  h.getRange(3, 1, 1, CAB_CONTEO.length).setValues([CAB_CONTEO]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
  h.setFrozenRows(3);
  if (filas.length) h.getRange(4, 1, filas.length, CAB_CONTEO.length).setValues(filas);
}

/** Resultado final para la web: {casilla: "A" | "CAB" | "EMPATE" | ""}. Solo con plazo cerrado. */
function leerAsignacion_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  if (!h || String(h.getRange("B1").getValue()) !== semana) return null;
  const n = h.getLastRow();
  if (n < 4) return null;
  const res = {};
  for (const f of h.getRange(4, 1, n - 3, CAB_ASIGNACION.length).getValues()) {
    const r = String(f[5]), d = String(f[COL_DECISION - 1] || "").trim();
    res[String(f[0])] = d || (r.indexOf("EMPATE") === 0 ? "EMPATE" : r === "Uso libre" ? "" : r);
  }
  return res;
}

/* ---------- v3: rejilla de la semana con el estilo del modelo base ---------- */
const HOJA_REJILLA = "Rejilla";
const COLOR = { GT: "#2F5D8C", CAB: "#3C8D5A", ART: "#C8702A", LOTE: "#E3EDF7", LIBRE: "#E6E6E6", EMPATE: "#F2C744", OSCURO: "#1F2A36", SUAVE: "#F4F6F8" };

/** Pestaña «Rejilla»: lista para Archivo → Descargar → Excel o PDF. */
function escribirRejilla_() {
  const ctl = leerControl_();
  const a = ctl.semana ? leerAsignacion_(ctl.semana) : null;
  if (!a) return;
  const h = hoja_(HOJA_REJILLA);
  h.clear();
  h.getRange(1, 1, h.getMaxRows ? h.getMaxRows() : 20, 9).breakApart();
  h.setHiddenGridlines && h.setHiddenGridlines(true);
  h.getRange("A1").setValue("DEPORTE SEMANAL · SEMANA " + ctl.semana).setFontSize(18).setFontWeight("bold").setFontColor(COLOR.OSCURO);
  h.getRange("A2").setValue("Asignación de G · C · N   |   Fijas de CAB y ART   |   Lo que no está asignado es de uso libre").setFontSize(10).setFontColor("#666666");
  const dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  h.getRange(4, 1, 1, 9).setValues([["Ventana", "Instalación"].concat(dias)])
    .setFontWeight("bold").setFontColor("#FFFFFF").setBackground(COLOR.OSCURO).setHorizontalAlignment("center");
  const nf = 9, nc = 9;
  const val = [], fon = [], tin = [];
  for (let i = 0; i < nf; i++) { val.push(new Array(nc).fill("")); fon.push(new Array(nc).fill("#FFFFFF")); tin.push(new Array(nc).fill(COLOR.OSCURO)); }
  const fusiones = [];
  REGLAS.VENTANAS.forEach((v, w) => {
    const top = w * 3;
    val[top][0] = v.nombre + "\n" + v.horas;
    fusiones.push([top, 0, 3, 1]);
    REGLAS.INST.forEach((ins, i) => { val[top + i][1] = ins + "  " + REGLAS.INST_LARGO[ins]; fon[top + i][0] = fon[top + i][1] = COLOR.SUAVE; });
    REGLAS.DIAS.forEach((d, k) => {
      const col = 2 + k, c = REGLAS.casilla(d, v.id);
      const pon = (fila, texto, fondo, tinta) => { val[fila][col] = texto; fon[fila][col] = fondo; tin[fila][col] = tinta; };
      if (c.tipo === "LIBRE") { for (let i = 0; i < 3; i++) pon(top + i, i === 0 ? "Uso libre" : "", COLOR.LIBRE, "#888888"); fusiones.push([top, col, 3, 1]); return; }
      for (const [ins, u] of Object.entries(c.fijas)) pon(top + REGLAS.INST.indexOf(ins), u, COLOR[u], "#FFFFFF");
      const r = a[c.id] || "";
      const texto = r === "" ? "" : r === "EMPATE" ? "Empate" : r;
      const fondo = r === "" ? (c.tipo === "MAN" ? COLOR.LIBRE : COLOR.LOTE) : r === "EMPATE" ? COLOR.EMPATE : (r === "CAB" || r === "ART") ? COLOR[r] : COLOR.GT;
      const tinta = r === "" ? "#888888" : r === "EMPATE" ? COLOR.OSCURO : "#FFFFFF";
      if (c.tipo === "MAN") {
        for (let i = 0; i < 3; i++) pon(top + i, i === 0 ? (texto || "Uso libre") : "", fondo, tinta);
        fusiones.push([top, col, 3, 1]);
      } else {
        c.inst.forEach((ins) => pon(top + REGLAS.INST.indexOf(ins), texto, fondo, tinta));
      }
    });
    for (let i = 0; i < 3; i++) { val[top + i][8] = w === 0 && i === 0 ? "Uso libre" : ""; fon[top + i][8] = COLOR.LIBRE; tin[top + i][8] = "#888888"; }
  });
  fusiones.push([0, 8, 9, 1]);
  const cuerpo = h.getRange(5, 1, nf, nc);
  cuerpo.setValues(val).setBackgrounds(fon).setFontColors(tin).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle").setWrap(true)
    .setBorder(true, true, true, true, true, true, "#FFFFFF", SpreadsheetApp.BorderStyle.SOLID);
  h.getRange(5, 2, nf, 1).setHorizontalAlignment("left").setFontWeight("normal");
  for (const [f, c, n, m] of fusiones) h.getRange(5 + f, 1 + c, n, m).merge();
  [3, 6].forEach((f) => h.getRange(4 + f, 1, 1, nc).setBorder(null, null, true, null, null, null, "#FFFFFF", SpreadsheetApp.BorderStyle.SOLID_THICK));
  h.setColumnWidth(1, 130); h.setColumnWidth(2, 180);
  for (let c = 3; c <= 9; c++) h.setColumnWidth(c, 110);
  for (let f = 5; f < 5 + nf; f++) h.setRowHeight(f, 40);
  const ley = 5 + nf + 1;
  h.getRange(ley, 1).setValue("Leyenda").setFontWeight("bold");
  const items = [["GT", "Letra = compañía de GT"], ["CAB", "CAB"], ["ART", "ART"], ["EMPATE", "Empate: decide Balú en «Asignación»"], ["LOTE", "Uso libre, salvo petición"], ["LIBRE", "Uso libre"]];
  items.forEach(([k, t], n) => { h.getRange(ley + 1 + n, 1).setBackground(COLOR[k]); h.getRange(ley + 1 + n, 2).setValue(t).setFontColor("#333333"); });
}

/* ---------- Histórico: pestaña «Archivo» ---------- */
const HOJA_ARCHIVO = "Archivo";
const CAB_ARCHIVO = ["Semana", "Casilla", "Final", "Resultado", "Motivo", "Pedida por", "Decisión de Balú", "Guardado"];

/** Copia la asignación de la semana actual al Archivo (sustituye la copia anterior de esa semana). */
function archivar_() {
  const ctl = leerControl_();
  const libro = SpreadsheetApp.getActive();
  const asig = libro.getSheetByName(HOJA_ASIGNACION);
  if (!ctl.semana || !asig || String(asig.getRange("B1").getValue()) !== ctl.semana) return;
  const final = leerAsignacion_(ctl.semana) || {};
  let h = libro.getSheetByName(HOJA_ARCHIVO);
  if (!h) {
    h = libro.insertSheet(HOJA_ARCHIVO);
    h.getRange(1, 1, 1, CAB_ARCHIVO.length).setValues([CAB_ARCHIVO]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
    h.setFrozenRows(1);
  }
  for (let f = h.getLastRow(); f >= 2; f--) if (String(h.getRange(f, 1).getValue()) === ctl.semana) h.deleteRow(f);
  const n = asig.getLastRow();
  if (n < 4) return;
  const ahora = new Date();
  const filas = asig.getRange(4, 1, n - 3, CAB_ASIGNACION.length).getValues().map((f) =>
    [ctl.semana, String(f[0]), final[String(f[0])] || "", f[5], f[6], f[7], f[COL_DECISION - 1], ahora]);
  h.getRange(h.getLastRow() + 1, 1, filas.length, CAB_ARCHIVO.length).setValues(filas);
}

/** Semanas archivadas, de la más reciente a la más antigua. */
function semanasArchivadas_() {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ARCHIVO);
  if (!h || h.getLastRow() < 2) return [];
  const vistas = [];
  for (const f of h.getRange(2, 1, h.getLastRow() - 1, 1).getValues()) {
    const s = String(f[0]);
    if (s && vistas.indexOf(s) < 0) vistas.push(s);
  }
  return vistas.reverse();
}

function leerArchivo_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ARCHIVO);
  if (!h || h.getLastRow() < 2) return null;
  const res = {};
  let hay = false;
  for (const f of h.getRange(2, 1, h.getLastRow() - 1, 3).getValues()) {
    if (String(f[0]) === semana) { res[String(f[1])] = String(f[2]); hay = true; }
  }
  return hay ? res : null;
}

/* ---------- Empates: Balú decide desde la web ---------- */
/** {casilla: ["A", "D"]} de los empates de la semana (con o sin decisión). */
function leerEmpates_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  if (!h || String(h.getRange("B1").getValue()) !== semana || h.getLastRow() < 4) return {};
  const res = {};
  for (const f of h.getRange(4, 1, h.getLastRow() - 3, CAB_ASIGNACION.length).getValues()) {
    const r = String(f[5]);
    if (r.indexOf("EMPATE: ") === 0) res[String(f[0])] = r.slice(8).split(" / ");
  }
  return res;
}

/** {accion:"decidir", claveBalu, casilla, ganador} → escribe «Decisión de Balú» y actualiza todo. */
function decidir_(p, ctl) {
  if (!ctl.claveBalu || String(p.claveBalu || "") !== ctl.claveBalu) return { ok: false, error: "Clave incorrecta" };
  if (ctl.abierto) return { ok: false, error: "Plazo abierto" };
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  const emp = leerEmpates_(ctl.semana);
  const cand = emp[p.casilla];
  if (!cand) return { ok: false, error: "No hay empate en esa casilla" };
  if (p.ganador !== "" && cand.indexOf(p.ganador) < 0) return { ok: false, error: "Unidad no empatada" };
  const datos = h.getRange(4, 1, h.getLastRow() - 3, 1).getValues();
  const fila = datos.findIndex((f) => String(f[0]) === p.casilla) + 4;
  h.getRange(fila, COL_DECISION).setValue(p.ganador);
  h.getRange(fila, 1, 1, CAB_ASIGNACION.length).setBackground(p.ganador ? "#e3f1e6" : "#fff2b3");
  escribirConteo_(); escribirRejilla_(); archivar_();
  return { ok: true, semana: ctl.semana, abierto: false, asignacion: leerAsignacion_(ctl.semana), empates: emp, semanas: semanasArchivadas_() };
}

/* ---------- Resetear la semana actual ---------- */
/** Menú: pide confirmación y borra la semana actual. */
function resetearSemana() {
  const ctl = leerControl_();
  if (!ctl.semana) return;
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert("Resetear semana " + ctl.semana,
    "Se borran sus peticiones, su asignación y su copia en Archivo. El Historial se conserva. ¿Seguir?", ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  resetear_(ctl.semana);
  ui.alert("Semana " + ctl.semana + " reseteada.");
}

function resetear_(semana) {
  const libro = SpreadsheetApp.getActive();
  const pet = libro.getSheetByName(HOJA_PETICIONES);
  let borradas = 0;
  for (let f = pet.getLastRow(); f >= 2; f--) if (String(pet.getRange(f, 1).getValue()) === semana) { pet.deleteRow(f); borradas++; }
  const arc = libro.getSheetByName(HOJA_ARCHIVO);
  if (arc) for (let f = arc.getLastRow(); f >= 2; f--) if (String(arc.getRange(f, 1).getValue()) === semana) arc.deleteRow(f);
  for (const n of [HOJA_ASIGNACION, HOJA_CONTEO, HOJA_REJILLA]) {
    const h = libro.getSheetByName(n);
    if (h && String(h.getRange("B1").getValue()) === semana) h.clear();
    if (h && n === HOJA_REJILLA) h.clear();
  }
  libro.getSheetByName(HOJA_HISTORIAL).appendRow([new Date(), semana, "Balú", "Resetear semana", "", borradas + " peticiones borradas"]);
  return borradas;
}
