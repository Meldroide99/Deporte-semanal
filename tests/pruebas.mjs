// Pruebas automáticas: reglas, archivo de Google y servidor simulado. Ejecutar: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { generar } from "../herramientas/generar-gs.mjs";
import { crearServidor } from "./simulador-google.mjs";

const R = createRequire(import.meta.url)("../reglas.js");
const GS = new URL("../apps-script/logica.js", import.meta.url).pathname;
const G = (cia, ciclo, ventanas) => ({ accion: "guardar", unidad: "GT", cia, ciclo, ventanas });
const P = (cia, ciclo, ventanas) => ({ clave: "GT-" + cia, unidad: "GT", cia, ciclo, ventanas });
const fila = (s, casilla) => s.hojas["Asignación"].getRange(4, 1, 60, 8).getValues().findIndex((f) => f[0] === casilla) + 4;

test("casillas: 54 en la semana, 12 fijas (ART el sábado tarde en el Granero), 40 se piden", () => {
  const s = R.semana();
  assert.equal(s.length, 54);
  assert.equal(s.filter((c) => c.tipo === "FIJA").length, 12);
  assert.equal(R.casilla("S", "TAR", "N").fija, "ART");
  assert.deepEqual(s.filter((c) => c.tipo === "LIBRE").map((c) => c.id), ["S-TAR-G", "S-TAR-C"]);
  assert.equal(s.filter((c) => c.tipo === "PEDIBLE").length, 40);
});

test("fijas según el modelo base: CAB en final de mañana, ART en tarde", () => {
  assert.equal(R.casilla("L", "FIN", "G").fija, "CAB");
  assert.equal(R.casilla("X", "FIN", "N").fija, "CAB");
  assert.equal(R.casilla("S", "FIN", "N").fija, "CAB");
  assert.equal(R.casilla("M", "TAR", "C").fija, "ART");
  assert.equal(R.casilla("X", "TAR", "N").fija, "ART");
  assert.equal(R.casilla("L", "FIN", "C").tipo, "PEDIBLE");
});

test("nombres y horarios: Gym, Cardio y Granero; cierre 23:00, granero 20:00", () => {
  assert.deepEqual(Object.values(R.INST_LARGO), ["Gym", "Cardio", "Granero"]);
  assert.deepEqual(R.HORARIO, { G: ["05:00", "23:00"], C: ["05:10", "23:00"], N: ["05:30", "20:00"] });
});

test("solo piden B, C, E y CSS; ciclo obligatorio", () => {
  assert.deepEqual(R.CIAS_GT, ["B", "C", "E", "CSS"]);
  for (const cia of ["A", "D"]) assert.ok(R.validar({ unidad: "GT", cia, ciclo: "FTX", ventanas: [] }).length, cia);
  assert.ok(R.validar({ unidad: "CAB", ventanas: [] }).length, "CAB no pide");
  assert.ok(R.validar({ unidad: "GT", cia: "B", ciclo: "", ventanas: [] }).length, "sin ciclo");
});

test("límite: 3 casillas al día (la E, 4); «Sin instalación» no cuenta", () => {
  const tres = ["L-MAN-G", "L-MAN-C", "L-FIN-N"];
  assert.deepEqual(R.validar(P("B", "FTX", tres.concat("L-SIN"))), []);
  assert.ok(R.validar(P("B", "FTX", tres.concat("L-TAR-C"))).length, "B no pasa de 3");
  assert.deepEqual(R.validar(P("E", "FTX", tres.concat("L-TAR-C"))), [], "E llega a 4");
  assert.ok(R.validar(P("E", "FTX", tres.concat("L-TAR-C", "L-TAR-N"))).length, "E no pasa de 4");
  assert.deepEqual(R.validar(P("B", "FTX", tres.concat("M-MAN-G", "M-MAN-C", "M-MAN-N"))), [], "el límite es por día");
});

