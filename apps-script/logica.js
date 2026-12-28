/* ARCHIVO GENERADO por herramientas/generar-gs.mjs. No editar a mano. Lo carga apps-script/Cargador.gs. */

/* Datos y reglas del deporte semanal. Fuente única para la web, la Hoja y las pruebas.
   Rediseño (Balú, 18-12-2026): instalaciones independientes, sin prioridades, Balú desconflicta. */
(function (raiz) {
  const DIAS = ["L", "M", "X", "J", "V", "S"];
  const DIAS_LARGO = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado" };
  const INST = ["G", "C", "N"];
  const INST_LARGO = { G: "Gym", C: "Cardio", N: "Granero" };
  // Horario de apertura de cada instalación (Balú, 18-12-2026).
  const HORARIO = { G: ["05:00", "23:00"], C: ["05:10", "23:00"], N: ["05:30", "20:00"] };
  const DIA_INI = "05:00", DIA_FIN = "23:00";
  const VENTANAS = [
    { id: "MAN", nombre: "Mañana", ini: "07:30", fin: "09:30", horas: "07:30–09:30" },
    { id: "FIN", nombre: "Final de mañana", ini: "10:30", fin: "12:00", horas: "10:30–12:00" },
    { id: "TAR", nombre: "Tarde", ini: "15:30", fin: "17:00", horas: "15:30–17:00" },
  ];
  // Casillas fijas: nunca cambian.
  const FIJAS = {
    "L-FIN": { G: "CAB" }, "J-FIN": { G: "CAB" }, "M-FIN": { C: "CAB" },
    "V-FIN": { C: "CAB" }, "X-FIN": { N: "CAB" }, "S-FIN": { N: "CAB" },
    "L-TAR": { G: "ART" }, "J-TAR": { G: "ART" }, "M-TAR": { C: "ART" },
    "V-TAR": { C: "ART" }, "X-TAR": { N: "ART" },
    "S-TAR": { N: "ART" }, // Balú, 22-12-2026: ART fija en el Granero el sábado por la tarde
  };
  // Solo piden estas compañías de GT. Límite de casillas por día.
  const CIAS_GT = ["B", "C", "E", "CSS"];
  // Balú puede poner cualquiera de estas unidades en cualquier casilla al editar.
  const UNIDADES_EDITAR = ["A", "B", "C", "D", "E", "CSS", "CAB", "ART"];
  const LIMITE = { E: 4 };
  const LIMITE_BASE = 3;
  const CICLOS = ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"];
  const CICLOS_LARGO = { TRAINING: "Training", FTX: "FTX", MOUT: "MOUT", LFX: "LFX", SUPPORT: "Support" };
  // Prioridad por ciclo en cada ventana (SPEC deporte semanal). Ya no decide sola: es la guía de Balú al editar.
  // Final de mañana: Support primero; el resto, igual.
  const PRIORIDAD = { MAN: ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"], FIN: ["SUPPORT"], TAR: ["LFX", "MOUT", "FTX", "TRAINING", "SUPPORT"] };
  /**
   * Desempate entre compañías del mismo ciclo (Balú, 28-12-2026): rotación fija semanal.
   * Orden base B, C, E, CSS; cada semana la primera pasa al final. Ancla: semana del 28-12-2026 = B, C, E, CSS.
   */
  const ROTACION_BASE = ["B", "C", "E", "CSS"];
  const ANCLA_ROTACION = Date.UTC(2026, 11, 28);
  function rotacion(textoSemana, hoy) {
    const l = lunesDeSemana(textoSemana, hoy);
    if (!l) return ROTACION_BASE.slice();
    const n = Math.round((l.getTime() - ANCLA_ROTACION) / (7 * 86400000));
    const k = ((n % 4) + 4) % 4;
    return ROTACION_BASE.slice(k).concat(ROTACION_BASE.slice(0, k));
  }
  /** Rango de un ciclo en una ventana: menor = más prioridad. Los no listados empatan al final. */
  const rango = (ventana, ciclo) => { const l = PRIORIDAD[ventana] || []; const i = l.indexOf(ciclo); return i < 0 ? l.length : i; };

  const minutos = (h) => { const [a, b] = h.split(":"); return +a * 60 + +b; };
  const limite = (cia) => LIMITE[cia] || LIMITE_BASE;

  /** Una casilla = día + ventana + instalación. tipo: PEDIBLE, FIJA (CAB/ART) o LIBRE (sábado tarde). */
  function casilla(dia, ventana, inst) {
    const id = dia + "-" + ventana + "-" + inst;
    const fija = (FIJAS[dia + "-" + ventana] || {})[inst] || "";
    const tipo = fija ? "FIJA" : dia === "S" && ventana === "TAR" ? "LIBRE" : "PEDIBLE";
    return { id, dia, ventana, inst, tipo, fija };
  }

  /** Todas las casillas de la semana. */
  function semana() {
    const res = [];
    for (const d of DIAS) for (const v of VENTANAS) for (const i of INST) res.push(casilla(d, v.id, i));
    return res;
  }

  /** "L-MAN-G" → casilla; "L-SIN" → {sin: true}; si no es válida, null. */
  function leerId(id) {
    const p = String(id).split("-");
    if (p.length === 2 && DIAS.includes(p[0]) && p[1] === "SIN") return { id, dia: p[0], sin: true };
    if (p.length === 3 && DIAS.includes(p[0]) && VENTANAS.some((v) => v.id === p[1]) && INST.includes(p[2])) return casilla(p[0], p[1], p[2]);
    return null;
  }

  /** Clave única de quien pide: GT-B, GT-C, GT-E, GT-CSS. */
  function clave(unidad, cia) {
    return unidad === "GT" ? "GT-" + cia : unidad;
  }

  /** Casillas pedidas por día (sin contar «Sin instalación»). */
  function porDia(ventanas) {
    const n = {};
    for (const id of ventanas) { const c = leerId(id); if (c && !c.sin) n[c.dia] = (n[c.dia] || 0) + 1; }
    return n;
  }

  /** Comprueba una petición. Devuelve lista de errores (vacía si es válida). */
  function validar(p) {
    const err = [];
    if (!p || typeof p !== "object") return ["Petición vacía"];
    if (p.unidad !== "GT" || !CIAS_GT.includes(p.cia)) err.push("Unidad no válida");
    if (!CICLOS.includes(p.ciclo)) err.push("Ciclo no válido");
    if (!Array.isArray(p.ventanas)) return err.concat("Ventanas no válidas");
    const vistas = new Set();
    for (const id of p.ventanas) {
      const c = leerId(id);
      if (!c) { err.push("Casilla no válida: " + id); continue; }
      if (vistas.has(id)) err.push("Casilla repetida: " + id);
      vistas.add(id);
      // Las fijas de CAB y ART también se piden: para compartirlas (Balú, 22-12-2026). El sábado tarde libre, no.
      if (!c.sin && c.tipo === "LIBRE") err.push("Casilla no pedible: " + id);
    }
    const n = porDia(p.ventanas);
    for (const d of Object.keys(n)) if (n[d] > limite(p.cia)) err.push("Más de " + limite(p.cia) + " casillas el " + DIAS_LARGO[d]);
    return err;
  }

  /**
   * peticiones: [{clave, cia, ciclo, ventanas}]
   * Devuelve {casillas: {id: {estado: ASIGNADA|EMPATE|LIBRE, ganador, candidatos, pedidas}}, sin: {L: [claves]}, ciclos: {clave: ciclo}}.
   * Sin prioridades: una sola petición gana; varias = empate que decide Balú. Libre con «Sin instalación» ese día = Balú puede darla.
   */
  function asignar(peticiones) {
    const pedidas = {}, sin = {}, ciclos = {};
    for (const p of peticiones) {
      ciclos[p.clave] = p.ciclo || "";
      for (const id of p.ventanas) {
        const c = leerId(id);
        if (!c) continue;
        if (c.sin) (sin[c.dia] = sin[c.dia] || []).push(p.clave);
        else (pedidas[id] = pedidas[id] || []).push(p.clave);
      }
    }
    const casillas = {};
    for (const c of semana()) {
      if (c.tipo === "LIBRE") continue;
      const lista = pedidas[c.id] || [];
      if (c.tipo === "FIJA") {
        // Quien pide una fija la comparte con CAB o ART: todos juntos; Balú lo ajusta si hace falta
        if (lista.length) casillas[c.id] = { estado: "COMPARTIDA", ganador: [c.fija].concat(lista).join(","), candidatos: [], pedidas: lista };
        continue;
      }
      if (lista.length === 1) casillas[c.id] = { estado: "ASIGNADA", ganador: lista[0], candidatos: [], pedidas: lista };
      else if (lista.length > 1) casillas[c.id] = { estado: "EMPATE", ganador: "", candidatos: lista.slice(), pedidas: lista };
      else casillas[c.id] = { estado: "LIBRE", ganador: "", candidatos: (sin[c.dia] || []).slice(), pedidas: [] };
    }
    return { casillas, sin, ciclos };
  }

  /** Conteo semanal por compañía. decisiones: {casillaId: clave} elegidas por Balú. */
  function conteo(peticiones, resultado, decisiones) {
    decisiones = decisiones || {};
    const final = (id) => decisiones[id] || (resultado.casillas[id] && resultado.casillas[id].ganador) || "";
    const tiene = (v, clave) => String(v || "").split(",").indexOf(clave) >= 0; // Balú puede poner varias unidades
    return peticiones.map((p) => {
      const fila = { clave: p.clave, ciclo: p.ciclo || "", pedidas: 0, obtenidas: 0, empates: 0, sin: [], detalle: [] };
      for (const id of p.ventanas) {
        const c = leerId(id);
        if (!c) continue;
        if (c.sin) { fila.sin.push(c.dia); continue; }
        fila.pedidas++;
        const r = resultado.casillas[id];
        if (tiene(final(id), p.clave)) { fila.obtenidas++; fila.detalle.push(id + " ✓"); }
        else if (r && r.estado === "EMPATE" && !decisiones[id]) { fila.empates++; fila.detalle.push(id + " ?"); }
        else fila.detalle.push(id + " ✗");
      }
      // Casillas que Balú dio a esta compañía sin que las pidiera (libres o movidas).
      for (const [id, g] of Object.entries(decisiones)) {
        if (tiene(g, p.clave) && p.ventanas.indexOf(id) < 0 && !/-SIN$/.test(id)) { fila.obtenidas++; fila.detalle.push(id + " ✓ (Balú)"); }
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

  /** Número de semana ISO de una fecha UTC. */
  function semanaISO(f) {
    const d = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const ini = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - ini) / 86400000 + 1) / 7);
  }

  /** Semana siguiente, con el mismo formato que escribió Balú: "52" → "53" o "1"; "21-27 dic" → "28-3 ene". Null si no se entiende. */
  function semanaSiguiente(texto, hoy) {
    const l = lunesDeSemana(texto, hoy);
    if (!l) return null;
    const n = new Date(l.getTime() + 7 * 86400000), dom = new Date(n.getTime() + 6 * 86400000);
    if (/^\s*(?:s|sem|semana)?\s*\d{1,2}\s*$/i.test(String(texto))) return String(semanaISO(n));
    return n.getUTCDate() + "-" + dom.getUTCDate() + " " + MESES[dom.getUTCMonth()].slice(0, 3);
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

  const API = { DIAS, DIAS_LARGO, INST, INST_LARGO, HORARIO, DIA_INI, DIA_FIN, VENTANAS, FIJAS, CIAS_GT, UNIDADES_EDITAR, LIMITE_BASE, CICLOS, CICLOS_LARGO, PRIORIDAD, rango,
    minutos, limite, rotacion, ROTACION_BASE, lunesDeSemana, fechasSemana, semanaSiguiente, casilla, semana, leerId, clave, porDia, validar, asignar, conteo };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.REGLAS = API;
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Servidor de peticiones de deporte (Google Apps Script, dentro de la Hoja de Balú).
   Pestañas: Control, Peticiones, Historial, Asignación, Conteo, Rejilla, Archivo.
   Usa REGLAS (reglas.js), que va pegado antes de este bloque en logica.js. */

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
  // Una sola lectura de B1:B4 (cada llamada a la Hoja tarda; con mucha gente se notaba)
  const r = c.getRange("B1:B4"), v = r.getValues(), d = r.getDisplayValues();
  const semana = String(d[0][0] || "").trim();
  const abierto = v[1][0] === true;
  const claveBalu = String(d[2][0] || "").trim();
  const claveCruda = String(v[2][0] || "").trim();
  // B4: semana que Balú cerró con «Final». Solo vale si coincide con la semana actual.
  const definitiva = !!semana && String(d[3][0] || "").trim() === semana;
  return { semana, abierto, claveBalu, claveCruda, definitiva };
}

/** Compara la contraseña escrita con Control!B3. Tolera espacios, mayúsculas, puntos de miles y ceros a la izquierda. */
function claveIgual_(dada, ctl) {
  const n = (x) => { const t = String(x || "").trim().toLowerCase().replace(/[\s.,'’]/g, ""); return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, "") : t; };
  const d = n(dada);
  return !!d && [ctl.claveBalu, ctl.claveCruda].some((h) => n(h) && n(h) === d);
}
function comprobarClave_(p, ctl) {
  if (!ctl.claveBalu && !ctl.claveCruda) return { ok: false, error: "Falta la contraseña en Control!B3" };
  return claveIgual_(p.claveBalu, ctl) ? { ok: true } : { ok: false, error: "Clave incorrecta" };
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
  asegurarAsignacion_();
  const clave = (e && e.parameter && e.parameter.clave) || "";
  const ver = (e && e.parameter && e.parameter.semana) || "";
  // Respuesta guardada 60 s: con mucha gente a la vez la Hoja no da abasto. Cualquier cambio la invalida (tocado_).
  const cache = cache_();
  const llave = cache ? "get|" + (cache.get("version") || "0") + "|" + clave + "|" + ver : "";
  const guardada = cache ? cache.get(llave) : null;
  if (guardada) return ContentService.createTextOutput(guardada).setMimeType(ContentService.MimeType.JSON);
  const ctl = leerControl_();
  let peticion = null;
  if (clave && ctl.semana) {
    const hoja = SpreadsheetApp.getActive().getSheetByName(HOJA_PETICIONES);
    peticion = aPeticion_(buscarFila_(hoja, ctl.semana, clave).datos);
  }
  const filas = ctl.semana ? filasAsignacion_(ctl.semana) : null;
  const asignacion = filas ? leerAsignacion_(ctl.semana, filas) : null; // también provisional, con el plazo abierto
  const decidibles = asignacion ? leerDecidibles_(ctl.semana, filas) : null;
  const pedidas = asignacion ? leerPedidas_(ctl.semana, filas) : null;
  // pedidas: quién pidió cada casilla (también en semanas archivadas: los empates muestran siempre sus unidades)
  const historico = ver ? { semana: ver, asignacion: ver === ctl.semana && asignacion ? asignacion : leerArchivo_(ver), registro: leerRegistro_(ver), pedidas: ver === ctl.semana && pedidas ? pedidas : pedidasDePeticiones_(ver) } : null;
  const registro = asignacion ? leerRegistro_(ctl.semana) : [];
  const texto = JSON.stringify({ ok: true, semana: ctl.semana, abierto: ctl.abierto, definitiva: ctl.definitiva, registro, peticion, asignacion, semanas: semanasArchivadas_(ctl), historico, decidibles, pedidas });
  if (cache && texto.length < 90000) { try { cache.put(llave, texto, 60); } catch (x) { /* sin caché */ } }
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.JSON);
}

function cache_() { try { return typeof CacheService !== "undefined" ? CacheService.getScriptCache() : null; } catch (x) { return null; } }
/** Algo cambió en la Hoja: las respuestas guardadas dejan de valer. */
function tocado_() { const c = cache_(); if (c) c.put("version", String(Date.now()), 21600); }

/**
 * Asignación automática (Balú, 20-12-2026): sin «Asignar ahora». Si la pestaña Asignación no es de la semana actual,
 * o una petición cambió desde el último cálculo (D1 = «recalcular»), se recalcula. Las decisiones de Balú se conservan.
 */
function asegurarAsignacion_() {
  const ctl = leerControl_();
  if (!ctl.semana) return;
  if (ctl.definitiva) {
    // Semana definitiva que sigue en B1: el Final no llegó a abrir la siguiente (p. ej. el fallo de filas inmovilizadas). Se termina solo.
    if (!REGLAS.semanaSiguiente(ctl.semana)) return;
    const cerrojo = LockService.getScriptLock();
    cerrojo.waitLock(20000);
    try { const ahora = leerControl_(); if (ahora.definitiva && ahora.semana === ctl.semana) completarFinal_(ahora, "Automático"); } finally { cerrojo.releaseLock(); }
    return;
  }
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  // E1 guarda las fijas con que se calculó: si cambian (p. ej. ART el sábado), se recalcula sola
  const al_dia = h && String(h.getRange("B1").getValue()) === ctl.semana && String(h.getRange("D1").getValue()) !== "recalcular" && String(h.getRange("E1").getValue()) === firmaFijas_();
  if (al_dia) return;
  const cerrojo = LockService.getScriptLock();
  cerrojo.waitLock(20000);
  try { asignarAhora(); } finally { cerrojo.releaseLock(); }
}
function firmaFijas_() { return "fijas " + JSON.stringify(REGLAS.FIJAS); }
function marcarRecalcular_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  if (h && String(h.getRange("B1").getValue()) === semana) h.getRange("D1").setValue("recalcular");
}

/** POST (texto JSON) {accion:"guardar"|"borrar", unidad, cia, ciclo, ventanas}. */
function doPost(e) {
  const cerrojo = LockService.getScriptLock();
  cerrojo.waitLock(20000);
  tocado_();
  try {
    let p;
    try { p = JSON.parse(e.postData.contents); } catch (x) { return respuesta_({ ok: false, error: "Datos ilegibles" }); }
    const ctl = leerControl_();
    if (!ctl.semana) return respuesta_({ ok: false, error: "Semana sin fijar" });
    if (p.accion === "decidir") { try { return respuesta_(decidir_(p, ctl)); } catch (x) { return respuesta_({ ok: false, error: "La Hoja no lo aceptó: " + x.message }); } }
    if (p.accion === "clave") return respuesta_(comprobarClave_(p, ctl));
    if (p.accion === "finalizar") return respuesta_(finalizar_(p, ctl));
    if (!ctl.abierto) return respuesta_({ ok: false, error: "Plazo cerrado" });
    const errores = REGLAS.validar(p);
    if (errores.length) return respuesta_({ ok: false, error: errores.join("; ") });
    const clave = REGLAS.clave(p.unidad, p.cia);
    const libro = SpreadsheetApp.getActive();
    const hoja = libro.getSheetByName(HOJA_PETICIONES);
    const { fila } = buscarFila_(hoja, ctl.semana, clave);
    const ahora = new Date();
    const borrar = p.accion === "borrar" || p.ventanas.length === 0;
    if (borrar) {
      if (fila > 0) quitarFilas_(hoja, (f, i) => i + 2 === fila);
    } else {
      const valores = [[ctl.semana, clave, p.unidad, p.cia, p.ciclo, p.ventanas.join(", "), ahora]];
      if (fila > 0) hoja.getRange(fila, 1, 1, valores[0].length).setValues(valores);
      else hoja.appendRow(valores[0]);
    }
    libro.getSheetByName(HOJA_HISTORIAL).appendRow([ahora, ctl.semana, clave, borrar ? "Borrar" : (fila > 0 ? "Modificar" : "Nueva"), p.ciclo, p.ventanas.join(", ")]);
    marcarRecalcular_(ctl.semana);
    return respuesta_({ ok: true, semana: ctl.semana, abierto: true, peticion: borrar ? null : { unidad: p.unidad, cia: p.cia, ciclo: p.ciclo, ventanas: p.ventanas, modificada: ahora.toISOString() } });
  } finally {
    tocado_();
    cerrojo.releaseLock();
  }
}

/* ---------- Asignación al cerrar el plazo (sin prioridades: Balú desconflicta) ---------- */
const HOJA_ASIGNACION = "Asignación";
const HOJA_CONTEO = "Conteo";
const CAB_ASIGNACION = ["Casilla", "Día", "Ventana", "Instalación", "Resultado", "Pedida por", "Sin instalación ese día", "Decisión de Balú"];
const CAB_CONTEO = ["Compañía", "Ciclo", "Pedidas", "Obtenidas", "En empate", "Sin instalación", "Detalle"];
const COL_DECISION = 8;

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Deporte")
    .addItem("Asignar ahora", "asignarAhora")
    .addSeparator()
    .addItem("Resetear semana actual…", "resetearSemana")
    .addToUi();
}

/** Cerrar el plazo (desmarcar Control!B2) asigna. Elegir en «Decisión de Balú» recalcula todo. */
function onEdit(e) {
  if (!e || !e.range) return;
  tocado_();
  const hoja = e.range.getSheet().getName();
  if (hoja === HOJA_CONTROL && e.range.getA1Notation() === "B2" && e.range.getValue() !== true) asignarAhora();
  else if (hoja === HOJA_ASIGNACION && e.range.getColumn() === COL_DECISION) { escribirConteo_(); escribirRejilla_(); archivar_(); }
}

function nombre_(clave) { return String(clave || "").replace(/^GT-/, ""); }
function deNombre_(n) { n = String(n || "").trim(); return !n || n === LIBRE_ || n === "CAB" || n === "ART" ? n : "GT-" + n; }
const LIBRE_ = "Libre"; // decisión de Balú: dejar la casilla en uso libre
const OPCIONES_ = () => REGLAS.UNIDADES_EDITAR.concat(LIBRE_);
/** Desplegable de «Decisión de Balú». Admite otros valores: varias unidades se guardan como «B,CSS». */
function reglaDecision_() { return SpreadsheetApp.newDataValidation().requireValueInList(OPCIONES_(), true).setAllowInvalid(true).build(); }
/** Decisión de Balú normalizada: "Libre", "B" o varias unidades "B,CSS". Si no vale, "". */
function decValida_(texto) {
  const t = String(texto || "").trim();
  if (!t) return "";
  if (t === LIBRE_) return t;
  const partes = t.split(/\s*,\s*/).filter(Boolean);
  const vistas = [];
  for (const u of partes) { if (REGLAS.UNIDADES_EDITAR.indexOf(u) < 0) return ""; if (vistas.indexOf(u) < 0) vistas.push(u); }
  return vistas.join(",");
}

/** Fila de Asignación de una casilla fija (CAB/ART) o libre (sábado tarde): Balú también puede cambiarla. */
function filaSin_(dia, lista, dec) {
  return [dia + "-SIN", REGLAS.DIAS_LARGO[dia], "Sin instalación", "", lista || "", "", "", dec || ""];
}
function filaFija_(c, dec) {
  const v = REGLAS.VENTANAS.find((x) => x.id === c.ventana);
  return [c.id, REGLAS.DIAS_LARGO[c.dia], v.nombre, REGLAS.INST_LARGO[c.inst], c.tipo === "FIJA" ? c.fija : "Uso libre", "", "", dec || ""];
}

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

/** Filas de Asignación de la semana: [{casilla, resultado, sin, decision}]. */
function filasAsignacion_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  if (!h || String(h.getRange("B1").getValue()) !== semana || h.getLastRow() < 4) return null;
  return h.getRange(4, 1, h.getLastRow() - 3, CAB_ASIGNACION.length).getValues().map((f) => ({
    casilla: String(f[0]), resultado: String(f[4]), pedidas: String(f[5] || ""), sin: String(f[6] || ""), decision: String(f[COL_DECISION - 1] || "").trim(),
  }));
}

/** Decisiones de Balú ya escritas para esta semana: {casilla: clave}. */
function leerDecisiones_(semana) {
  const res = {};
  for (const f of filasAsignacion_(semana) || []) { const d = decValida_(f.decision); if (d) res[f.casilla] = d.split(",").map(deNombre_).join(","); }
  return res;
}

function asignarAhora() {
  tocado_();
  const ctl = leerControl_();
  if (!ctl.semana) return;
  const peticiones = leerPeticiones_(ctl.semana);
  const decisiones = leerDecisiones_(ctl.semana);
  const res = REGLAS.asignar(peticiones);
  const h = hoja_(HOJA_ASIGNACION);
  h.clear();
  h.getRange("A1:B1").setValues([["Semana", ctl.semana]]);
  h.getRange("E1").setValue(firmaFijas_());
  h.getRange("A1").setFontWeight("bold");
  h.getRange(3, 1, 1, CAB_ASIGNACION.length).setValues([CAB_ASIGNACION]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
  h.setFrozenRows(3);
  const filas = [], fondos = [], listas = [];
  for (const c of REGLAS.semana()) {
    if (c.tipo !== "PEDIBLE") {
      const dec = decValida_(String(decisiones[c.id] || "").split(",").map(nombre_).join(","));
      const comp = res.casillas[c.id]; // fija pedida: se comparte con CAB o ART
      const fila = filaFija_(c, dec);
      if (comp) { fila[4] = [c.fija].concat(comp.pedidas.map(nombre_)).join(","); fila[5] = comp.pedidas.map(nombre_).join(", "); }
      filas.push(fila);
      fondos.push(new Array(CAB_ASIGNACION.length).fill(dec ? "#e3f1e6" : "#f4f4f4"));
      listas.push(OPCIONES_());
      continue;
    }
    const r = res.casillas[c.id];
    const v = REGLAS.VENTANAS.find((x) => x.id === c.ventana);
    const resultado = r.estado === "ASIGNADA" ? nombre_(r.ganador) : r.estado === "EMPATE" ? "EMPATE: " + r.candidatos.map(nombre_).join(" / ") : "Uso libre";
    const sin = r.estado === "LIBRE" ? r.candidatos.map(nombre_).join(", ") : "";
    const dec = decValida_(String(decisiones[c.id] || "").split(",").map(nombre_).join(","));
    filas.push([c.id, REGLAS.DIAS_LARGO[c.dia], v.nombre, REGLAS.INST_LARGO[c.inst], resultado, r.pedidas.map(nombre_).join(", "), sin, dec]);
    const color = dec ? "#e3f1e6" : r.estado === "EMPATE" ? "#fff2b3" : r.estado === "LIBRE" ? (sin ? "#fdebd3" : "#eeeeee") : "#ffffff";
    fondos.push(new Array(CAB_ASIGNACION.length).fill(color));
    listas.push(OPCIONES_());
  }
  // Fila «Sin instalación» de cada día: Balú también mete y saca unidades
  for (const d of REGLAS.DIAS) {
    const dec = decValida_(String(decisiones[d + "-SIN"] || "").split(",").map(nombre_).join(","));
    filas.push(filaSin_(d, (res.sin[d] || []).map(nombre_).join(","), dec));
    fondos.push(new Array(CAB_ASIGNACION.length).fill(dec ? "#e3f1e6" : "#f7f3ea"));
    listas.push(OPCIONES_());
  }
  h.getRange(4, 1, filas.length, CAB_ASIGNACION.length).setValues(filas).setBackgrounds(fondos);
  listas.forEach((l, i) => {
    if (l.length) h.getRange(4 + i, COL_DECISION).setDataValidation(reglaDecision_());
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
    nombre_(f.clave), f.ciclo ? REGLAS.CICLOS_LARGO[f.ciclo] : "", f.pedidas, f.obtenidas, f.empates, f.sin.join(", "), f.detalle.join("  "),
  ]);
  const h = hoja_(HOJA_CONTEO);
  h.clear();
  h.getRange("A1:B1").setValues([["Semana", ctl.semana]]);
  h.getRange("A1").setFontWeight("bold");
  h.getRange(3, 1, 1, CAB_CONTEO.length).setValues([CAB_CONTEO]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
  h.setFrozenRows(3);
  if (filas.length) h.getRange(4, 1, filas.length, CAB_CONTEO.length).setValues(filas);
}

/**
 * Resultado final para la web, como mapa plano de textos:
 *   "L-MAN-G": "B" | "EMPATE" | ""   ·   "SIN-L": "B,CSS"   ·   "CICLO-B": "LFX"
 * Solo con plazo cerrado.
 */
function leerAsignacion_(semana, filasYa) {
  const filas = filasYa || filasAsignacion_(semana);
  if (!filas) return null;
  const res = {};
  for (const f of filas) { if (/-SIN$/.test(f.casilla)) continue; const d = decValida_(f.decision); res[f.casilla] = d === LIBRE_ ? "" : d || (f.resultado.indexOf("EMPATE") === 0 ? "EMPATE" : f.resultado === "Uso libre" ? "" : f.resultado); }
  const pet = leerPeticiones_(semana);
  const r = REGLAS.asignar(pet);
  for (const d of Object.keys(r.sin)) res["SIN-" + d] = r.sin[d].map(nombre_).join(",");
  for (const f of filas) {
    if (!/-SIN$/.test(f.casilla)) continue;
    const d = decValida_(f.decision);
    if (d) res["SIN-" + f.casilla.split("-")[0]] = d === LIBRE_ ? "" : d;
  }
  for (const p of pet) res["CICLO-" + nombre_(p.clave)] = p.ciclo;
  return res;
}

/* ---------- Rejilla de la semana (para descargar en Excel o PDF) ---------- */
const HOJA_REJILLA = "Rejilla";
const COLOR = { GT: "#2F5D8C", CAB: "#3C8D5A", ART: "#C8702A", PEDIBLE: "#E3EDF7", LIBRE: "#E6E6E6", EMPATE: "#F2C744", OSCURO: "#1F2A36", SUAVE: "#F4F6F8" };

function escribirRejilla_() {
  const ctl = leerControl_();
  const a = ctl.semana ? leerAsignacion_(ctl.semana) : null;
  if (!a) return;
  const h = hoja_(HOJA_REJILLA);
  h.clear();
  if (h.getMaxRows) h.getRange(1, 1, h.getMaxRows(), h.getMaxColumns()).breakApart();
  h.setHiddenGridlines && h.setHiddenGridlines(true);
  h.getRange("A1").setValue("DEPORTE SEMANAL · SEMANA " + ctl.semana).setFontSize(18).setFontWeight("bold").setFontColor(COLOR.OSCURO);
  h.getRange("A2").setValue("Gym · Cardio · Granero   |   Fijas de CAB y ART   |   Lo que no está asignado es de uso libre").setFontSize(10).setFontColor("#666666");
  const nc = 2 + REGLAS.DIAS.length;
  h.getRange(4, 1, 1, nc).setValues([["Ventana", "Instalación"].concat(REGLAS.DIAS.map((d) => REGLAS.DIAS_LARGO[d]))])
    .setFontWeight("bold").setFontColor("#FFFFFF").setBackground(COLOR.OSCURO).setHorizontalAlignment("center");
  const val = [], fon = [], tin = [];
  const ciclo = (n) => a["CICLO-" + n] ? " (" + REGLAS.CICLOS_LARGO[a["CICLO-" + n]] + ")" : "";
  REGLAS.VENTANAS.forEach((v) => REGLAS.INST.forEach((ins, i) => {
    const fv = [i === 0 ? v.nombre + " " + v.horas : "", REGLAS.INST_LARGO[ins]], ff = [COLOR.SUAVE, COLOR.SUAVE], ft = [COLOR.OSCURO, COLOR.OSCURO];
    for (const d of REGLAS.DIAS) {
      const c = REGLAS.casilla(d, v.id, ins);
      const r = c.id in a ? a[c.id] || "" : c.fija;
      if (r === "" && c.tipo === "LIBRE") { fv.push("Uso libre"); ff.push(COLOR.LIBRE); ft.push("#888888"); }
      else if (r === "CAB" || r === "ART") { fv.push(r); ff.push(COLOR[r]); ft.push("#FFFFFF"); }
      else if (r.indexOf(",") > 0) { fv.push(r.split(",").map((u) => u + (u === "CAB" || u === "ART" ? "" : ciclo(u))).join(" + ")); ff.push(COLOR.GT); ft.push("#FFFFFF"); }
      else if (r === "") { fv.push(""); ff.push(COLOR.PEDIBLE); ft.push("#888888"); }
      else if (r === "EMPATE") { fv.push("Empate"); ff.push(COLOR.EMPATE); ft.push(COLOR.OSCURO); }
      else { fv.push(r + ciclo(r)); ff.push(COLOR.GT); ft.push("#FFFFFF"); }
    }
    val.push(fv); fon.push(ff); tin.push(ft);
  }));
  const sin = ["Sin instalación", ""].concat(REGLAS.DIAS.map((d) => (a["SIN-" + d] || "").split(",").filter(Boolean).join(", ")));
  val.push(sin); fon.push(new Array(nc).fill(COLOR.SUAVE)); tin.push(new Array(nc).fill(COLOR.OSCURO));
  h.getRange(5, 1, val.length, nc).setValues(val).setBackgrounds(fon).setFontColors(tin).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle").setWrap(true)
    .setBorder(true, true, true, true, true, true, "#FFFFFF", SpreadsheetApp.BorderStyle.SOLID);
  h.setColumnWidth(1, 150); h.setColumnWidth(2, 110);
  for (let c = 3; c <= nc; c++) h.setColumnWidth(c, 110);
}

/* ---------- Histórico: pestaña «Archivo» ---------- */
const HOJA_ARCHIVO = "Archivo";
const CAB_ARCHIVO = ["Semana", "Clave", "Valor", "Guardado"];

/** Copia el resultado final de la semana actual al Archivo (sustituye la copia anterior de esa semana). */
function archivar_() {
  const ctl = leerControl_();
  if (!ctl.semana) return;
  const final = leerAsignacion_(ctl.semana);
  if (!final) return;
  const libro = SpreadsheetApp.getActive();
  const h = libro.getSheetByName(HOJA_ARCHIVO) || libro.insertSheet(HOJA_ARCHIVO);
  h.getRange(1, 1, 1, CAB_ARCHIVO.length).setValues([CAB_ARCHIVO]).setFontWeight("bold").setBackground("#1f3a5f").setFontColor("#ffffff");
  h.setFrozenRows(1);
  quitarFilas_(h, (f) => String(f[0]) === ctl.semana);
  const ahora = new Date();
  const filas = Object.keys(final).map((k) => [ctl.semana, k, final[k], ahora]);
  const desde = h.getLastRow() + 1;
  asegurarFilas_(h, desde + filas.length - 1);
  h.getRange(desde, 1, filas.length, CAB_ARCHIVO.length).setValues(filas);
}

/**
 * Quita filas de datos (desde la 2) sin borrar filas de la hoja.
 * deleteRow encoge la hoja; tras muchos recálculos Google se negaba: «no se pueden eliminar todas las filas no inmovilizadas».
 */
function quitarFilas_(h, quitar) {
  const n = h.getLastRow() - 1;
  if (n < 1) return 0;
  const nc = h.getLastColumn();
  const datos = h.getRange(2, 1, n, nc).getValues();
  const quedan = datos.filter((f, i) => !quitar(f, i));
  const quitadas = n - quedan.length;
  if (!quitadas) return 0;
  h.getRange(2, 1, n, nc).clearContent();
  if (quedan.length) h.getRange(2, 1, quedan.length, nc).setValues(quedan);
  return quitadas;
}
/** Añade filas al final si la hoja no llega hasta «hasta» (hojas ya encogidas por la versión anterior). */
function asegurarFilas_(h, hasta) {
  const m = h.getMaxRows();
  if (hasta > m) h.insertRowsAfter(m, hasta - m + 50);
}

/** Semanas archivadas, de la más reciente a la más antigua. La semana en curso con el plazo abierto no sale. */
function semanasArchivadas_(ctlYa) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ARCHIVO);
  if (!h || h.getLastRow() < 2) return [];
  const ctl = ctlYa || leerControl_();
  const enCurso = ctl.abierto && !ctl.definitiva ? ctl.semana : "";
  const vistas = [];
  for (const f of h.getRange(2, 1, h.getLastRow() - 1, 1).getValues()) {
    const s = String(f[0]);
    if (s && s !== enCurso && vistas.indexOf(s) < 0) vistas.push(s);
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

/* ---------- Balú decide desde la web ---------- */
/** {casilla: ["B", "E"]}: empates y casillas libres que puede dar a una compañía «Sin instalación». */
function leerDecidibles_(semana, filasYa) {
  const res = {};
  for (const f of filasYa || filasAsignacion_(semana) || []) {
    if (f.resultado.indexOf("EMPATE: ") === 0) res[f.casilla] = f.resultado.slice(8).split(" / ");
    else if (f.resultado === "Uso libre" && f.sin) res[f.casilla] = f.sin.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return res;
}

/** {casilla: "B, C"} calculado de las peticiones guardadas de una semana (sirve también para semanas archivadas). */
function pedidasDePeticiones_(semana) {
  const res = {}, r = REGLAS.asignar(leerPeticiones_(semana));
  for (const id of Object.keys(r.casillas)) if (r.casillas[id].pedidas.length) res[id] = r.casillas[id].pedidas.map(nombre_).join(", ");
  return res;
}

/** {casilla: "B, C"}: quién pidió cada casilla (para el bocadillo de Balú). */
function leerPedidas_(semana, filasYa) {
  const res = {};
  for (const f of filasYa || filasAsignacion_(semana) || []) if (f.pedidas) res[f.casilla] = f.pedidas;
  return res;
}

/**
 * {accion:"decidir", claveBalu, cambios:[{casilla, ganador}]} (o casilla y ganador sueltos).
 * ganador: A, B, C, D, E, CSS, CAB, ART, o varias "B,CSS" | "Libre" (forzar uso libre) | "" (volver a lo automático).
 * Balú puede cambiar cualquier casilla, también las fijas: dar, quitar o mover una ficha (dos cambios).
 */
function decidir_(p, ctl) {
  // Editar está abierto a todos (Balú, 19-12-2026). Solo «Final» pide la contraseña.
  // Las semanas del histórico también se editan (Balú, 21-12-2026): el cambio va al Archivo.
  if (p.semana && (String(p.semana) !== ctl.semana || ctl.definitiva)) return editarArchivo_(p, String(p.semana));
  if (ctl.definitiva) return { ok: false, error: "Semana cerrada" };
  const cambios = Array.isArray(p.cambios) ? p.cambios : [{ casilla: p.casilla, ganador: p.ganador }];
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ASIGNACION);
  const filas = filasAsignacion_(ctl.semana);
  if (!filas || !cambios.length) return { ok: false, error: "Sin asignación" };
  const pos = {};
  filas.forEach((f, i) => { pos[f.casilla] = i + 4; });
  for (const c of cambios) {
    const k = REGLAS.leerId(c.casilla);
    if (!k) return { ok: false, error: "Casilla no válida" };
    if (!pos[c.casilla]) { // asignación hecha antes de poder editar fijas o «Sin instalación»: añade la fila
      h.appendRow(k.sin ? filaSin_(k.dia, "", "") : filaFija_(k, ""));
      pos[c.casilla] = h.getLastRow();
    }
    if (c.ganador !== "" && !decValida_(c.ganador)) return { ok: false, error: "Compañía no válida" };
    c.ganador = decValida_(c.ganador);
  }
  const autor = String(p.autor || "").trim().slice(0, 40) || "Sin nombre";
  SpreadsheetApp.getActive().getSheetByName(HOJA_HISTORIAL).appendRow([new Date(), ctl.semana, autor, "Editar", notaDesempate_(ctl.semana, filas, cambios), cambios.map((c) => c.casilla + " → " + (c.ganador || "automático")).join("; ")]);
  for (const c of cambios) {
    // Hojas creadas antes tienen un desplegable que rechaza «B,CSS»: se cambia por uno que lo admite
    h.getRange(pos[c.casilla], COL_DECISION).setDataValidation(reglaDecision_());
    h.getRange(pos[c.casilla], COL_DECISION).setValue(c.ganador);
    h.getRange(pos[c.casilla], 1, 1, CAB_ASIGNACION.length).setBackground(c.ganador ? "#e3f1e6" : "#ffffff");
  }
  escribirConteo_(); escribirRejilla_(); archivar_();
  return { ok: true, semana: ctl.semana, abierto: ctl.abierto, asignacion: leerAsignacion_(ctl.semana), decidibles: leerDecidibles_(ctl.semana), pedidas: leerPedidas_(ctl.semana), semanas: semanasArchivadas_(), registro: leerRegistro_(ctl.semana) };
}

/** Cambios en una semana ya archivada (histórico). «Libre» vacía la casilla; "" no cambia nada. */
function editarArchivo_(p, semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_ARCHIVO);
  if (!h || !leerArchivo_(semana)) return { ok: false, error: "Semana no archivada" };
  const cambios = (Array.isArray(p.cambios) ? p.cambios : [{ casilla: p.casilla, ganador: p.ganador }]).filter((c) => c.ganador !== "");
  if (!cambios.length) return { ok: false, error: "Sin cambios" };
  const valores = {};
  for (const c of cambios) {
    const k = REGLAS.leerId(c.casilla);
    if (!k) return { ok: false, error: "Casilla no válida" };
    if (c.ganador !== "Libre" && !decValida_(c.ganador)) return { ok: false, error: "Compañía no válida" };
    valores[k.sin ? "SIN-" + k.dia : c.casilla] = c.ganador === "Libre" ? "" : decValida_(c.ganador);
  }
  const fila = {};
  if (h.getLastRow() >= 2) h.getRange(2, 1, h.getLastRow() - 1, 2).getValues().forEach((f, i) => { if (String(f[0]) === semana) fila[String(f[1])] = i + 2; });
  const ahora = new Date();
  for (const clave of Object.keys(valores)) {
    if (fila[clave]) h.getRange(fila[clave], 3, 1, 2).setValues([[valores[clave], ahora]]);
    else h.appendRow([semana, clave, valores[clave], ahora]);
  }
  const autor = String(p.autor || "").trim().slice(0, 40) || "Sin nombre";
  SpreadsheetApp.getActive().getSheetByName(HOJA_HISTORIAL).appendRow([ahora, semana, autor, "Editar", "", cambios.map((c) => c.casilla + " → " + c.ganador).join("; ")]);
  return { ok: true, historico: { semana, asignacion: leerArchivo_(semana), registro: leerRegistro_(semana) }, registro: leerRegistro_(semana), semanas: semanasArchivadas_() };
}

/**
 * Registro de desempates (Balú, 28-12-2026): queda en la web, en «Cambios». Para cada casilla en empate que se decide:
 * compañías empatadas, regla (ciclo y, con el mismo ciclo, rotación semanal), resultado y si coincide con la regla.
 */
function notaDesempate_(semana, filas, cambios) {
  const ciclos = {};
  for (const p of leerPeticiones_(semana)) ciclos[nombre_(p.clave)] = p.ciclo;
  const rot = REGLAS.rotacion(semana);
  const notas = [];
  for (const c of cambios) {
    const f = filas.find((x) => x.casilla === c.casilla);
    if (!f || f.resultado.indexOf("EMPATE: ") !== 0 || !c.ganador) continue;
    const empatadas = f.resultado.slice(8).split(" / ");
    const v = c.casilla.split("-")[1];
    const orden = empatadas.slice().sort((a, b) => (REGLAS.rango(v, ciclos[a]) - REGLAS.rango(v, ciclos[b])) || (rot.indexOf(a) - rot.indexOf(b)));
    const tocaba = orden[0];
    const mismoCiclo = empatadas.filter((x) => ciclos[x] === ciclos[tocaba]).length > 1;
    const regla = mismoCiclo ? "rotación " + rot.join(" › ") : "ciclo";
    const dado = String(c.ganador).split(",");
    const inc = dado.length === 1 && dado[0] === tocaba ? "según la regla" : "distinto de la regla (tocaba " + tocaba + ")";
    notas.push("Desempate " + c.casilla + ": " + empatadas.join(" / ") + " · " + regla + " → " + dado.join(", ") + " · " + inc);
  }
  return notas.join("; ");
}

/** Últimos cambios de la semana hechos desde la web (Editar y Final), del más reciente al más antiguo. */
function leerRegistro_(semana) {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA_HISTORIAL);
  if (!h || h.getLastRow() < 2) return [];
  const res = [];
  for (const f of h.getRange(2, 1, h.getLastRow() - 1, CAB_HISTORIAL.length).getValues()) {
    if (String(f[1]) !== semana || (f[3] !== "Editar" && f[3] !== "Final")) continue;
    res.push({ t: f[0] instanceof Date ? f[0].toISOString() : String(f[0]), quien: String(f[2]), accion: String(f[3]), detalle: String(f[5] || ""), nota: f[3] === "Editar" ? String(f[4] || "") : "" });
  }
  return res.reverse().slice(0, 40);
}

/** Botón «Final» de la web: cierra el plazo, asigna (conserva las decisiones de Balú) y marca la semana como definitiva. */
function finalizar_(p, ctl) {
  const okClave = comprobarClave_(p, ctl);
  if (!okClave.ok) return okClave;
  const c = SpreadsheetApp.getActive().getSheetByName(HOJA_CONTROL);
  c.getRange("B2").setValue(false);
  c.getRange("A4").setValue("Semana definitiva").setFontWeight("bold");
  c.getRange("B4").setValue(ctl.semana);
  return completarFinal_(ctl, String(p.autor || "").trim().slice(0, 40) || "Balú");
}

/** Archiva la semana cerrada y abre la siguiente. También termina un Final que se quedó a medias. */
function completarFinal_(ctl, autor) {
  const c = SpreadsheetApp.getActive().getSheetByName(HOJA_CONTROL);
  asignarAhora(); // también la archiva en el Histórico
  const libro = SpreadsheetApp.getActive();
  libro.getSheetByName(HOJA_HISTORIAL).appendRow([new Date(), ctl.semana, autor, "Final", "", ""]);
  // Sin pedir permiso: abre la semana siguiente con el plazo abierto (Balú, 20-12-2026)
  const sig = REGLAS.semanaSiguiente(ctl.semana);
  if (sig) {
    c.getRange("B1").setNumberFormat("@").setValue(sig);
    c.getRange("B2").setValue(true);
    libro.getSheetByName(HOJA_HISTORIAL).appendRow([new Date(), sig, "Automático", "Abrir semana", "", "tras cerrar la " + ctl.semana]);
    asignarAhora(); // asignación vacía de la semana nueva, lista para recibir peticiones
    const n = leerControl_();
    return { ok: true, cerrada: ctl.semana, semana: n.semana, abierto: n.abierto, definitiva: false, registro: leerRegistro_(n.semana), asignacion: leerAsignacion_(n.semana), decidibles: leerDecidibles_(n.semana), pedidas: leerPedidas_(n.semana), semanas: semanasArchivadas_() };
  }
  return { ok: true, cerrada: ctl.semana, aviso: "No entiendo la semana «" + ctl.semana + "»: escribe la siguiente en Control!B1", semana: ctl.semana, abierto: false, definitiva: true, registro: leerRegistro_(ctl.semana), asignacion: leerAsignacion_(ctl.semana), decidibles: leerDecidibles_(ctl.semana), pedidas: leerPedidas_(ctl.semana), semanas: semanasArchivadas_() };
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
  tocado_();
  const libro = SpreadsheetApp.getActive();
  const pet = libro.getSheetByName(HOJA_PETICIONES);
  let borradas = 0;
  borradas = quitarFilas_(pet, (f) => String(f[0]) === semana);
  const arc = libro.getSheetByName(HOJA_ARCHIVO);
  if (arc) quitarFilas_(arc, (f) => String(f[0]) === semana);
  for (const n of [HOJA_ASIGNACION, HOJA_CONTEO, HOJA_REJILLA]) {
    const h = libro.getSheetByName(n);
    if (h && String(h.getRange("B1").getValue()) === semana) h.clear();
    if (h && n === HOJA_REJILLA) h.clear();
  }
  const ctl = libro.getSheetByName(HOJA_CONTROL);
  if (ctl && String(ctl.getRange("B4").getDisplayValue()) === semana) ctl.getRange("B4").setValue("");
  // La semana en curso vuelve a empezar: plazo abierto
  if (ctl && String(ctl.getRange("B1").getDisplayValue()) === semana) ctl.getRange("B2").setValue(true);
  libro.getSheetByName(HOJA_HISTORIAL).appendRow([new Date(), semana, "Balú", "Resetear semana", "", borradas + " peticiones borradas"]);
  return borradas;
}
