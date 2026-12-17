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