test("validar admite fijas (para compartir) y rechaza libres, repetidas y falsas", () => {
  assert.deepEqual(R.validar(P("B", "FTX", ["L-FIN-G"])), [], "fija de CAB: se pide para compartir");
  assert.ok(R.validar(P("B", "FTX", ["S-TAR-G"])).length, "sábado tarde");
  assert.ok(R.validar(P("B", "FTX", ["L-MAN-G", "L-MAN-G"])).length, "repetida");
  assert.ok(R.validar(P("B", "FTX", ["D-MAN-G"])).length, "domingo");
  assert.ok(R.validar(P("B", "FTX", ["L-MAN"])).length, "formato viejo");
});

test("asignación sin prioridades: una petición gana; varias = empate; vacía = uso libre", () => {
  const r = R.asignar([P("B", "TRAINING", ["L-MAN-G", "L-MAN-C"]), P("C", "SUPPORT", ["L-MAN-G"])]);
  assert.equal(r.casillas["L-MAN-G"].estado, "EMPATE", "el ciclo no decide");
  assert.deepEqual(r.casillas["L-MAN-G"].candidatos, ["GT-B", "GT-C"]);
  assert.equal(r.casillas["L-MAN-C"].ganador, "GT-B");
  assert.equal(r.casillas["L-MAN-N"].estado, "LIBRE");
  assert.equal(r.casillas["L-FIN-G"], undefined, "las fijas no se tocan");
  assert.deepEqual(r.ciclos, { "GT-B": "TRAINING", "GT-C": "SUPPORT" });
});

test("sin instalación: las casillas libres de ese día quedan para Balú", () => {
  const r = R.asignar([P("B", "FTX", ["L-MAN-G"]), P("CSS", "LFX", ["L-SIN"])]);
  assert.deepEqual(r.sin, { L: ["GT-CSS"] });
  assert.deepEqual(r.casillas["L-MAN-C"].candidatos, ["GT-CSS"]);
  assert.deepEqual(r.casillas["L-MAN-G"].candidatos, [], "la asignada no");
  assert.deepEqual(r.casillas["M-MAN-C"].candidatos, [], "otro día no");
  const c = R.conteo([P("B", "FTX", ["L-MAN-G"]), P("CSS", "LFX", ["L-SIN"])], r, { "L-MAN-C": "GT-CSS" });
  assert.deepEqual([c[1].obtenidas, c[1].sin], [1, ["L"]]);
});

test("logica.js está al día con reglas.js y servidor.js", () => {
  assert.equal(readFileSync(GS, "utf8"), generar());
});

test("servidor: plazo cerrado o semana sin fijar rechaza peticiones", () => {
  const s = crearServidor(GS);
  const p = G("B", "FTX", ["L-MAN-G"]);
  assert.equal(s.post(p).error, "Semana sin fijar");
  s.control("52", false);
  assert.equal(s.post(p).error, "Plazo cerrado");
  assert.equal(s.filas("Peticiones").length, 0);
});

test("servidor: nueva, modificar, consultar y borrar", () => {
  const s = crearServidor(GS);
  s.control("52", true);
  assert.ok(s.post(G("B", "MOUT", ["L-MAN-G", "J-TAR-C"])).ok);
  assert.ok(s.post(G("B", "LFX", ["X-MAN-N", "X-SIN"])).ok);
  assert.equal(s.filas("Peticiones").length, 1, "modificar no duplica");
  const g = s.get("GT-B");
  assert.deepEqual(g.peticion.ventanas, ["X-MAN-N", "X-SIN"]);
  assert.equal(g.peticion.ciclo, "LFX");
  assert.ok(!s.post(G("B", "LFX", ["L-MAN-G", "L-MAN-C", "L-MAN-N", "L-TAR-C"])).ok, "límite en el servidor");
  assert.ok(!s.post({ accion: "guardar", unidad: "CAB", ventanas: ["M-FIN-G"] }).ok, "CAB ya no pide");
  assert.ok(!s.post("esto no es json").ok);
  assert.ok(s.post({ ...G("B", "LFX", []), accion: "borrar" }).ok);
  assert.equal(s.get("GT-B").peticion, null);
  assert.equal(s.hojas.Historial.getLastRow() - 1, 3, "historial guarda todo");
});

