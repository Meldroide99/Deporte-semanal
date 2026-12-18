// Prueba de la web en un móvil simulado, con el servidor de Google simulado. Ejecutar: node tests/interfaz.mjs
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { crearServidor } from "./simulador-google.mjs";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const raiz = join(fileURLToPath(import.meta.url), "../..");
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const web = createServer((q, r) => {
  try {
    const ruta = join(raiz, q.url === "/" ? "index.html" : q.url.split("?")[0]);
    r.writeHead(200, { "content-type": tipos[extname(ruta)] || "text/plain" }).end(readFileSync(ruta));
  } catch { r.writeHead(404).end(); }
}).listen(0);
const BASE = "http://localhost:" + web.address().port + "/";
const API = "https://script.simulado/exec";

const gs = crearServidor(join(raiz, "apps-script/logica.js"));
gs.control("16-22 dic", true);

const navegador = await chromium.launch();
const errores = [];
const ok = (t) => console.log("ok -", t);

async function pagina() {
  const ctx = await navegador.newContext({ ...devices["iPhone 13"] });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errores.push(e.message));
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  await p.route("**/config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: `window.API_URL=${JSON.stringify(API)};` }));
  await p.route(API + "**", async (r) => {
    const q = r.request();
    const cuerpo = q.method() === "POST" ? gs.post(q.postData()) : gs.getQuery(Object.fromEntries(new URL(q.url()).searchParams));
    await r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(cuerpo) });
  });
  await p.goto(BASE);
  return p;
}
const pulsada = (p, sel) => p.locator(sel).getAttribute("aria-pressed");

