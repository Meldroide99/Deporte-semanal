// Pruebas automáticas: reglas, archivo de Google y servidor simulado. Ejecutar: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { generar } from "../herramientas/generar-gs.mjs";
import { crearServidor } from "./simulador-google.mjs";

const R = createRequire(import.meta.url)("../reglas.js");
const GS = new URL("../apps-script/logica.js", import.meta.url).pathname;

test("la semana tiene 6 mañanas de GT, 11 lotes y la tarde del sábado libre", () => {
  const s = R.semana();
  assert.equal(s.filter((c) => c.tipo === "MAN").length, 6);
  assert.equal(s.filter((c) => c.tipo === "LOTE").length, 11);
  assert.deepEqual(s.filter((c) => c.tipo === "LIBRE").map((c) => c.id), ["S-TAR"]);
});

test("las casillas fijas nunca entran en un lote y cada lote tiene 2 instalaciones", () => {
  for (const c of R.semana().filter((c) => c.tipo === "LOTE")) {
    assert.equal(Object.keys(c.fijas).length, 1, c.id);
    assert.equal(c.inst.length, 2, c.id);
    for (const i of Object.keys(c.fijas)) assert.ok(!c.inst.includes(i), c.id);
  }
});

test("fijas según el modelo base: CAB en final de mañana, ART en tarde", () => {
  assert.deepEqual(R.casilla("L", "FIN").fijas, { G: "CAB" });
  assert.deepEqual(R.casilla("X", "FIN").fijas, { N: "CAB" });
  assert.deepEqual(R.casilla("S", "FIN").fijas, { N: "CAB" });
  assert.deepEqual(R.casilla("M", "TAR").fijas, { C: "ART" });
  assert.deepEqual(R.casilla("X", "TAR").fijas, { N: "ART" });
});

test("GT pide 17 casillas; CAB y ART solo los 11 lotes", () => {
  const n = (u) => R.semana().filter((c) => R.pedible(u, c)).length;
  assert.equal(n("GT"), 17);
  assert.equal(n("CAB"), 11);
  assert.equal(n("ART"), 11);
});

test("validar acepta peticiones correctas y rechaza las incorrectas", () => {
  assert.deepEqual(R.validar({ unidad: "GT", cia: "A", ciclo: "FTX", ventanas: ["L-MAN", "L-FIN"] }), []);
  assert.deepEqual(R.validar({ unidad: "CAB", ventanas: ["M-FIN"] }), []);
  assert.ok(R.validar({ unidad: "CAB", ventanas: ["L-MAN"] }).length, "CAB no pide mañanas");
  assert.ok(R.validar({ unidad: "GT", cia: "A", ciclo: "FTX", ventanas: ["S-TAR"] }).length, "sábado tarde libre");
  assert.ok(R.validar({ unidad: "GT", cia: "Z", ciclo: "FTX", ventanas: [] }).length, "compañía falsa");
  assert.ok(R.validar({ unidad: "GT", cia: "A", ciclo: "", ventanas: [] }).length, "sin ciclo");
  assert.ok(R.validar({ unidad: "GT", cia: "A", ciclo: "FTX", ventanas: ["L-MAN", "L-MAN"] }).length, "repetida");
  assert.ok(R.validar({ unidad: "ART", ventanas: ["D-MAN"] }).length, "domingo");
});

test("orden del día: la primera casilla marcada es la 1ª", () => {
  assert.deepEqual(R.ordenDelDia(["L-TAR", "M-MAN", "L-MAN"]), { "L-TAR": 1, "M-MAN": 1, "L-MAN": 2 });
});

test("logica.js está al día con reglas.js y servidor.js", () => {
  assert.equal(readFileSync(GS, "utf8"), generar());
});

test("servidor: plazo cerrado o semana sin fijar rechaza peticiones", () => {
  const s = crearServidor(GS);
  const p = { accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] };
  assert.equal(s.post(p).error, "Semana sin fijar");
  s.control("2026-W01", false);
  assert.equal(s.post(p).error, "Plazo cerrado");
  assert.equal(s.filas("Peticiones").length, 0);
});