test("servidor: cerrar el plazo asigna; Balú decide en la Hoja; la web lo ve", () => {
  const s = crearServidor(GS);
  s.control("52", true);
  s.post(G("B", "MOUT", ["L-MAN-G", "M-FIN-G"]));
  s.post(G("C", "LFX", ["L-MAN-G"]));
  s.post(G("E", "FTX", ["L-SIN"]));
  assert.equal(s.get("").asignacion["M-FIN-G"], "B", "la asignación se calcula sola con cada petición");
  s.ejecutar("asignarAhora");
  assert.equal(s.get("").asignacion["M-FIN-G"], "B", "«Asignar ahora» sigue funcionando");
  s.editar("Control", 2, 2, false);
  let a = s.get("").asignacion;
  assert.equal(a["L-MAN-G"], "EMPATE");
  assert.equal(a["M-FIN-G"], "B");
  assert.equal(a["L-MAN-C"], "");
  assert.equal(a["SIN-L"], "E");
  assert.deepEqual([a["CICLO-B"], a["CICLO-C"], a["CICLO-E"]], ["MOUT", "LFX", "FTX"]);
  s.editar("Asignación", fila(s, "L-MAN-G"), 8, "C");
  s.editar("Asignación", fila(s, "L-MAN-N"), 8, "E");
  a = s.get("").asignacion;
  assert.deepEqual([a["L-MAN-G"], a["L-MAN-N"]], ["C", "E"]);
  const conteo = s.hojas.Conteo.getRange(4, 1, 3, 7).getValues();
  assert.deepEqual(conteo.map((f) => [f[0], f[3]]), [["B", 1], ["C", 1], ["E", 1]]);
  const rej = s.hojas.Rejilla.getRange(5, 1, 10, 8).getValues();
  assert.equal(rej[0][2], "C (LFX)", "Rejilla: lunes mañana Gym = C con su ciclo");
  assert.equal(rej[3][2], "CAB", "Rejilla: lunes final de mañana Gym fija");
  assert.equal(rej[6][7], "Uso libre", "Rejilla: sábado tarde Gym libre");
  assert.equal(rej[8][7], "ART", "Rejilla: sábado tarde Granero, ART fija");
  assert.equal(rej[9][2], "E", "Rejilla: sin instalación el lunes");
  // Reasignar conserva las decisiones de Balú
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["L-MAN-G"], "C");
});

test("Balú decide desde la web con su clave: empates y casillas libres", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.post(G("CSS", "MOUT", ["L-MAN-G"]));
  s.post(G("E", "FTX", ["L-SIN"]));
  s.editar("Control", 2, 2, false);
  const g = s.get("");
  assert.deepEqual(g.decidibles["L-MAN-G"], ["B", "CSS"]);
  assert.deepEqual(g.decidibles["L-FIN-N"], ["E"], "casilla libre del lunes para la E");
  assert.equal(g.decidibles["M-MAN-G"], undefined);
  assert.equal(s.post({ accion: "clave", claveBalu: "gato" }).error, "Clave incorrecta");
  assert.ok(s.post({ accion: "clave", claveBalu: "tigre" }).ok, "comprobar la clave al pulsar Editar");
  assert.equal(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN-G", ganador: "Z" }).error, "Compañía no válida");
  assert.equal(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-XYZ", ganador: "B" }).error, "Casilla no válida");
  let r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN-G", ganador: "CSS" });
  assert.ok(r.ok, r.error);
  assert.equal(r.asignacion["L-MAN-G"], "CSS");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-FIN-N", ganador: "E" });
  assert.equal(r.asignacion["L-FIN-N"], "E");
  assert.equal(s.get("", "52").historico.asignacion["L-FIN-N"], "E", "archivado");
  assert.ok(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN-G", ganador: "" }).ok, "deshacer");
  assert.equal(s.get("").asignacion["L-MAN-G"], "EMPATE");
  s.control("52", false, "");
  assert.ok(s.post({ accion: "decidir", casilla: "L-MAN-G", ganador: "B" }).ok, "editar no pide contraseña");
});

test("Balú edita cualquier casilla: dar, vaciar y mover una ficha", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.post(G("C", "LFX", ["M-TAR-G"]));
  s.editar("Control", 2, 2, false);
  assert.deepEqual(s.get("").pedidas, { "L-MAN-G": "B", "M-TAR-G": "C" });
  let r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "X-MAN-C", ganador: "CSS" });
  assert.equal(r.asignacion["X-MAN-C"], "CSS", "casilla vacía que nadie pidió");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "M-TAR-G", ganador: "Libre" });
  assert.equal(r.asignacion["M-TAR-G"], "", "vaciar una asignada");
  r = s.post({ accion: "decidir", claveBalu: "tigre", cambios: [{ casilla: "L-MAN-G", ganador: "Libre" }, { casilla: "J-FIN-C", ganador: "B" }] });
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.asignacion["L-MAN-G"], r.asignacion["J-FIN-C"]], ["", "B"], "mover la ficha de B");
  const conteo = s.hojas.Conteo.getRange(4, 1, 2, 7).getValues();
  assert.deepEqual(conteo.map((f) => [f[0], f[3]]), [["B", 1], ["C", 0]]);
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["J-FIN-C"], "B", "reasignar conserva los cambios de Balú");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "M-TAR-G", ganador: "" });
  assert.equal(r.asignacion["M-TAR-G"], "C", "volver a lo automático");
});

