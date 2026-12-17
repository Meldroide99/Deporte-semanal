/* ARCHIVO GENERADO por herramientas/generar-gs.mjs. No editar a mano: copiar entero en Apps Script. */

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

  const API = { DIAS, DIAS_LARGO, INST, INST_LARGO, VENTANAS, FIJAS, CIAS_GT, CICLOS, CICLOS_LARGO,
    casilla, semana, clave, pedible, validar, ordenDelDia };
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
  return { semana, abierto };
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
  return respuesta_({ ok: true, semana: ctl.semana, abierto: ctl.abierto, peticion });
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