test("servidor: nueva, modificar, consultar y borrar", () => {
  const s = crearServidor(GS);
  s.control("2026-W01", true);
  let r = s.post({ accion: "guardar", unidad: "GT", cia: "B", ciclo: "MOUT", ventanas: ["L-MAN", "J-TAR"] });
  assert.ok(r.ok, r.error);
  r = s.post({ accion: "guardar", unidad: "GT", cia: "B", ciclo: "LFX", ventanas: ["X-MAN"] });
  assert.ok(r.ok);
  assert.equal(s.filas("Peticiones").length, 1, "modificar no duplica");
  const g = s.get("GT-B");
  assert.deepEqual(g.peticion.ventanas, ["X-MAN"]);
  assert.equal(g.peticion.ciclo, "LFX");
  assert.equal(g.abierto, true);
  s.post({ accion: "guardar", unidad: "ART", ventanas: ["L-TAR"] });
  assert.equal(s.filas("Peticiones").length, 2);
  assert.ok(s.post({ accion: "borrar", unidad: "GT", cia: "B", ciclo: "LFX", ventanas: [] }).ok);
  assert.equal(s.get("GT-B").peticion, null);
  assert.equal(s.filas("Peticiones").length, 1);
  assert.equal(s.hojas.Historial.getLastRow() - 1, 4, "historial guarda todo");
});

test("servidor: cada semana va aparte y se rechazan datos malos", () => {
  const s = crearServidor(GS);
  s.control("2026-W01", true);
  s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] });
  s.control("2026-W02", true);
  assert.equal(s.get("CAB").peticion, null);
  assert.ok(!s.post({ accion: "guardar", unidad: "CAB", ventanas: ["L-MAN"] }).ok);
  assert.ok(!s.post("esto no es json").ok);
  assert.equal(s.filas("Peticiones").length, 1);
});

/* ---------- v2: asignación ---------- */
const P = (cia, ciclo, ventanas) => ({ clave: cia === "CAB" || cia === "ART" ? cia : "GT-" + cia, unidad: cia === "CAB" || cia === "ART" ? cia : "GT", cia, ciclo, ventanas });

test("asignación: mañana Training gana a FTX; tarde LFX gana a Training", () => {
  const r = R.asignar([P("A", "FTX", ["L-MAN", "L-TAR"]), P("B", "TRAINING", ["L-MAN"]), P("C", "LFX", ["L-TAR"])]);
  assert.equal(r["L-MAN"].ganador, "GT-B");
  assert.equal(r["L-TAR"].ganador, "GT-C");
});

test("asignación: final de mañana Support primero; el resto empata", () => {
  let r = R.asignar([P("A", "TRAINING", ["M-FIN"]), P("B", "SUPPORT", ["M-FIN"])]);
  assert.equal(r["M-FIN"].ganador, "GT-B");
  r = R.asignar([P("A", "TRAINING", ["M-FIN"]), P("B", "FTX", ["M-FIN"])]);
  assert.equal(r["M-FIN"].estado, "EMPATE");
  assert.deepEqual(r["M-FIN"].candidatos.sort(), ["GT-A", "GT-B"]);
});

