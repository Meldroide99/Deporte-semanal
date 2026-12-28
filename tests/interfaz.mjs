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

async function pagina(ruta = "") {
  const ctx = await navegador.newContext({ ...devices["iPhone 13"] });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errores.push(e.message));
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  await p.route("**/config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: `window.API_URL=${JSON.stringify(API)};` }));
  await p.route(API + "**", async (r) => {
    const q = r.request();
    // La Hoja lee los datos al recibir la petición; la respuesta llega después (Hoja lenta)
    const cuerpo = q.method() === "POST" ? gs.post(q.postData()) : gs.getQuery(Object.fromEntries(new URL(q.url()).searchParams));
    if (q.method() === "GET" && retraso) await new Promise((ok) => setTimeout(ok, retraso));
    await r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(cuerpo) });
  });
  await p.goto(BASE + (ruta ? "#" + ruta : ""));
  actual = p;
  return p;
}
let retraso = 0;
let actual = null;
/** Pulsa Guardar si hay cambios pendientes y devuelve lo que tiene la Hoja. */
const hojaYa = async (pg = actual) => {
  if (pg && await pg.locator("#guardar:not([disabled])").count()) { await pg.click("#guardar"); await pg.locator("#guardar[disabled]").waitFor(); }
  await new Promise((r) => setTimeout(r, 150));
  return gs.get("").asignacion;
};
const cerrarB = async (p) => { await p.mouse.click(4, 400); await p.locator("#bocadillo").waitFor({ state: "hidden" }); };
const pulsada = (p, sel) => p.locator(sel).getAttribute("aria-pressed");

const dia = async () => {};
const v = (id) => '#rejilla [data-id="' + id + '"]';
const cuenta = (p, d) => p.locator("#rejilla .dia").nth("LMXJVS".indexOf(d)).locator(".cuenta").textContent();