test("histórico: cada semana cerrada queda en Archivo y se puede consultar", () => {
  const s = crearServidor(GS);
  s.control("51", true);
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  s.control("52", true);
  s.post(G("C", "FTX", ["M-FIN-G"]));
  s.editar("Control", 2, 2, false);
  const n = s.hojas.Archivo.getLastRow();
  s.editar("Control", 2, 2, false); // reasignar no duplica
  assert.equal(s.hojas.Archivo.getLastRow(), n);
  s.control("53", true);
  const r = s.get("", "51");
  assert.deepEqual(r.semanas, ["52", "51"]);
  assert.equal(r.asignacion["L-MAN-G"], "", "semana 53 abierta: asignación automática, aún vacía");
  assert.equal(r.historico.asignacion["L-MAN-G"], "B");
  assert.equal(r.historico.asignacion["CICLO-B"], "MOUT");
  assert.equal(s.get("", "52").historico.asignacion["M-FIN-G"], "C");
  assert.equal(s.get("", "40").historico.asignacion, null);
});

test("resetear: borra peticiones, asignación y archivo de la semana; conserva otras semanas e historial", () => {
  const s = crearServidor(GS);
  s.control("51", true);
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  s.control("52", true);
  s.post(G("C", "FTX", ["L-MAN-G"]));
  s.post(G("E", "FTX", ["L-FIN-C"]));
  s.editar("Control", 2, 2, false);
  const hist = s.hojas.Historial.getLastRow();
  assert.equal(s.ejecutar("resetear_", "52"), 2);
  assert.equal(s.get("").asignacion["L-MAN-G"], "", "tras resetear, la asignación vuelve a salir vacía");
  assert.deepEqual(s.get("").semanas, ["51"], "la 52 vuelve a empezar con el plazo abierto: no sale en el histórico");
  assert.equal(s.filas("Peticiones").length, 1, "la semana 51 sigue");
  assert.equal(s.hojas.Historial.getLastRow(), hist + 1, "historial anota el reseteo");
  assert.equal(s.get("").abierto, true, "resetear reabre el plazo");
  s.control("52", true);
  assert.ok(s.post(G("E", "FTX", ["L-FIN-C"])).ok, "se puede volver a pedir");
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
  assert.ok(s.post(G("B", "FTX", ["M-FIN-G"])).ok);
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["M-FIN-G"], "B", "onEdit vía activador alEditar");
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

test("la contraseña tolera espacios, mayúsculas, puntos de miles y ceros a la izquierda", () => {
  const s = crearServidor(GS);
  s.control("52", true, "  Tigre ");
  assert.ok(s.post({ accion: "clave", claveBalu: "tigre" }).ok);
  s.control("52", true, 1234);
  assert.ok(s.post({ accion: "clave", claveBalu: "1234" }).ok);
  assert.ok(s.post({ accion: "clave", claveBalu: "01234" }).ok, "Sheets quita el cero inicial");
  assert.ok(s.post({ accion: "clave", claveBalu: "1.234" }).ok);
  assert.equal(s.post({ accion: "clave", claveBalu: "1235" }).error, "Clave incorrecta");
  assert.equal(s.post({ accion: "clave", claveBalu: "" }).error, "Clave incorrecta");
});

test("Balú toca todo: fijas de CAB y ART, sábado tarde, A y D", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["L-FIN-G"], "CAB", "la fija sale en la asignación");
  let r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-FIN-G", ganador: "Libre" });
  assert.ok(r.ok, r.error);
  assert.equal(r.asignacion["L-FIN-G"], "", "quitar a CAB");
  r = s.post({ accion: "decidir", claveBalu: "tigre", cambios: [{ casilla: "L-TAR-G", ganador: "Libre" }, { casilla: "S-TAR-N", ganador: "ART" }] });
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.asignacion["L-TAR-G"], r.asignacion["S-TAR-N"]], ["", "ART"], "mover a ART al sábado tarde");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "M-MAN-C", ganador: "D" });
  assert.equal(r.asignacion["M-MAN-C"], "D", "añadir la D");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-FIN-G", ganador: "" });
  assert.equal(r.asignacion["L-FIN-G"], "CAB", "automático devuelve la fija");
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["S-TAR-N"], "ART", "reasignar conserva los cambios en fijas");
});