test("asignación: 1.ª GT > 2.ª GT > CAB > ART > 2.ª CAB/ART; vacío = uso libre", () => {
  let r = R.asignar([P("CAB", "", ["J-TAR"]), P("ART", "", ["J-TAR"])]);
  assert.equal(r["J-TAR"].ganador, "CAB");
  r = R.asignar([P("ART", "", ["J-TAR"]), P("CAB", "", ["J-TAR"]), P("A", "TRAINING", ["J-MAN", "J-TAR"])]);
  assert.equal(r["J-TAR"].ganador, "GT-A", "2.ª de GT gana a CAB y ART (ejemplo de la tarjeta)");
  assert.equal(r["J-MAN"].ganador, "GT-A");
  r = R.asignar([P("A", "LFX", ["J-MAN", "J-TAR"]), P("B", "SUPPORT", ["J-TAR"])]);
  assert.equal(r["J-TAR"].ganador, "GT-B", "1.ª de otra cía GT gana a la 2.ª, aunque tenga peor ciclo");
  r = R.asignar([P("A", "LFX", ["L-MAN", "L-TAR"]), P("B", "TRAINING", ["L-FIN", "L-TAR"])]);
  assert.equal(r["L-TAR"].ganador, "GT-A", "entre 2.ª de GT, decide el ciclo");
  r = R.asignar([P("CAB", "", ["L-FIN", "L-TAR"]), P("ART", "", ["L-TAR"])]);
  assert.equal(r["L-TAR"].ganador, "ART", "2.ª de CAB pierde con 1.ª de ART");
  assert.equal(r["V-MAN"].estado, "LIBRE");
  assert.equal(r["S-TAR"], undefined, "sábado tarde no se asigna");
});

test("asignación: mismo ciclo y mismo paso = empate para Balú", () => {
  const r = R.asignar([P("A", "MOUT", ["X-MAN"]), P("D", "MOUT", ["X-MAN"]), P("E", "LFX", ["X-MAN"])]);
  assert.equal(r["X-MAN"].estado, "EMPATE");
  assert.deepEqual(r["X-MAN"].candidatos, ["GT-A", "GT-D"]);
});

test("asignación: cada casilla tiene un solo ganador y las fijas no se tocan", () => {
  const cias = ["A", "B", "C", "D", "E", "CSS"];
  const todas = R.semana().filter((c) => c.tipo !== "LIBRE").map((c) => c.id);
  const pet = cias.map((c, i) => P(c, R.CICLOS[i % 5], todas.filter((_, j) => (j + i) % 3 === 0)));
  pet.push(P("CAB", "", todas.filter((id) => !id.endsWith("MAN"))), P("ART", "", todas.filter((id) => id.endsWith("TAR"))));
  const r = R.asignar(pet);
  assert.equal(Object.keys(r).length, 17);
  for (const [id, x] of Object.entries(r)) {
    if (x.estado === "ASIGNADA") assert.ok(x.ganador && !x.candidatos.length, id);
    if (x.estado === "EMPATE") assert.ok(!x.ganador && x.candidatos.length > 1, id);
    if (id.endsWith("MAN")) assert.ok(!["CAB", "ART"].includes(x.ganador), id);
  }
  assert.deepEqual(R.casilla("L", "FIN").fijas, { G: "CAB" });
});

test("conteo: pedidas, 1.ª/2.ª, obtenidas y empates", () => {
  const pet = [P("A", "MOUT", ["L-MAN", "L-FIN"]), P("B", "MOUT", ["L-MAN"])];
  const r = R.asignar(pet);
  let c = R.conteo(pet, r, {});
  assert.deepEqual([c[0].pedidas, c[0].primeras, c[0].segundas, c[0].obtenidas, c[0].empates], [2, 1, 1, 1, 1]);
  c = R.conteo(pet, r, { "L-MAN": "GT-B" });
  assert.deepEqual([c[0].obtenidas, c[1].obtenidas], [1, 1]);
});

