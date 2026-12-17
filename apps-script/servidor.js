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
  const asignacion = !ctl.abierto && ctl.semana ? leerAsignacion_(ctl.semana) : null;
  return respuesta_({ ok: true, semana: ctl.semana, abierto: ctl.abierto, peticion, asignacion });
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

/* ---------- v2: asignación al cerrar el plazo ---------- */
const HOJA_ASIGNACION = "Asignación";
const HOJA_CONTEO = "Conteo";
const CAB_ASIGNACION = ["Casilla", "Día", "Ventana", "Instalaciones", "Fija", "Resultado", "Motivo", "Pedida por", "Decisión de Balú"];
const CAB_CONTEO = ["Unidad", "Ciclo", "Pedidas", "1.ª ventana", "2.ª ventana", "Obtenidas", "En empate", "Detalle"];
const COL_DECISION = 9;

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Deporte").addItem("Asignar ahora", "asignarAhora").addToUi();
}

/** Cerrar el plazo (desmarcar Control!B2) asigna. Elegir en «Decisión de Balú» recalcula el Conteo. */
function onEdit(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet().getName();
  if (hoja === HOJA_CONTROL && e.range.getA1Notation() === "B2" && e.range.getValue() !== true) asignarAhora();
  else if (hoja === HOJA_ASIGNACION && e.range.getColumn() === COL_DECISION) escribirConteo_();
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
