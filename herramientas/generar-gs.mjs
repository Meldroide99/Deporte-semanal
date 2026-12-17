// Une reglas.js y apps-script/servidor.js en apps-script/Codigo.gs (el único archivo que se pega en Google).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
export function generar() {
  const cab = "/* ARCHIVO GENERADO por herramientas/generar-gs.mjs. No editar a mano: copiar entero en Apps Script. */\n\n";
  return cab + readFileSync(join(raiz, "reglas.js"), "utf8") + "\n" + readFileSync(join(raiz, "apps-script/servidor.js"), "utf8");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(raiz, "apps-script/Codigo.gs"), generar());
  console.log("apps-script/Codigo.gs generado");
}