test("servidor: cerrar el plazo asigna; Balú decide el empate; la web lo ve", () => {
  const s = crearServidor(GS);
  s.control("2026-W01", true);
  s.post({ accion: "guardar", unidad: "GT", cia: "A", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.post({ accion: "guardar", unidad: "GT", cia: "B", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] });
  assert.equal(s.get("").asignacion, null, "con plazo abierto no hay asignación");
  s.editar("Control", 2, 2, false);
  let a = s.get("").asignacion;
  assert.equal(a["L-MAN"], "EMPATE");
  assert.equal(a["M-FIN"], "CAB");
  assert.equal(a["S-FIN"], "");
  const filaLMan = s.hojas["Asignación"].getRange(4, 1, 17, 9).getValues().findIndex((f) => f[0] === "L-MAN") + 4;
  s.editar("Asignación", filaLMan, 9, "B");
  a = s.get("").asignacion;
  assert.equal(a["L-MAN"], "B");
  const conteo = s.hojas.Conteo.getRange(4, 1, 3, 8).getValues();
  assert.deepEqual(conteo.map((f) => [f[0], f[5]]), [["A", 0], ["B", 1], ["CAB", 1]]);
  const rej = s.hojas.Rejilla.getRange(5, 1, 9, 9).getValues();
  assert.equal(rej[0][2], "B", "Rejilla: lunes mañana = B tras la decisión");
  assert.equal(rej[3][3], "CAB", "Rejilla: martes final de mañana, lote G pedido por CAB");
  assert.equal(rej[3][6], "", "Rejilla: viernes final de mañana, lote G sin pedir");
  assert.equal(rej[4][3], "CAB", "Rejilla: martes final de mañana, C fija de CAB");
  assert.equal(rej[3][2], "CAB", "Rejilla: lunes final de mañana, G fija de CAB");
  assert.equal(rej[6][7], "Uso libre", "Rejilla: sábado tarde libre");
  // Reasignar conserva la decisión de Balú
  s.hojas.Control.getRange("B2").setValue(false);
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["L-MAN"], "B");
});

test("histórico: cada semana cerrada queda en Archivo y se puede consultar", () => {
  const s = crearServidor(GS);
  s.control("51", true);
  s.post({ accion: "guardar", unidad: "GT", cia: "A", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.post({ accion: "guardar", unidad: "GT", cia: "B", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.editar("Control", 2, 2, false);
  const fila = s.hojas["Asignación"].getRange(4, 1, 17, 9).getValues().findIndex((f) => f[0] === "L-MAN") + 4;
  s.editar("Asignación", fila, 9, "A");
  s.control("52", true);
  s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] });
  s.editar("Control", 2, 2, false);
  s.editar("Control", 2, 2, false); // reasignar no duplica
  s.control("53", true);
  const r = s.get("", "51");
  assert.deepEqual(r.semanas, ["52", "51"]);
  assert.equal(r.asignacion, null, "semana 53 abierta: sin resultado actual");
  assert.equal(r.historico.asignacion["L-MAN"], "A", "la decisión de Balú queda archivada");
  assert.equal(s.get("", "52").historico.asignacion["M-FIN"], "CAB");
  assert.equal(s.hojas.Archivo.getLastRow() - 1, 34, "17 casillas por semana, sin duplicar");
  assert.equal(s.get("", "40").historico.asignacion, null);
});

test("empates: Balú decide con su clave; nadie más puede", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post({ accion: "guardar", unidad: "GT", cia: "A", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.post({ accion: "guardar", unidad: "GT", cia: "D", ciclo: "MOUT", ventanas: ["L-MAN"] });
  s.editar("Control", 2, 2, false);
  let g = s.get("");
  assert.deepEqual(g.empates, { "L-MAN": ["A", "D"] });
  assert.equal(g.asignacion["L-MAN"], "EMPATE");
  assert.equal(s.post({ accion: "decidir", claveBalu: "gato", casilla: "L-MAN", ganador: "A" }).error, "Clave incorrecta");
  assert.equal(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN", ganador: "B" }).error, "Unidad no empatada");
  assert.equal(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "M-MAN", ganador: "A" }).error, "No hay empate en esa casilla");
  const r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN", ganador: "D" });
  assert.ok(r.ok, r.error);
  assert.equal(r.asignacion["L-MAN"], "D");
  assert.equal(s.get("", "52").historico.asignacion["L-MAN"], "D", "archivado");
  assert.equal(s.hojas.Rejilla.getRange(5, 3).getValue(), "D", "rejilla actualizada");
  assert.ok(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN", ganador: "" }).ok, "deshacer");
  assert.equal(s.get("").asignacion["L-MAN"], "EMPATE");
  s.control("52", false, "");
  assert.equal(s.post({ accion: "decidir", claveBalu: "", casilla: "L-MAN", ganador: "A" }).error, "Clave incorrecta", "sin clave fijada, nadie decide");
});

test("resetear: borra peticiones, asignación y archivo de la semana; conserva otras semanas e historial", () => {
  const s = crearServidor(GS);
  s.control("51", true);
  s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] });
  s.editar("Control", 2, 2, false);
  s.control("52", true);
  s.post({ accion: "guardar", unidad: "GT", cia: "A", ciclo: "FTX", ventanas: ["L-MAN"] });
  s.post({ accion: "guardar", unidad: "ART", ventanas: ["L-FIN"] });
  s.editar("Control", 2, 2, false);
  const hist = s.hojas.Historial.getLastRow();
  assert.equal(s.ejecutar("resetear_", "52"), 2);
  assert.equal(s.get("").asignacion, null);
  assert.deepEqual(s.get("").semanas, ["51"]);
  assert.equal(s.filas("Peticiones").length, 1, "la semana 51 sigue");
  assert.equal(s.hojas.Historial.getLastRow(), hist + 1, "historial anota el reseteo");
  s.control("52", true);
  assert.ok(s.post({ accion: "guardar", unidad: "ART", ventanas: ["L-FIN"] }).ok, "se puede volver a pedir");
});