try {
  // 1. Compañía A pide con ciclo
  let p = await pagina();
  await p.getByText("Plazo abierto").waitFor();
  const banderas = await p.$$eval("#cias img", (l) => l.map((i) => i.complete && i.naturalWidth > 0));
  assert.deepEqual(banderas, [true, true, true, true, true, true], "banderas cargadas");
  await p.getByRole("button", { name: "Compañía A", exact: true }).click();
  assert.ok(await p.locator("#bloque-ciclo").isVisible());
  assert.ok(await p.locator("#enviar").isDisabled(), "sin ciclo no envía");
  await p.getByRole("button", { name: "Training" }).click();
  await p.click('#rejilla [data-id="L-MAN"]');
  await p.click('#rejilla [data-id="L-FIN"]');
  await p.click('#rejilla [data-id="M-TAR"]');
  assert.equal(await p.locator('#rejilla [data-id="L-FIN"] .orden').textContent(), "2ª");
  assert.equal(await p.locator('#rejilla [data-id="S-TAR"]').isDisabled(), true);
  await p.click("#enviar");
  await p.getByText("Petición enviada").waitFor();
  assert.deepEqual(gs.get("GT-A").peticion.ventanas, ["L-MAN", "L-FIN", "M-TAR"]);
  assert.equal(gs.get("GT-A").peticion.ciclo, "TRAINING");
  assert.equal(await p.locator("#mes").textContent(), "Diciembre 2026");
  assert.equal((await p.locator("#rejilla .dia").first().textContent()).replace(/\s+/g, " "), "L 16");
  ok("mes arriba y número junto a cada día");
  ok("6 banderas cargadas; GT-A envía 3 ventanas con ciclo y marca la 2ª del lunes");

  // 2. Sin horizontal scroll en móvil
  const ancho = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(ancho[0] <= ancho[1], "desborde horizontal " + ancho);
  ok("sin desplazamiento horizontal en iPhone 13 (" + ancho[1] + " px)");

  // 3. Al volver, recupera unidad y petición; modifica
  await p.reload();
  await p.getByText("Enviada").waitFor();
  assert.equal(await pulsada(p, '#rejilla [data-id="M-TAR"]'), "true");
  await p.click('#rejilla [data-id="M-TAR"]');
  await p.getByRole("button", { name: "Guardar cambios" }).click();
  await p.getByText("Cambios guardados").waitFor();
  assert.deepEqual(gs.get("GT-A").peticion.ventanas, ["L-MAN", "L-FIN"]);
  assert.equal(gs.filas("Peticiones").length, 1);
  ok("recarga recupera la petición y la modifica sin duplicar");

  // 4. Borrar y deshacer
  await p.click("#borrar");
  await p.getByText("Borrada").waitFor();
  assert.equal(gs.get("GT-A").peticion, null);
  await p.getByRole("button", { name: "Deshacer" }).click();
  await p.getByText("Recuperada").waitFor();
  assert.deepEqual(gs.get("GT-A").peticion.ventanas, ["L-MAN", "L-FIN"]);
  ok("borrar y deshacer");

  // 5. CAB no puede pedir mañanas
  await p.getByRole("button", { name: "CAB" }).click();
  assert.ok(await p.locator("#bloque-ciclo").isHidden());
  assert.equal(await p.locator('#rejilla [data-id="L-MAN"]').isDisabled(), true);
  await p.click('#rejilla [data-id="X-FIN"]');
  await p.click("#enviar");
  await p.getByText("Petición enviada").waitFor();
  assert.deepEqual(gs.get("CAB").peticion.ventanas, ["X-FIN"]);
  ok("CAB pide un lote; mañanas bloqueadas");
  await p.screenshot({ path: "/tmp/web-abierta.png" });

  // 6. Plazo cerrado: solo lectura y asignación visible
  gs.control("16-22 dic", false);
  gs.editar("Control", 2, 2, false);
  p = await pagina();
  await p.getByText("Plazo cerrado").waitFor();
  await p.getByRole("button", { name: "CAB" }).click();
  await p.locator('#rejilla [data-id="X-FIN"][aria-pressed="true"]').waitFor();
  assert.ok(await p.locator("#barra").isHidden());
  assert.equal(await pulsada(p, '#rejilla [data-id="X-FIN"]'), "true");
  assert.equal(await p.locator('#rejilla [data-id="J-FIN"]').isDisabled(), true);
  ok("plazo cerrado: se ve la petición y no se puede cambiar");
  await p.locator("#bloque-asig").waitFor();
  assert.ok(await p.locator('#asig .mia').count() >= 6, "CAB ve sus casillas (fijas y lote)");
  assert.ok(await p.locator('#asig [aria-label^="Lunes, mañana"] img').count(), "bandera de A en lunes mañana");
  assert.equal(await p.locator('#asig [aria-label^="Viernes, mañana"]').textContent(), "Libre");
  await p.emulateMedia({ media: "print" });
  assert.ok(await p.locator("#bloque-ventanas").isHidden(), "al imprimir solo sale la asignación");
  assert.ok(await p.locator("#asig").isVisible());
  await p.emulateMedia({ media: "screen" });
  ok("asignación visible tras cerrar: casillas propias marcadas, banderas y uso libre");

  // 6b. Semana nueva: el resultado anterior sigue en el histórico
  gs.control("23-29 dic", true);
  await p.reload();
  await p.getByText("Plazo abierto").waitFor();
  await p.locator("#bloque-asig").waitFor();
  assert.equal(await p.locator("#t-asig").textContent(), "Asignación · semana 16-22 dic");
  await p.locator('#asig [aria-label^="Lunes, mañana"] img').waitFor({ timeout: 5000 });
  gs.post({ accion: "guardar", unidad: "ART", ventanas: ["L-FIN"] });
  gs.editar("Control", 2, 2, false);
  await p.reload();
  await p.locator("#sel-semana").waitFor();
  assert.equal(await p.locator("#sel-semana option").count(), 2);
  await p.selectOption("#sel-semana", "16-22 dic");
  await p.locator('#asig [aria-label^="Lunes, mañana"] img').waitFor();
  await p.selectOption("#sel-semana", "23-29 dic");
  await p.waitForFunction(() => !document.querySelector('#asig [aria-label^="Lunes, mañana"] img'));
  ok("histórico: semana anterior visible y selector entre semanas");
  await p.screenshot({ path: "/tmp/web-cerrada.png" });

  // 6c. Empate: Balú decide desde el bocadillo con su clave
  gs.control("30 dic", true, "tigre");
  gs.post({ accion: "guardar", unidad: "GT", cia: "A", ciclo: "MOUT", ventanas: ["L-MAN"] });
  gs.post({ accion: "guardar", unidad: "GT", cia: "D", ciclo: "MOUT", ventanas: ["L-MAN"] });
  gs.editar("Control", 2, 2, false);
  await p.reload();
  const amarilla = p.locator('#asig .r.empate.decidible');
  await amarilla.waitFor();
  await amarilla.click();
  await p.locator("#bocadillo.visible").waitFor();
  await p.getByRole("button", { name: "Dar a D" }).click();
  await p.getByText("Falta la clave").waitFor();
  await p.fill("#clave-balu", "gato");
  await p.getByRole("button", { name: "Dar a D" }).click();
  await p.getByText("Clave incorrecta").waitFor();
  assert.equal(gs.get("").asignacion["L-MAN"], "EMPATE");
  await amarilla.click();
  await p.fill("#clave-balu", "tigre");
  await p.getByRole("button", { name: "Dar a D" }).click();
  await p.getByText("Asignada a D").waitFor();
  assert.equal(gs.get("").asignacion["L-MAN"], "D");
  assert.ok(await p.locator('#asig [aria-label^="Lunes, mañana"] img').count(), "bandera de D tras decidir");
  await p.locator("#bocadillo").waitFor({ state: "hidden" });
  ok("empate: bocadillo, clave incorrecta rechazada, Balú decide y se ve al instante");

  // 7. Tema claro
  const ctxClaro = await navegador.newContext({ ...devices["iPhone 13"], colorScheme: "light" });
  const pc = await ctxClaro.newPage();
  pc.on("pageerror", (e) => errores.push(e.message));
  await pc.route("**/config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.API_URL="";' }));
  await pc.goto(BASE);
  await pc.getByText("Modo prueba").waitFor();
  await pc.getByRole("button", { name: "ART" }).click();
  await pc.click('#rejilla [data-id="L-FIN"]');
  await pc.click("#enviar");
  await pc.getByText("Petición enviada").waitFor();
  ok("modo prueba (sin Google) funciona en tema claro");
  await pc.screenshot({ path: "/tmp/web-clara.png" });

  assert.deepEqual(errores, [], "errores en consola");
  ok("sin errores de consola");
} finally {
  await navegador.close();
  web.close();
}