try {
  // 1. Compañía B pide con ciclo, en la rejilla de la semana
  let p = await pagina();
  await p.locator("#inicio-plazo", { hasText: "Plazo abierto" }).waitFor();
  assert.deepEqual(await p.$$eval(".opcion .op-txt", (l) => l.map((x) => x.textContent)), ["Petición semanal", "Semana actual", "Histórico"]);
  assert.ok(await p.locator("#cabecera").isHidden(), "la portada es solo fondo y opciones");
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".inicio-titulo")).fontFamily.split(",")[0]), '"Cormorant Garamond"');
  assert.ok(await p.evaluate(() => document.fonts.check('300 40px "Cormorant Garamond"') && document.fonts.check('16px "Manrope"')), "fuentes cargadas");
  await p.screenshot({ path: "/tmp/web-portada.png" });
  ok("portada: fondo, título en Cormorant y tres opciones grandes");
  await p.getByRole("link", { name: /Petición semanal/ }).click();
  await p.locator("#plazo", { hasText: "Plazo abierto" }).waitFor();
  const banderas = await p.$$eval("#cias img", (l) => l.map((i) => i.complete && i.naturalWidth > 0));
  assert.deepEqual(banderas, [true, true, true, true], "4 banderas: B, C, E y CSS");
  assert.equal(await p.getByRole("button", { name: "Compañía A", exact: true }).count(), 0, "A no pide");
  assert.equal(await p.getByRole("button", { name: "CAB" }).count(), 0, "CAB no pide");
  await p.getByRole("button", { name: "Compañía B", exact: true }).click();
  assert.ok(await p.locator("#bloque-ciclo").isVisible());
  assert.ok(await p.locator("#enviar").isDisabled(), "sin ciclo no envía");
  await p.getByRole("button", { name: "Training" }).click();
  await dia(p, "Lunes");
  assert.deepEqual(await p.$$eval("#rejilla .ins", (l) => l.slice(0, 3).map((x) => x.textContent)), ["Gym", "Cardio", "Granero"]);
  assert.equal(await p.locator("#rejilla .celda.pedible").count(), 52, "40 casillas libres + 12 fijas para compartir");
  // Fija de CAB: se pide para compartirla, y se puede quitar
  const fijaB = p.locator('#rejilla [data-id="L-FIN-G"]');
  await fijaB.click();
  assert.equal(await fijaB.getAttribute("aria-pressed"), "true", "la fija de CAB se puede pedir");
  assert.equal(await fijaB.locator("img.bandera").count() >= 1 && await fijaB.locator(".nom, .unidad, img").count() >= 2, true, "se ve CAB y la bandera");
  await fijaB.screenshot({ path: "/tmp/fija-pedida.png" }).catch(() => {});
  await fijaB.click();
  assert.equal(await fijaB.getAttribute("aria-pressed"), "false");
  assert.equal(await p.locator("#rejilla .celda.libre").count(), 2, "sábado tarde: Gym y Cardio libres; Granero, ART");
  // Altura proporcional: mañana (2 h) mide 4/3 de la tarde (1,5 h)
  const hMan = await p.locator(v("L-MAN-G")).evaluate((e) => e.getBoundingClientRect().height);
  const hTar = await p.locator(v("L-TAR-C")).evaluate((e) => e.getBoundingClientRect().height);
  assert.ok(Math.abs(hMan / hTar - 4 / 3) < 0.03, "proporción " + hMan + "/" + hTar);
  assert.equal(await p.locator("#rejilla .celda.fija.CAB").count(), 6);
  assert.equal(await p.locator("#rejilla .celda.fija.ART").count(), 6, "ART: 5 tardes + sábado en el Granero");
  ok("toda la semana a la vista; una fila por instalación en cada ventana; altura proporcional");
  await p.click(v("L-MAN-G"));
  await p.click(v("L-MAN-C"));
  await p.click(v("L-FIN-N"));
  assert.equal(await cuenta(p, "L"), "3/3");
  await p.click(v("L-TAR-C"));
  await p.getByText("Máximo 3 al día").waitFor();
  assert.equal(await pulsada(p, v("L-TAR-C")), "false", "la cuarta no entra");
  await p.click(v("L-SIN"));
  assert.equal(await pulsada(p, v("L-SIN")), "true", "Sin instalación no cuenta");
  await dia(p, "Martes");
  await p.click(v("M-TAR-G"));
  await p.click("#enviar");
  await p.getByText("Petición enviada").waitFor();
  assert.deepEqual(gs.get("GT-B").peticion.ventanas, ["L-MAN-G", "L-MAN-C", "L-FIN-N", "L-SIN", "M-TAR-G"]);
  assert.equal(gs.get("GT-B").peticion.ciclo, "TRAINING");
  assert.equal(await p.locator("#mes").textContent(), "Diciembre 2026");
  assert.equal((await p.locator("#rejilla .dia").first().textContent()).replace(/\s+/g, ""), "L163/3", "día, número y contador");
  ok("B pide 3 casillas el lunes (tope), «Sin instalación» y 1 el martes");

  // 1b. Hoja lenta: lo que marca mientras carga no se borra
  retraso = 2500;
  await p.getByRole("button", { name: "Compañía C", exact: true }).click();
  await p.getByRole("button", { name: "LFX" }).click();
  await p.click(v("X-MAN-G"));
  await p.waitForTimeout(3200);
  assert.equal(await pulsada(p, v("X-MAN-G")), "true", "la casilla sigue marcada tras la respuesta lenta");
  assert.equal(await p.locator("#ciclos [aria-pressed=true]").textContent(), "LFX");
  await p.getByRole("button", { name: "Compañía B", exact: true }).click();
  await p.waitForTimeout(3000);
  assert.equal(await pulsada(p, v("M-TAR-G")), "true", "al volver a B se carga su petición");
  retraso = 0;
  ok("con la Hoja lenta, lo marcado no se borra");

  // 2. Sin desplazamiento horizontal en móvil
  const ancho = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(ancho[0] <= ancho[1], "desborde horizontal " + ancho);
  ok("sin desplazamiento horizontal en iPhone 13 (" + ancho[1] + " px)");

  // 3. La E llega a 4 al día
  await p.getByRole("button", { name: "Compañía E", exact: true }).click();
  await p.getByRole("button", { name: "FTX" }).click();
  await dia(p, "Lunes");
  for (const id of ["L-MAN-G", "L-MAN-N", "L-FIN-C", "L-TAR-N"]) await p.click(v(id));
  assert.equal(await cuenta(p, "L"), "4/4");
  await p.click("#enviar");
  await p.getByText("Petición enviada").waitFor();
  assert.equal(gs.get("GT-E").peticion.ventanas.length, 4);
  ok("la E pide 4 casillas el mismo día");

  // 4. Al volver, recupera compañía y petición; modifica; borrar y deshacer
  await p.reload();
  await p.getByText("Enviada").waitFor();
  await dia(p, "Lunes");
  assert.equal(await pulsada(p, v("L-TAR-N")), "true");
  await p.click(v("L-TAR-N"));
  await p.getByRole("button", { name: "Guardar cambios" }).click();
  await p.getByText("Cambios guardados").waitFor();
  assert.equal(gs.get("GT-E").peticion.ventanas.length, 3);
  await p.click("#borrar");
  await p.getByText("Borrada").waitFor();
  assert.equal(gs.get("GT-E").peticion, null);
  await p.getByRole("button", { name: "Deshacer" }).click();
  await p.getByText("Recuperada").waitFor();
  assert.equal(gs.get("GT-E").peticion.ventanas.length, 3);
  assert.equal(gs.filas("Peticiones").length, 2);
  ok("recarga, modificar, borrar y deshacer");
  await p.screenshot({ path: "/tmp/web-abierta.png", fullPage: true });

  // 5. Plazo cerrado: solo lectura y asignación con ciclo
  gs.control("16-22 dic", false, "tigre");
  gs.editar("Control", 2, 2, false);
  p = await pagina("semana");
  await p.locator("#plazo", { hasText: "Plazo cerrado" }).waitFor();
  await p.locator("#bloque-asig").waitFor();
  assert.ok(await p.locator("#bloque-unidad").isHidden(), "semana actual: solo la asignación");
  assert.ok(await p.locator("#barra").isHidden());
  const lunes = p.locator("#asig");
  assert.ok(await p.locator('#asig [data-id="S-MAN-G"]').isVisible(), "toda la semana a la vez");
  assert.equal(await lunes.locator('[data-id="L-MAN-C"] .ciclo').textContent(), "Training", "ciclo en pequeño");
  assert.equal(await lunes.locator('[data-id="L-MAN-G"]').getAttribute("class"), "celda empate info");
  assert.equal(await lunes.locator('[data-id="L-MAN-G"] img').count(), 2, "banderas de B y E en el empate");
  assert.deepEqual(await lunes.locator('[data-id="L-MAN-G"] .nom').allTextContents(), ["B", "E"], "nombres de B y E en el empate");
  assert.ok(await lunes.locator('[data-id="L-MAN-G"] .nom').first().isVisible(), "el nombre se ve en el móvil");
  assert.equal((await lunes.locator(".sin-res").first().textContent()).replace(/\s+/g, ""), "BTraining");
  ok("asignación: empate en amarillo, ciclo junto a la compañía y «Sin instalación» al pie");

  // 6. Balú decide el empate y da una casilla libre a quien no tenía instalación
  // Sin «Editar» no se cambia nada: tocar solo muestra quién hay (B y E piden la misma)
  await lunes.locator('[data-id="L-MAN-G"]').click();
  await p.locator("#bocadillo .b-unidad").first().waitFor();
  assert.equal(await p.locator("#bocadillo .b-unidad").count(), 2, "salen las dos candidatas");
  assert.match(await p.locator("#bocadillo").textContent(), /Pendiente.*Compañía B.*Compañía E/);
  assert.equal(await p.getByRole("button", { name: /^Dar a/ }).count(), 0, "sin «Editar» no se toca nada");
  await cerrarB(p);
  await p.click("#editar");
  assert.equal(await p.locator("#autor option").count(), 10, "desplegable: elige, A, B, C, D, E, CSS, CAB, ART, Balú");
  await p.selectOption("#autor", "B"); // una sola vez: qué unidad edita
  await p.getByRole("button", { name: "Entrar" }).click();
  await p.locator("#asig.editando").waitFor(); // editar no pide contraseña
  assert.equal(await p.locator("#editar").textContent(), "Salir");
  assert.equal(await p.locator("#bandeja #final").count(), 0, "Final no está en la bandeja");
  await lunes.locator('[data-id="L-MAN-G"]').click();
  await p.locator("#bocadillo.visible").waitFor();
  await p.getByRole("button", { name: "Dar a E" }).click();
  await p.getByText("Añadida E").waitFor();
  await cerrarB(p);
  assert.equal((await hojaYa())["L-MAN-G"], "E");
  const libre = p.locator('#asig [data-id="L-TAR-C"]');
  assert.equal(await libre.locator(".mas").count(), 1, "casilla libre con «+»");
  await libre.click();
  await p.getByRole("button", { name: "Dar a B" }).click();
  await p.getByText("Añadida B").waitFor();
  await cerrarB(p);
  assert.equal((await hojaYa())["L-TAR-C"], "B");
  ok("Balú decide el empate y asigna una casilla libre a «Sin instalación»");

  // 6b. Modo editar: Balú da una casilla vacía, la mueve y la deja libre
  await p.click('#asig [data-id="M-MAN-N"]');
  await p.getByRole("button", { name: "Dar a CSS" }).click();
  await p.getByText("Añadida CSS").waitFor();
  await cerrarB(p);
  assert.equal((await hojaYa())["M-MAN-N"], "CSS");
  await p.click('#asig [data-id="M-MAN-N"]');
  await p.getByRole("button", { name: "Mover ficha" }).click();
  await p.locator('#asig [data-id="M-MAN-N"].moviendo').waitFor();
  await p.click('#asig [data-id="X-FIN-G"]');
  await p.getByText(/^Movida a/).waitFor();
  let a = await hojaYa();
  assert.deepEqual([a["M-MAN-N"], a["X-FIN-G"]], ["", "CSS"]);
  await p.click('#asig [data-id="L-MAN-C"]');
  assert.equal(await p.locator("#bocadillo .b-nota").textContent(), "Pedida por B");
  await p.getByRole("button", { name: "Dejar libre" }).click();
  await p.getByText("Uso libre").first().waitFor();
  assert.equal((await hojaYa())["L-MAN-C"], "");
  await p.click('#asig [data-id="L-MAN-C"]');
  assert.equal(await p.getByRole("button", { name: /autom/i }).count(), 0, "sin botón Automático");
  await p.getByRole("button", { name: "Dar a B" }).click();
  await p.locator('#asig [data-id="L-MAN-C"].gt').waitFor();
  await cerrarB(p);
  assert.equal((await hojaYa())["L-MAN-C"], "B");
  await p.click("#editar");
  assert.equal(await p.locator('#asig [data-id="M-MAN-G"]').isDisabled(), true, "fuera de edición, la casilla no se toca");
  ok("modo editar: dar casilla vacía, mover ficha y dejar libre; sin botón Automático");

  // 6c. Edición directa: × para quitar, arrastrar fichas (también fijas), añadir desde la bandeja, pincel y Deshacer
  await p.click("#editar");
  await p.locator("#asig.editando").waitFor();
  assert.ok(await p.locator("#bandeja").isVisible(), "bandeja de unidades al editar");
  assert.equal(await p.locator("#bandeja .ficha").count(), 8, "A, B, C, D, E, CSS, CAB y ART");
  const centro = async (sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const arrastrar = async (de, a) => {
    if (de.startsWith("#bandeja")) await p.evaluate((y) => document.querySelector(y).scrollIntoView({ block: "center" }), a);
    else await p.evaluate(([x, y]) => { const r1 = document.querySelector(x).getBoundingClientRect(), r2 = document.querySelector(y).getBoundingClientRect(); scrollBy(0, (r1.top + r2.bottom) / 2 - innerHeight / 2 - 40); }, [de, a]);
    const [x0, y0] = await centro(de), [x1, y1] = await centro(a);
    await p.mouse.move(x0, y0); await p.mouse.down();
    await p.mouse.move(x0 + 10, y0 + 10, { steps: 3 }); await p.mouse.move(x1, y1, { steps: 8 });
    await new Promise((r) => setTimeout(r, 120));
    const [x2, y2] = await centro(a); // por si la página se desplazó al pasar por los bordes
    await p.mouse.move(x2, y2, { steps: 2 });
    await p.mouse.up();
  };
  await p.locator('#asig [data-id="X-FIN-G"] .quitar').click();
  await p.locator('#asig [data-id="X-FIN-G"].vacia').waitFor();
  await p.waitForFunction(() => true);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await hojaYa())["X-FIN-G"], "", "× quita la ficha");
  await arrastrar('#asig [data-id="L-FIN-G"]', '#asig [data-id="S-TAR-C"]');
  await p.locator('#asig [data-id="S-TAR-C"].fija.CAB').waitFor();
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual([(await hojaYa())["L-FIN-G"], (await hojaYa())["S-TAR-C"]], ["", "CAB"], "arrastrar la fija de CAB al sábado tarde");
  {
    // Desde la bandeja hasta una casilla fuera de la pantalla: la página baja sola
    await p.evaluate(() => scrollTo(0, 0));
    const [x0, y0] = await centro('#bandeja [aria-label="Poner D"]');
    await p.mouse.move(x0, y0); await p.mouse.down();
    await p.mouse.move(x0 + 10, y0 + 40, { steps: 3 });
    const vp = p.viewportSize();
    const antes = await p.evaluate(() => scrollY);
    for (let k = 0; k < 40 && !(await p.locator('#asig [data-id="J-TAR-N"]').evaluate((e) => e.getBoundingClientRect().bottom < innerHeight - 70)); k++) {
      await p.mouse.move(x0 + 10, vp.height - 8 - (k % 2)); await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(await p.evaluate(() => scrollY) > antes, "la página baja sola al arrastrar al borde");
    await p.mouse.move(x0 + 10, vp.height / 2, { steps: 2 }); await new Promise((r) => setTimeout(r, 100));
    const [x1, y1] = await centro('#asig [data-id="J-TAR-N"]');
    await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up();
  }
  await p.locator('#asig [data-id="J-TAR-N"].gt').waitFor();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(gs.get("").asignacion["J-TAR-N"] || "", "", "sin Guardar, la Hoja aún no cambia");
  await p.getByRole("button", { name: "Deshacer" }).click();
  await p.locator('#asig [data-id="J-TAR-N"].vacia').waitFor();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await hojaYa())["J-TAR-N"], "", "Deshacer");
  await p.click('#bandeja [aria-label="Poner A"]');
  await p.click('#asig [data-id="V-MAN-G"]');
  await p.click('#asig [data-id="V-MAN-C"]');
  await p.locator('#asig [data-id="V-MAN-C"].gt').waitFor();
  await p.click('#bandeja [aria-label="Poner A"]');
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual([(await hojaYa())["V-MAN-G"], (await hojaYa())["V-MAN-C"]], ["A", "A"], "pincel: tocar casillas para poner A");
  // Arrastre con el dedo (pantalla táctil)
  const cdp = await p.context().newCDPSession(p);
  const toque = async (tipo, x, y) => cdp.send("Input.dispatchTouchEvent", { type: tipo, touchPoints: tipo === "touchEnd" ? [] : [{ x, y }] });
  {
    await p.evaluate(() => document.querySelector('#asig [data-id="V-MAN-G"]').scrollIntoView({ block: "center" }));
    const [x0, y0] = await centro('#asig [data-id="V-MAN-G"]'), [x1, y1] = await centro('#asig [data-id="V-FIN-N"]');
    await toque("touchStart", x0, y0);
    for (let k = 1; k <= 10; k++) await toque("touchMove", x0 + (x1 - x0) * k / 10, y0 + (y1 - y0) * k / 10);
    await toque("touchEnd");
  }
  await p.locator('#asig [data-id="V-FIN-N"].gt').waitFor();
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual([(await hojaYa())["V-MAN-G"], (await hojaYa())["V-FIN-N"]], ["", "A"], "arrastrar con el dedo");
  // Varias unidades en la misma casilla y fila «Sin instalación» editable
  await arrastrar('#bandeja [aria-label="Poner B"]', '#asig [data-id="V-FIN-N"]');
  await p.locator('#asig [data-id="V-FIN-N"].varias').waitFor();
  assert.equal(await p.locator('#asig [data-id="V-FIN-N"] .mini.u-B .ciclo').textContent(), "Training", "ciclo de cada unidad dentro de la casilla");
  assert.equal((await hojaYa())["V-FIN-N"], "A,B", "soltar sobre una ocupada añade");
  await p.click('#asig [data-id="V-FIN-N"]');
  await p.getByRole("button", { name: "Dar a CAB" }).click();
  await p.getByText("Añadida CAB").waitFor();
  await p.locator("#bocadillo.visible").waitFor({ timeout: 2000 }); // el menú sigue abierto para marcar varias
  await p.getByRole("button", { name: "Dar a A", exact: true }).click();
  await p.getByText("Quitada A").waitFor();
  await cerrarB(p);
  assert.equal((await hojaYa())["V-FIN-N"], "B,CAB");
  await p.evaluate(() => document.querySelector('#asig [data-id="V-SIN"]').scrollIntoView({ block: "center" }));
  await arrastrar('#asig [data-id="V-FIN-N"] .mini.u-CAB', '#asig [data-id="V-SIN"]');
  await p.locator('#asig [data-id="V-SIN"] .escudo').waitFor();
  a = await hojaYa();
  assert.deepEqual([a["V-FIN-N"], a["SIN-V"]], ["B", "CAB"], "sacar una de varias y meterla en «Sin instalación»");
  await arrastrar('#asig [data-id="L-SIN"] .sin-cia', '#asig [data-id="L-FIN-G"]');
  await p.locator('#asig [data-id="L-FIN-G"].gt').waitFor();
  a = await hojaYa();
  assert.equal(a["SIN-L"], "", "sacar de «Sin instalación»");
  await p.screenshot({ path: "/tmp/web-editar.png", fullPage: true });
  await p.click("#editar");
  assert.ok(await p.locator("#bandeja").isHidden());
  ok("edición directa: ×, arrastrar (también fijas y con el dedo), bandeja, pincel y Deshacer");

  // 6d. Hoja lenta: una respuesta vieja que llega mientras Balú edita no borra lo editado
  {
    const q = await pagina("semana");
    await q.evaluate(() => { localStorage.setItem("deporte-unidad", JSON.stringify({ unidad: "GT", cia: "B", ciclo: "TRAINING" })); localStorage.setItem("deporte-autor", "Balú"); });
    retraso = 2500;
    await q.reload();
    await q.locator("#editar:not([hidden])").waitFor();
    await q.click("#editar");
    await q.locator("#asig.editando").waitFor();
    await q.click('#bandeja [aria-label="Poner E"]');
    await q.click('#asig [data-id="S-MAN-G"]');
    await q.click('#asig [data-id="S-MAN-C"]');
    await new Promise((r) => setTimeout(r, 4000)); // llega la respuesta lenta, pedida antes de editar
    retraso = 0;
    assert.equal(await q.locator('#asig [data-id="S-MAN-G"].gt').count(), 1, "lo editado sigue en pantalla");
    assert.equal(await q.locator('#asig [data-id="S-MAN-C"].gt').count(), 1, "lo editado sigue en pantalla");
    const h = await hojaYa(q);
    assert.deepEqual([h["S-MAN-G"], h["S-MAN-C"]], ["E", "E"], "y está guardado");
    await q.close();
  }
  ok("con la Hoja lenta, editar no se resetea");

  // 6e. Empate al editar (dos compañías piden la misma casilla), Guardar y Final
  gs.editar("Control", 2, 2, true);
  gs.post({ accion: "guardar", unidad: "GT", cia: "C", ciclo: "LFX", ventanas: ["S-FIN-G"] });
  gs.post({ accion: "guardar", unidad: "GT", cia: "E", ciclo: "MOUT", ventanas: ["S-FIN-G"] });
  gs.editar("Control", 2, 2, false);
  assert.equal(gs.get("").asignacion["S-FIN-G"], "EMPATE");
  {
    const q = await pagina("semana");
    await q.evaluate(() => localStorage.setItem("deporte-autor", "Balú"));
    await q.locator("#editar:not([hidden])").waitFor();
    await q.click("#editar");
    const emp = q.locator('#asig [data-id="S-FIN-G"]');
    await emp.scrollIntoViewIfNeeded();
    assert.ok(await q.locator("#prioridades").isVisible(), "prioridades bajo la bandeja al editar");
    assert.match(await q.locator("#prioridades").textContent(), /Mañana.*Training›FTX›MOUT›LFX›Support/);
    await q.evaluate(() => scrollTo(0, 0));
    { const bx = await q.locator("#prioridades").boundingBox(); await q.screenshot({ path: "/tmp/prioridades.png", clip: { x: 0, y: bx.y - 150, width: 390, height: bx.height + 170 } }); }
    assert.equal(await emp.locator(".mas").count(), 0, "sin «+» encima de las banderas del empate");
    assert.deepEqual(await emp.locator(".mini .ciclo").allTextContents(), ["MOUT", "LFX"], "cada candidata con su ciclo");
    const bb = await emp.boundingBox();
    await emp.click();
    assert.equal(await q.locator("#bocadillo .chip.pidio").count(), 2, "el menú marca a las dos que la pidieron");
    assert.match(await q.locator("#bocadillo .b-prioridad").textContent(), /^Misma prioridad \((C, E|E, C)\): decides tú$/, "final de mañana: solo Support va primero; LFX y MOUT empatan");
    await q.getByRole("button", { name: "Dar a C", exact: true }).click();
    await cerrarB(q);
    await q.locator('#asig [data-id="S-FIN-G"].gt').waitFor();
    assert.equal((await hojaYa(q))["S-FIN-G"], "C", "Balú decide el empate");
    await q.close();
  }
  {
    const q = await pagina("semana");
    await q.evaluate(() => localStorage.setItem("deporte-autor", "Balú"));
    await q.locator("#editar:not([hidden])").waitFor();
    await q.click("#editar");
    await q.locator("#asig.editando").waitFor();
    assert.equal(await q.locator("#guardar").textContent(), "Guardado");
    await q.click('#bandeja [aria-label="Poner C"]');
    await q.click('#asig [data-id="J-MAN-G"]');
    await q.click('#asig [data-id="J-MAN-C"]');
    assert.equal(await q.locator("#guardar").textContent(), "Guardar · 2", "contador de cambios sin guardar");
    assert.equal(gs.get("").asignacion["J-MAN-G"] || "", "", "sin Guardar, la Hoja no cambia");
    await q.reload();
    await q.locator('#asig [data-id="J-MAN-G"].gt').waitFor(); // recargar no pierde el borrador
    await q.locator("#t-asig .provisional", { hasText: "Cambios sin guardar" }).waitFor();
    await q.click("#editar");
    await q.locator("#asig.editando").waitFor();
    await q.click("#guardar");
    await q.locator("#guardar[disabled]", { hasText: "Guardado" }).waitFor();
    assert.deepEqual([gs.get("").asignacion["J-MAN-G"], gs.get("").asignacion["J-MAN-C"]], ["C", "C"], "Guardar manda todo");
    await q.click('#asig [data-id="J-MAN-N"]');
    await q.getByRole("button", { name: "Dar a CSS" }).click();
    await cerrarB(q);
    await q.locator("#registro:not([hidden])").waitFor();
    assert.match(await q.locator("#registro summary").textContent(), /^Cambios \(\d+\)$/);
    assert.match(await q.locator("#registro-lista").textContent(), /· B/);
    await q.setViewportSize({ width: 1280, height: 900 });
    await q.waitForTimeout(400); await q.screenshot({ path: "/tmp/registro-ancho.png", timeout: 8000 }).catch(() => {});
    await q.setViewportSize({ width: 390, height: 664 });
    await q.click("#final"); // arriba, junto al título de la semana
    await q.fill("#clave-final", "gato");
    await q.getByRole("button", { name: "Cerrar la semana" }).click();
    await q.getByText("Contraseña incorrecta").waitFor();
    assert.equal(gs.get("").definitiva, false, "sin la contraseña no se cierra");
    await q.fill("#clave-final", "tigre");
    await q.getByRole("button", { name: "Cerrar la semana" }).click();
    await q.getByText("Semana 16-22 dic cerrada · abierta la 23-29 dic").first().waitFor();
    assert.match(await q.locator("#t-asig").textContent(), /23-29 dic/, "el título muestra la semana nueva");
    const g = gs.get("");
    assert.deepEqual([g.semana, g.abierto, g.definitiva], ["23-29 dic", true, false], "Final abre la semana siguiente sola");
    const viejo = gs.get("", "16-22 dic").historico.asignacion;
    assert.equal(viejo["J-MAN-N"], "CSS", "Final guarda lo pendiente y archiva la semana cerrada");
    assert.equal(gs.ejecutar("leerRegistro_", "16-22 dic")[0].accion, "Final");
    assert.ok(await q.locator("#editar").isVisible(), "la semana nueva se puede editar");
    assert.ok(await q.locator("#registro").isHidden(), "la semana nueva empieza sin cambios");
    await q.close();
  }
  ok("Guardar con contador, borrador que sobrevive a recargar y Final que cierra la semana y abre la siguiente");

  // 7. Impresión: los 6 días a la vez
  await p.emulateMedia({ media: "print" });
  assert.ok(await p.locator("#bloque-ventanas").isHidden(), "al imprimir solo sale la asignación");
  assert.ok(await p.locator('#asig [data-id="S-MAN-G"]').isVisible(), "al imprimir salen todos los días");
  for (const c of await p.locator("#asig .celda.varias, #asig .celda.empate").all()) {
    assert.ok(await c.locator(".nom").count() >= 2 && await c.locator(".nom").first().isVisible(), "PDF: nombres de todas las unidades de la casilla");
  }
  assert.equal(await p.locator("#asig .rot", { hasText: "…" }).count(), 0, "nunca «…» a secas");
  await p.emulateMedia({ media: "screen" });
  await p.setViewportSize({ width: 1280, height: 900 });
  assert.ok(await p.locator('#asig [data-id="S-MAN-G"]').isVisible(), "pantalla ancha: toda la semana");
  await p.screenshot({ path: "/tmp/web-cerrada-ancha.png", fullPage: true });
  ok("PDF y pantalla ancha muestran la semana entera");

  // 8. Semana nueva: el resultado anterior sigue en el histórico
  gs.control("23-29 dic", true, "tigre");
  gs.post({ accion: "guardar", unidad: "GT", cia: "C", ciclo: "LFX", ventanas: ["X-MAN-G"] });
  gs.editar("Control", 2, 2, false);
  p = await pagina("semana");
  await p.locator('#asig [data-id="X-MAN-G"].gt').waitFor();
  await p.locator(".volver").click();
  await p.getByRole("link", { name: /Histórico/ }).click();
  await p.locator("#sel-semana").waitFor();
  assert.equal(await p.locator("#sel-semana option").count(), 2);
  await p.selectOption("#sel-semana", "16-22 dic");
  await p.locator('#asig [data-id="L-MAN-G"] img').waitFor();
  ok("histórico: selector entre semanas");

  // 8a. Sin editar, tocar una casilla dice qué unidades hay (Balú, 27-12-2026)
  await p.click('#asig [data-id="L-MAN-G"]');
  await p.locator("#bocadillo .b-unidad").first().waitFor();
  assert.match(await p.locator("#bocadillo").textContent(), /Lunes · Mañana · Gym.*(Compañía|Caballería|Artillería)/);
  await p.waitForTimeout(500); await p.screenshot({ path: "/tmp/ver-casilla.png" }).catch(() => {});
  await p.mouse.click(4, 400);
  await p.waitForTimeout(400);
  ok("sin editar, tocar una casilla muestra sus unidades");

  // 8b. Histórico editable (Balú, 21-12-2026): sin Final; Salir guarda en el Archivo
  assert.ok(await p.locator("#final").isHidden(), "en el histórico no hay Final");
  await p.click("#editar");
  if (await p.locator("#autor").isVisible().catch(() => false)) { await p.selectOption("#autor", "Balú"); await p.getByRole("button", { name: "Entrar" }).click(); }
  await p.locator("#asig.editando").waitFor();
  await p.click('#asig [data-id="V-TAR-G"]');
  await p.getByRole("button", { name: "Dar a CSS" }).click();
  await cerrarB(p);
  await p.click("#editar"); // Salir: guarda
  await p.getByText("Guardado").first().waitFor();
  assert.equal(gs.get("", "16-22 dic").historico.asignacion["V-TAR-G"], "CSS", "el cambio va al Archivo de esa semana");
  assert.notEqual(gs.get("").asignacion["V-TAR-G"], "CSS", "la semana en curso no cambia");
  await p.locator("#registro:not([hidden])").waitFor();
  assert.match(await p.locator("#registro-lista").textContent(), /Balú/);
  ok("histórico editable: el cambio se guarda en esa semana");

  // 9. Tema claro y modo prueba
  const ctxClaro = await navegador.newContext({ ...devices["iPhone 13"], colorScheme: "light" });
  const pc = await ctxClaro.newPage();
  pc.on("pageerror", (e) => errores.push(e.message));
  await pc.route("**/config.js*", (r) => r.fulfill({ contentType: "text/javascript", body: 'window.API_URL="";' }));
  await pc.goto(BASE + "#peticion");
  await pc.locator("#plazo", { hasText: "Modo prueba" }).waitFor();
  await pc.getByRole("button", { name: "Compañía CSS", exact: true }).click();
  await pc.getByRole("button", { name: "LFX" }).click();
  await pc.click('#rejilla [data-id="J-MAN-N"]');
  await pc.click("#enviar");
  await pc.getByText("Petición enviada").waitFor();
  await pc.screenshot({ path: "/tmp/web-clara.png", fullPage: true });
  ok("modo prueba (sin Google) funciona en tema claro");

  assert.deepEqual(errores, [], "errores en consola");
  ok("sin errores de consola");
} finally {
  await navegador.close();
  web.close();
}
