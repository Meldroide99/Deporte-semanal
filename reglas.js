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

  const API = { DIAS, DIAS_LARGO, INST, INST_LARGO, VENTANAS, FIJAS, CIAS_GT, CICLOS, CICLOS_LARGO,
    casilla, semana, clave, pedible, validar, ordenDelDia };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else raiz.REGLAS = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