test("varias unidades en una misma casilla", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  let r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN-G", ganador: "B,CSS" });
  assert.ok(r.ok, r.error);
  assert.equal(r.asignacion["L-MAN-G"], "B,CSS");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-FIN-G", ganador: "CAB, E, E" });
  assert.equal(r.asignacion["L-FIN-G"], "CAB,E", "normaliza espacios y repetidas");
  assert.equal(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-MAN-C", ganador: "B,Z" }).error, "Compañía no válida");
  const conteo = s.hojas.Conteo.getRange(4, 1, 1, 7).getValues()[0];
  assert.equal(conteo[3], 1, "B cuenta la casilla compartida");
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["L-MAN-G"], "B,CSS", "reasignar conserva las casillas compartidas");
  assert.equal(s.get("", "52").historico.asignacion["L-FIN-G"], "CAB,E", "archivado");
});

test("«Sin instalación» es una casilla más: Balú mete y saca unidades", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("E", "FTX", ["L-SIN"]));
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["SIN-L"], "E");
  let r = s.post({ accion: "decidir", claveBalu: "tigre", cambios: [{ casilla: "L-SIN", ganador: "Libre" }, { casilla: "M-SIN", ganador: "E,CAB" }] });
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.asignacion["SIN-L"], r.asignacion["SIN-M"]], ["", "E,CAB"]);
  assert.equal(r.asignacion["L-SIN"], undefined, "no se cuela como casilla de la rejilla");
  s.editar("Control", 2, 2, false);
  assert.equal(s.get("").asignacion["SIN-M"], "E,CAB", "reasignar lo conserva");
  r = s.post({ accion: "decidir", claveBalu: "tigre", casilla: "L-SIN", ganador: "" });
  assert.equal(r.asignacion["SIN-L"], "E", "automático vuelve a lo pedido");
});