test("cargador: descarga logica.js de GitHub, guarda copia y funciona sin red", () => {
  const LOGICA = readFileSync(GS, "utf8");
  const CARGADOR = new URL("../apps-script/Cargador.gs", import.meta.url).pathname;
  let red = true, descargas = 0;
  const props = {}, cache = {}, activadores = [];
  const extra = {
    UrlFetchApp: { fetch: () => { descargas++; if (!red) throw new Error("sin red"); return { getResponseCode: () => 200, getContentText: () => LOGICA }; } },
    PropertiesService: { getScriptProperties: () => ({ setProperties: (o) => Object.assign(props, o), getProperty: (k) => props[k] ?? null }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    ScriptApp: {
      getProjectTriggers: () => activadores.slice(), deleteTrigger: (t) => activadores.splice(activadores.indexOf(t), 1),
      newTrigger: (fn) => ({ forSpreadsheet: () => ({ onOpen: () => ({ create: () => activadores.push(fn + ":abrir") }), onEdit: () => ({ create: () => activadores.push(fn + ":editar") }) }) }),
    },
    antes: (ctx) => { ctx.SpreadsheetApp.getUi = () => ({ createMenu: () => { const m = { addItem: () => m, addSeparator: () => m, addToUi: () => m }; return m; } }); },
  };
  const s = crearServidor(CARGADOR, extra);
  assert.equal(descargas, 1);
  assert.ok(Number(props.copia_n) >= 2, "copia guardada en trozos");
  s.ejecutar("instalar");
  s.ejecutar("instalar");
  assert.deepEqual(activadores.sort(), ["alAbrir:abrir", "alEditar:editar"], "sin activadores duplicados");
  s.control("52", true);
  assert.ok(s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN"] }).ok);
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["M-FIN"], "CAB", "onEdit vía activador alEditar");
  // Sin red y sin caché: usa la copia
  red = false; for (const k in cache) delete cache[k];
  const s2 = crearServidor(CARGADOR, extra);
  s2.control("52", true);
  assert.equal(s2.get("").semana, "52");
});

test("fechas: número de semana ISO o texto con mes", () => {
  const hoy = new Date(Date.UTC(2026, 11, 18));
  assert.deepEqual(R.fechasSemana("52", hoy), { dias: { L: 21, M: 22, X: 23, J: 24, V: 25, S: 26 }, mes: "Diciembre 2026" });
  assert.equal(R.fechasSemana("53", hoy).mes, "Diciembre 2026 – Enero 2027");
  assert.equal(R.fechasSemana("1", hoy).dias.L, 4, "semana 1 de 2027");
  assert.equal(R.fechasSemana("28 dic - 3 ene", hoy).dias.V, 1);
  assert.equal(R.fechasSemana("Prueba", hoy), null);
});
