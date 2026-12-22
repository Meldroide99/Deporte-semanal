// Simulador mínimo de Google Sheets + Apps Script para probar apps-script/logica.js sin Google.
import { readFileSync } from "node:fs";
import vm from "node:vm";

function a1(ref) {
  const m = ref.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  const col = (s) => s.split("").reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const f1 = +m[2], c1 = col(m[1]);
  const f2 = m[3] ? +m[4] : f1, c2 = m[3] ? col(m[3]) : c1;
  return [f1, c1, f2 - f1 + 1, c2 - c1 + 1];
}

class Hoja {
  // Como Google: la hoja nace con 1000 filas; deleteRow la encoge y no deja borrar la última fila no inmovilizada
  constructor(nombre) { this.nombre = nombre; this.celdas = []; this.reglas = {}; this.max = 1000; this.inmovilizadas = 0; }
  _get(f, c) { return (this.celdas[f - 1] || [])[c - 1] ?? ""; }
  _set(f, c, v) { if (Hoja.alCambiar) Hoja.alCambiar(); if (f > this.max) throw new Error("Those rows are out of bounds."); while (this.celdas.length < f) this.celdas.push([]); this.celdas[f - 1][c - 1] = v; }
  getLastRow() { let n = this.celdas.length; while (n > 0 && this.celdas[n - 1].every((v) => v === "" || v == null)) n--; return n; }
  getRange(f, c, nf = 1, nc = 1) {
    if (typeof f === "string") [f, c, nf, nc] = a1(f);
    const h = this, rng = {
      getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => h._get(f + i, c + j))),
      getValue: () => h._get(f, c),
      clearContent: () => { for (let i = 0; i < nf; i++) for (let j = 0; j < nc; j++) if (h.celdas[f + i - 1]) h.celdas[f + i - 1][c + j - 1] = ""; return rng; },
      getDisplayValue: () => String(h._get(f, c) ?? ""),
      getDisplayValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => String(h._get(f + i, c + j) ?? ""))),
      setValues: (v) => { v.forEach((fila, i) => fila.forEach((x, j) => h._set(f + i, c + j, x))); return rng; },
      setValue: (x) => {
        // Como Google: una regla de validación que no admite otros valores rechaza el valor y lanza un error
        const r = h.reglas[f + "," + c];
        if (r && !r.permitir && x !== "" && r.lista.indexOf(String(x)) < 0) throw new Error("The data you entered in cell violates the data validation rules set on this cell.");
        h._set(f, c, x); return rng;
      },
      insertCheckboxes: () => rng, setBackgrounds: () => rng,
      setDataValidation: (regla) => { for (let i = 0; i < nf; i++) for (let j = 0; j < nc; j++) { if (regla) h.reglas[(f + i) + "," + (c + j)] = regla; else delete h.reglas[(f + i) + "," + (c + j)]; } return rng; },
      getSheet: () => h, getA1Notation: () => (c === 2 && f === 2 ? "B2" : "?"), getColumn: () => c, setFontWeight: () => rng, setBackground: () => rng, setFontColor: () => rng,
    };
    const px = new Proxy(rng, { get: (o, k) => (k in o ? (...a) => { const r = o[k](...a); return r === rng ? px : r; } : () => px) });
    return px;
  }
  appendRow(fila) { if (Hoja.alCambiar) Hoja.alCambiar(); const n = this.getLastRow(); if (n + 1 > this.max) this.max = n + 1; this.celdas.splice(n, 0, fila.slice()); }
  deleteRow(f) {
    if (this.max - 1 <= this.inmovilizadas) throw new Error("Sorry, it is not possible to delete all non-frozen rows.");
    this.celdas.splice(f - 1, 1); this.max--;
  }
  insertRowsAfter(f, n) { this.max += n; this.celdas.splice(f, 0, ...Array.from({ length: n }, () => [])); }
  getLastColumn() { return this.celdas.reduce((m, fila) => { let n = fila.length; while (n > 0 && (fila[n - 1] === "" || fila[n - 1] == null)) n--; return Math.max(m, n); }, 0); }
  setFrozenRows(n) { this.inmovilizadas = n; } setColumnWidth() {}
  getName() { return this.nombre; }
  setRowHeight() {} setHiddenGridlines() {} getMaxRows() { return this.max; } getMaxColumns() { return 26; }
  clear() { this.celdas = []; }
}

export function crearServidor(ruta, extra = {}) {
  const hojas = {};
  const libro = {
    getSheetByName: (n) => hojas[n] || null,
    insertSheet: (n) => (hojas[n] = new Hoja(n)),
  };
  // Caché como la de Apps Script. Cualquier cambio en una hoja la vacía (en Google lo hace onEdit / tocado_).
  const memoria = new Map();
  const cacheSim = { get: (k) => (memoria.has(k) ? memoria.get(k) : null), put: (k, v) => { memoria.set(k, v); } };
  Hoja.alCambiar = () => memoria.clear();
  const ctx = {
    CacheService: { getScriptCache: () => cacheSim },
    SpreadsheetApp: {
      getActive: () => libro,
      BorderStyle: { SOLID: 1, SOLID_THICK: 2 },
      newDataValidation: () => ({ lista: [], permitir: false, requireValueInList(l) { this.lista = l.slice(); return this; }, setAllowInvalid(v) { this.permitir = !!v; return this; }, build() { return { lista: this.lista, permitir: this.permitir }; } }),
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (t) => ({ texto: t, setMimeType() { return this; } }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Date, JSON, console,
    ...extra,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(ruta, "utf8"), ctx);
  if (extra.antes) extra.antes(ctx);
  ctx.preparar();
  return {
    hojas, cache: memoria,
    control(semana, abierto, clave) { hojas.Control.getRange("B1").setValue(semana); hojas.Control.getRange("B2").setValue(abierto); if (clave != null) hojas.Control.getRange("B3").setValue(clave); },
    get(clave, semana) { const q = {}; if (clave) q.clave = clave; if (semana) q.semana = semana; return JSON.parse(ctx.doGet({ parameter: q }).texto); },
    getQuery(q) { return JSON.parse(ctx.doGet({ parameter: q }).texto); },
    post(datos) { return JSON.parse(ctx.doPost({ postData: { contents: typeof datos === "string" ? datos : JSON.stringify(datos) } }).texto); },
    ejecutar(fn, ...args) { return ctx[fn](...args); },
    editar(hoja, f, c, valor) { const r = hojas[hoja].getRange(f, c); r.setValue(valor); (ctx.onEdit || ctx.alEditar)({ range: r }); },
    filas(n) { return hojas[n].getRange(2, 1, Math.max(hojas[n].getLastRow() - 1, 0), 7).getValues(); },
  };
}