test("Final: cierra la semana, la archiva y abre la siguiente sin pedir permiso", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  assert.equal(s.get("").asignacion["L-MAN-G"], "B", "asignación automática con el plazo abierto");
  assert.ok(s.post({ accion: "decidir", claveBalu: "tigre", casilla: "M-MAN-G", ganador: "C,E" }).ok);
  assert.equal(s.get("").definitiva, false);
  assert.equal(s.post({ accion: "finalizar", claveBalu: "gato" }).error, "Clave incorrecta");
  const r = s.post({ accion: "finalizar", claveBalu: "tigre" });
  assert.ok(r.ok, r.error);
  assert.deepEqual([r.cerrada, r.semana, r.abierto, r.definitiva], ["52", "53", true, false], "Final abre la semana 53");
  const c = s.hojas.Control;
  assert.equal(String(c.getRange("B4").getDisplayValue()), "52", "la 52 queda definitiva");
  assert.equal(String(c.getRange("B1").getDisplayValue()), "53");
  assert.equal(c.getRange("B2").getValue(), true, "plazo abierto para la 53");
  const viejo = s.get("", "52").historico.asignacion;
  assert.deepEqual([viejo["M-MAN-G"], viejo["L-MAN-G"]], ["C,E", "B"], "lo editado queda en el archivo");
  const g = s.get("");
  assert.deepEqual([g.semana, g.abierto, g.definitiva, g.asignacion["L-MAN-G"]], ["53", true, false, ""]);
  assert.deepEqual(g.semanas, ["52"]);
  assert.ok(s.post(G("C", "FTX", ["L-MAN-G"])).ok, "ya se puede pedir la 53");
  assert.equal(s.get("").asignacion["L-MAN-G"], "C");
  assert.ok(s.filas("Historial").some((f) => f[3] === "Abrir semana" && String(f[1]) === "53"));
});

test("Final con una semana que no entiende: cierra y avisa", () => {
  const s = crearServidor(GS);
  s.control("semana rara", true, "tigre");
  const r = s.post({ accion: "finalizar", claveBalu: "tigre" });
  assert.ok(r.ok, r.error);
  assert.ok(r.aviso && r.definitiva);
  assert.equal(s.post({ accion: "decidir", casilla: "M-MAN-G", ganador: "B" }).error, "Semana cerrada", "tras Final no se edita");
});

test("prioridades por ciclo (guía para Balú)", () => {
  assert.ok(R.rango("MAN", "TRAINING") < R.rango("MAN", "SUPPORT"));
  assert.ok(R.rango("TAR", "LFX") < R.rango("TAR", "TRAINING"));
  assert.ok(R.rango("FIN", "SUPPORT") < R.rango("FIN", "LFX"));
  assert.equal(R.rango("FIN", "LFX"), R.rango("FIN", "MOUT"), "final de mañana: el resto empata");
});

test("guardar dos unidades en una casilla de una Hoja con el desplegable antiguo (estricto)", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  const h = s.hojas.Asignación;
  // Desplegable como lo dejaba la versión anterior: solo valores de la lista
  for (let f = 4; f <= h.getLastRow(); f++) h.getRange(f, 8).setDataValidation({ lista: ["B", "C", "E", "CSS", "Libre"], permitir: false });
  assert.throws(() => h.getRange(4, 8).setValue("B,CSS"), /validation/, "el simulador rechaza como Google");
  const r = s.post({ accion: "decidir", cambios: [{ casilla: "L-MAN-G", ganador: "B,CSS" }] });
  assert.ok(r.ok, r.error);
  assert.equal(r.asignacion["L-MAN-G"], "B,CSS");
});

test("registro: quién cambió qué, del más reciente al más antiguo", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.editar("Control", 2, 2, false);
  s.post({ accion: "decidir", autor: "Tte. Pérez (B)", cambios: [{ casilla: "L-MAN-G", ganador: "B,CSS" }] });
  const r = s.post({ accion: "decidir", cambios: [{ casilla: "M-MAN-G", ganador: "Libre" }, { casilla: "M-MAN-C", ganador: "E" }] });
  assert.deepEqual(r.registro.map((x) => [x.quien, x.detalle]), [["Sin nombre", "M-MAN-G → Libre; M-MAN-C → E"], ["Tte. Pérez (B)", "L-MAN-G → B,CSS"]]);
  s.post({ accion: "finalizar", claveBalu: "tigre", autor: "Balú" });
  const viejo = s.ejecutar("leerRegistro_", "52");
  assert.equal(viejo[0].accion, "Final");
  assert.equal(viejo.length, 3);
  assert.deepEqual(s.get("").registro, [], "la semana nueva empieza sin cambios");
});

