/* Datos y reglas del deporte semanal. Fuente única para la web y las pruebas.
   La copia en apps-script/Codigo.gs debe coincidir (lo comprueba tests/pruebas.mjs). */
(function (raiz) {
  const DIAS = ["L", "M", "X", "J", "V", "S"];
  const DIAS_LARGO = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado" };
  const INST = ["G", "C", "N"];
  const INST_LARGO = { G: "Gimnasio", C: "Carpa", N: "Granero" };
  const VENTANAS = [
    { id: "MAN", nombre: "Mañana", horas: "07:30–09:30" },
    { id: "FIN", nombre: "Final de mañana", horas: "10:30–12:00" },
    { id: "TAR", nombre: "Tarde", horas: "15:30–17:00" },
  ];
  // Casillas fijas: nunca cambian.
  const FIJAS = {
    "L-FIN": { G: "CAB" }, "J-FIN": { G: "CAB" }, "M-FIN": { C: "CAB" },
    "V-FIN": { C: "CAB" }, "X-FIN": { N: "CAB" }, "S-FIN": { N: "CAB" },
    "L-TAR": { G: "ART" }, "J-TAR": { G: "ART" }, "M-TAR": { C: "ART" },
    "V-TAR": { C: "ART" }, "X-TAR": { N: "ART" },
  };
  const CIAS_GT = ["A", "B", "C", "D", "E", "CSS"];
  const CICLOS = ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"];
  const CICLOS_LARGO = { TRAINING: "Training", FTX: "FTX", MOUT: "MOUT", LFX: "LFX", SUPPORT: "Support" };

  /** Describe una casilla día-ventana. tipo: MAN (mañana de GT), LOTE o LIBRE. */
  function casilla(dia, ventana) {
    const id = dia + "-" + ventana;
    if (dia === "S" && ventana === "TAR") return { id, dia, ventana, tipo: "LIBRE", inst: INST.slice(), fijas: {} };
    if (ventana === "MAN") return { id, dia, ventana, tipo: "MAN", inst: INST.slice(), fijas: {} };
    const fijas = FIJAS[id] || {};
    const inst = INST.filter((i) => !fijas[i]);
    return { id, dia, ventana, tipo: "LOTE", inst, fijas };
  }

  /** Todas las casillas de la semana, por ventana y día. */
  function semana() {
    const filas = [];
    for (const v of VENTANAS) for (const d of DIAS) filas.push(casilla(d, v.id));
    return filas;
  }

  /** Clave única de quien pide: GT-A … GT-CSS, CAB, ART. */
  function clave(unidad, cia) {
    return unidad === "GT" ? "GT-" + cia : unidad;
  }

  /** ¿Puede esta unidad pedir esta casilla? Las mañanas son solo de GT. */
  function pedible(unidad, c) {
    if (c.tipo === "LIBRE") return false;
    if (c.tipo === "MAN") return unidad === "GT";
    return c.inst.length > 0;
  }

  /** Comprueba una petición. Devuelve lista de errores (vacía si es válida). */
  function validar(p) {
    const err = [];
    if (!p || typeof p !== "object") return ["Petición vacía"];
    if (!["GT", "CAB", "ART"].includes(p.unidad)) err.push("Unidad no válida");
    if (p.unidad === "GT") {
      if (!CIAS_GT.includes(p.cia)) err.push("Compañía no válida");
      if (!CICLOS.includes(p.ciclo)) err.push("Ciclo no válido");
    }
    if (!Array.isArray(p.ventanas)) err.push("Ventanas no válidas");
    else {
      const vistas = new Set();
      for (const id of p.ventanas) {
        const [d, v] = String(id).split("-");
        if (!DIAS.includes(d) || !VENTANAS.some((x) => x.id === v)) { err.push("Casilla no válida: " + id); continue; }
        if (vistas.has(id)) err.push("Casilla repetida: " + id);
        vistas.add(id);
        if (!pedible(p.unidad, casilla(d, v))) err.push("Casilla no pedible: " + id);
      }
    }
    return err;
  }

  /** Orden de cada casilla dentro de su día: 1 = primera ventana, 2 = segunda… */
  function ordenDelDia(ventanas) {
    const cuenta = {};
    const res = {};
    for (const id of ventanas) {
      const d = id.split("-")[0];
      cuenta[d] = (cuenta[d] || 0) + 1;
      res[id] = cuenta[d];
    }
    return res;
  }

  /* ---------- Asignación (v2) ---------- */
  // Orden de ciclos de GT en cada ventana. Final de mañana: Support primero; el resto, iguales.
  const PRIORIDAD_CICLO = {
    MAN: ["TRAINING", "FTX", "MOUT", "LFX", "SUPPORT"],
    FIN: ["SUPPORT"],
    TAR: ["LFX", "MOUT", "FTX", "TRAINING", "SUPPORT"],
  };
  // Orden (Balú, 17-12-2026): 1.ª GT > 2.ª GT > CAB > ART > 2.ª CAB > 2.ª ART. Dentro de GT, por ciclo.
  const PASOS = { 1: "GT por ciclo", 2: "GT, 2.ª ventana del día", 3: "CAB", 4: "ART", 5: "CAB, 2.ª ventana del día", 6: "ART, 2.ª ventana del día" };

  /** Rango de una petición en una casilla: [paso, subrango]. Menor gana. */
  function rango(p, ventana, ordenDia) {
    const segunda = ordenDia > 1;
    let paso, sub = 0;
    if (p.unidad === "GT") {
      paso = segunda ? 2 : 1;
      const lista = PRIORIDAD_CICLO[ventana];
      const i = lista.indexOf(p.ciclo);
      sub = i >= 0 ? i : lista.length;
    } else if (p.unidad === "CAB") paso = segunda ? 5 : 3;
    else paso = segunda ? 6 : 4;
    return [paso, sub];
  }

  function motivo(paso, p) {
    if (paso <= 2) return PASOS[paso] + ", ciclo " + CICLOS_LARGO[p.ciclo];
    return PASOS[paso];
  }

  /**
   * peticiones: [{clave, unidad, cia, ciclo, ventanas}]
   * Devuelve {casillaId: {estado: "ASIGNADA"|"EMPATE"|"LIBRE", ganador, candidatos, motivo, pedidas}}
   */
  function asignar(peticiones) {
    const res = {};
    const pedidas = {};
    for (const p of peticiones) {
      const orden = ordenDelDia(p.ventanas);
      for (const id of p.ventanas) {
        (pedidas[id] = pedidas[id] || []).push({ p, orden: orden[id] });
      }
    }
    for (const c of semana()) {
      if (c.tipo === "LIBRE") continue;
      const lista = (pedidas[c.id] || []).map((x) => ({ ...x, r: rango(x.p, c.ventana, x.orden) }));
      if (!lista.length) { res[c.id] = { estado: "LIBRE", ganador: "", candidatos: [], motivo: "Nadie lo pide", pedidas: [] }; continue; }
      lista.sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1]);
      const mejor = lista[0].r;
      const top = lista.filter((x) => x.r[0] === mejor[0] && x.r[1] === mejor[1]);
      const pedidasPor = lista.map((x) => x.p.clave);
      if (top.length === 1) {
        res[c.id] = { estado: "ASIGNADA", ganador: top[0].p.clave, candidatos: [], motivo: motivo(mejor[0], top[0].p), pedidas: pedidasPor };
      } else {
        res[c.id] = { estado: "EMPATE", ganador: "", candidatos: top.map((x) => x.p.clave), motivo: "Empate: " + motivo(mejor[0], top[0].p), pedidas: pedidasPor };
      }
    }
    return res;
  }

  /** Conteo semanal por unidad. decisiones: {casillaId: clave} elegidas por Balú en empates. */
  function conteo(peticiones, resultado, decisiones) {
    decisiones = decisiones || {};
    return peticiones.map((p) => {
      const orden = ordenDelDia(p.ventanas);
      const fila = { clave: p.clave, ciclo: p.ciclo || "", pedidas: p.ventanas.length, primeras: 0, segundas: 0, obtenidas: 0, empates: 0, detalle: [] };
      for (const id of p.ventanas) {
        if (orden[id] > 1) fila.segundas++; else fila.primeras++;
        const r = resultado[id];
        const final = decisiones[id] || (r && r.ganador) || "";
        if (final === p.clave) { fila.obtenidas++; fila.detalle.push(id + " ✓"); }
        else if (r && r.estado === "EMPATE" && !decisiones[id] && r.candidatos.includes(p.clave)) { fila.empates++; fila.detalle.push(id + " ?"); }
        else fila.detalle.push(id + " ✗");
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

  const API = { DIAS, DIAS_LARGO, INST, INST_LARGO, VENTANAS, FIJAS, CIAS_GT, CICLOS, CICLOS_LARGO,
    PRIORIDAD_CICLO, lunesDeSemana, fechasSemana, casilla, semana, clave, pedible, validar, ordenDelDia, rango, asignar, conteo };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.REGLAS = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
