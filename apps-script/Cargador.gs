/* CARGADOR · Deporte semanal
   Se pega UNA sola vez en Apps Script. Lee la lógica de GitHub (apps-script/logica.js)
   y la guarda. Cada cambio en GitHub llega solo, en 5 minutos como máximo.
   Primera vez: ejecutar «instalar» desde el editor y aceptar los permisos. */

const ORIGEN = "https://raw.githubusercontent.com/Meldroide99/Deporte-semanal/claude/project-thread-zhdj5n/apps-script/logica.js";
const CADUCA_SEG = 300;
const TROZO = 8000;
let LOGICA_ = null;

function guardarCopia_(codigo) {
  const p = PropertiesService.getScriptProperties();
  const n = Math.ceil(codigo.length / TROZO);
  const datos = { copia_n: String(n) };
  for (let i = 0; i < n; i++) datos["copia_" + i] = codigo.slice(i * TROZO, (i + 1) * TROZO);
  p.setProperties(datos);
}

function leerCopia_() {
  const p = PropertiesService.getScriptProperties();
  const n = Number(p.getProperty("copia_n") || 0);
  let c = "";
  for (let i = 0; i < n; i++) c += p.getProperty("copia_" + i) || "";
  return c;
}

function codigo_() {
  const cache = CacheService.getScriptCache();
  const enCache = cache.get("logica");
  if (enCache) return enCache;
  try {
    const r = UrlFetchApp.fetch(ORIGEN + "?t=" + Date.now(), { muteHttpExceptions: true });
    const txt = r.getResponseCode() === 200 ? r.getContentText() : "";
    if (txt.indexOf("function doGet") >= 0) {
      guardarCopia_(txt);
      if (txt.length < 95000) cache.put("logica", txt, CADUCA_SEG);
      return txt;
    }
  } catch (e) { /* sin GitHub: se usa la copia guardada */ }
  return leerCopia_();
}

function logica_() {
  if (LOGICA_) return LOGICA_;
  const codigo = codigo_();
  if (!codigo) throw new Error("Sin lógica: ejecuta «instalar» desde el editor.");
  LOGICA_ = new Function(codigo + "\nreturn { doGet, doPost, onEdit, onOpen, preparar, asignarAhora, resetearSemana };")();
  return LOGICA_;
}

/* Puntos de entrada: la web, los menús y los activadores llaman aquí. */
function doGet(e) { return logica_().doGet(e); }
function doPost(e) { return logica_().doPost(e); }
function alEditar(e) { return logica_().onEdit(e); }
function alAbrir(e) { return logica_().onOpen(e); }
function preparar() { return logica_().preparar(); }
function asignarAhora() { return logica_().asignarAhora(); }
function resetearSemana() { return logica_().resetearSemana(); }

/** Ejecutar una vez: descarga la lógica y crea los activadores de abrir y editar. */
function instalar() {
  CacheService.getScriptCache().remove("logica");
  logica_();
  const libro = SpreadsheetApp.getActive();
  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger("alAbrir").forSpreadsheet(libro).onOpen().create();
  ScriptApp.newTrigger("alEditar").forSpreadsheet(libro).onEdit().create();
  logica_().onOpen();
}

/** Forzar la descarga ahora (sin esperar 5 minutos). */
function actualizarYa() {
  CacheService.getScriptCache().remove("logica");
  LOGICA_ = null;
  logica_();
}
