// Une reglas.js y apps-script/servidor.js en apps-script/logica.js.
// La Hoja la descarga sola con apps-script/Cargador.gs (no hace falta pegarla).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
export function generar() {
  const cab = "/* ARCHIVO GENERADO por herramientas/generar-gs.mjs. No editar a mano. Lo carga apps-script/Cargador.gs. */\n\n";
  return cab + readFileSync(join(raiz, "reglas.js"), "utf8") + "\n" + readFileSync(join(raiz, "apps-script/servidor.js"), "utf8");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(raiz, "apps-script/logica.js"), generar());
  console.log("apps-script/logica.js generado");
}