test("histórico editable: los cambios de una semana cerrada van al Archivo", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  assert.ok(s.post({ accion: "finalizar", claveBalu: "tigre" }).ok);
  s.post(G("C", "FTX", ["L-MAN-G"])); // semana 53 en curso
  const r = s.post({ accion: "decidir", semana: "52", autor: "Balú", cambios: [{ casilla: "L-MAN-G", ganador: "B,CSS" }, { casilla: "M-FIN-G", ganador: "Libre" }, { casilla: "X-SIN", ganador: "E" }] });
  assert.ok(r.ok, r.error);
  const a = s.get("", "52").historico.asignacion;
  assert.deepEqual([a["L-MAN-G"], a["M-FIN-G"], a["SIN-X"]], ["B,CSS", "", "E"], "fija de CAB quitada y «Sin instalación» editada");
  assert.equal(s.get("").asignacion["L-MAN-G"], "C", "la semana en curso no cambia");
  assert.equal(s.get("", "52").historico.registro[0].detalle, "L-MAN-G → B,CSS; M-FIN-G → Libre; X-SIN → E");
  assert.equal(s.post({ accion: "decidir", semana: "52", cambios: [{ casilla: "L-MAN-G", ganador: "ZZ" }] }).error, "Compañía no válida");
  assert.equal(s.post({ accion: "decidir", semana: "40", cambios: [{ casilla: "L-MAN-G", ganador: "B" }] }).error, "Semana no archivada");
  s.post({ accion: "decidir", semana: "52", cambios: [{ casilla: "L-MAN-G", ganador: "D" }] });
  assert.equal(s.get("", "52").historico.asignacion["L-MAN-G"], "D", "se puede volver a cambiar");
});

test("la Hoja no se encoge: muchas peticiones y recálculos no rompen Final (filas inmovilizadas)", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  for (let i = 0; i < 40; i++) { s.post(G("B", "MOUT", [i % 2 ? "L-MAN-G" : "M-MAN-G"])); s.get(""); }
  s.post({ ...G("B", "MOUT", []), accion: "borrar" });
  for (const n of ["Archivo", "Peticiones"]) assert.ok(s.hojas[n].getMaxRows() >= 900, n + " conserva sus filas");
  const r = s.post({ accion: "finalizar", claveBalu: "tigre" });
  assert.ok(r.ok, r.error);
  assert.equal(r.semana, "53");
  // Hoja ya encogida por la versión anterior: Archivo con solo la cabecera libre
  const h = s.hojas.Archivo; h.max = h.getLastRow();
  s.control("53", true);
  s.post(G("C", "FTX", ["L-MAN-G"]));
  assert.ok(s.post({ accion: "finalizar", claveBalu: "tigre" }).ok, "funciona aunque la hoja ya esté encogida");
  assert.ok(s.post(G("C", "FTX", ["L-MAN-G"])).ok);
  assert.ok(s.post({ ...G("C", "FTX", []), accion: "borrar" }).ok);
  assert.equal(s.ejecutar("resetear_", "54"), 0);
});

test("un Final que se quedó a medias se termina solo en la siguiente visita", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  // Estado que dejó el fallo: B2 desmarcada y B4 = 52, pero B1 sigue en 52
  s.hojas.Control.getRange("B2").setValue(false);
  s.hojas.Control.getRange("B4").setValue("52");
  const g = s.get("");
  assert.deepEqual([g.semana, g.abierto, g.definitiva], ["53", true, false], "abre la 53 sin pedir nada");
  assert.equal(s.get("", "52").historico.asignacion["L-MAN-G"], "B", "la 52 queda en el histórico");
  s.control("semana rara", false); s.hojas.Control.getRange("B4").setValue("semana rara");
  assert.equal(s.get("").definitiva, true, "si no entiende la semana, no inventa la siguiente");
});

test("caché de lecturas: la segunda visita no lee la Hoja y un cambio la invalida", () => {
  const s = crearServidor(GS);
  s.control("52", true);
  s.get("");
  assert.ok([...s.cache.keys()].some((k) => k.startsWith("get|")), "la respuesta queda guardada");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  assert.equal(s.get("").asignacion["L-MAN-G"], "B", "tras una petición se ve al momento");
  assert.equal(s.get("GT-B").peticion.ciclo, "MOUT");
});

