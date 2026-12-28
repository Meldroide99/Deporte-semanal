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