test("una fija nueva aparece sola en la semana en curso", () => {
  const s = crearServidor(GS);
  s.control("53", true);
  s.get("");
  s.hojas.Asignación.getRange("E1").setValue("fijas viejas");
  assert.equal(s.get("").asignacion["S-TAR-N"], "ART");
});

test("pedir una fija de CAB o ART es compartirla; cuenta para el límite del día", () => {
  const s = crearServidor(GS);
  s.control("52", true);
  assert.ok(s.post(G("B", "FTX", ["L-FIN-G"])).ok);
  assert.ok(s.post(G("C", "LFX", ["L-FIN-G", "L-TAR-G"])).ok);
  let a = s.get("").asignacion;
  assert.equal(a["L-FIN-G"], "CAB,B,C", "CAB comparte con B y C");
  assert.equal(a["L-TAR-G"], "ART,C");
  assert.equal(a["M-FIN-C"], "CAB", "las fijas no pedidas siguen igual");
  assert.equal(s.get("").pedidas["L-FIN-G"], "B, C");
  assert.ok(R.validar(P("B", "FTX", ["L-MAN-G", "L-MAN-C", "L-MAN-N", "L-FIN-G"])).length, "la fija cuenta en las 3 del día");
  s.editar("Control", 2, 2, false);
  assert.ok(s.post({ accion: "decidir", cambios: [{ casilla: "L-FIN-G", ganador: "CAB,B" }] }).ok, "Balú ajusta");
  assert.equal(s.get("").asignacion["L-FIN-G"], "CAB,B");
});

test("empates en el histórico: siempre se sabe quién pidió la casilla", () => {
  const s = crearServidor(GS);
  s.control("52", true, "tigre");
  s.post(G("B", "MOUT", ["L-MAN-G"]));
  s.post(G("E", "FTX", ["L-MAN-G"]));
  assert.ok(s.post({ accion: "finalizar", claveBalu: "tigre" }).ok);
  const h = s.get("", "52").historico;
  assert.equal(h.asignacion["L-MAN-G"], "EMPATE");
  assert.equal(h.pedidas["L-MAN-G"], "B, E");
});

test("desempate del mismo ciclo: rotación semanal B, C, E, CSS", () => {
  const hoy = new Date(Date.UTC(2026, 11, 28));
  assert.deepEqual(R.rotacion("53", hoy), ["B", "C", "E", "CSS"]);
  assert.deepEqual(R.rotacion("1", hoy), ["C", "E", "CSS", "B"]);
  assert.deepEqual(R.rotacion("2", hoy), ["E", "CSS", "B", "C"]);
  assert.deepEqual(R.rotacion("3", hoy), ["CSS", "B", "C", "E"]);
  assert.deepEqual(R.rotacion("4", hoy), ["B", "C", "E", "CSS"]);
  assert.deepEqual(R.rotacion("52", hoy), ["CSS", "B", "C", "E"]);
  assert.deepEqual(R.rotacion("4-10 ene", hoy), ["C", "E", "CSS", "B"]);
});

test("registro de desempates en la web: empatadas, regla, resultado e incidencia", () => {
  const s = crearServidor(GS);
  s.control("53", true);
  s.post(G("B", "TRAINING", ["L-MAN-G", "M-MAN-G"]));
  s.post(G("E", "TRAINING", ["L-MAN-G", "M-MAN-G"]));
  s.get("");
  s.post({ accion: "decidir", autor: "Balú", cambios: [{ casilla: "L-MAN-G", ganador: "B" }] });
  const r = s.post({ accion: "decidir", autor: "Balú", cambios: [{ casilla: "M-MAN-G", ganador: "E" }] });
  assert.match(r.registro[1].nota, /^Desempate L-MAN-G: B \/ E · rotación B › C › E › CSS → B · según la regla$/);
  assert.match(r.registro[0].nota, /M-MAN-G: B \/ E · rotación .* → E · distinto de la regla \(tocaba B\)/);
});
