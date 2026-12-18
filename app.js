/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semanas: [], vista: null, decidibles: null, semana: "", abierto: false, ocupado: false, dia: hoyDia() };
  function hoyDia() { const n = new Date().getDay(); return R.DIAS[n >= 1 && n <= 6 ? n - 1 : 0]; }

  /* ---------- Comunicación ---------- */
  const almacen = {
    leer() { try { return JSON.parse(localStorage.getItem("deporte-prueba") || "{}"); } catch (e) { return {}; } },
    escribir(d) { localStorage.setItem("deporte-prueba", JSON.stringify(d)); },
  };

  async function consultar(clave, semana) {
    if (PRUEBA) {
      const d = almacen.leer();
      return { ok: true, semana: "Prueba", abierto: true, peticion: clave ? d[clave] || null : null, semanas: [] };
    }
    const q = [];
    if (clave) q.push("clave=" + encodeURIComponent(clave));
    if (semana) q.push("semana=" + encodeURIComponent(semana));
    const r = await fetch(URL_API + (q.length ? "?" + q.join("&") : ""), { cache: "no-store" });
    return r.json();
  }

  async function enviar(datos) {
    if (PRUEBA) {
      const err = R.validar(datos);
      if (err.length) return { ok: false, error: err.join("; ") };
      const d = almacen.leer();
      const clave = R.clave(datos.unidad, datos.cia);
      if (datos.accion === "borrar" || !datos.ventanas.length) delete d[clave];
      else d[clave] = { unidad: datos.unidad, cia: datos.cia, ciclo: datos.ciclo, ventanas: datos.ventanas, modificada: new Date().toISOString() };
      almacen.escribir(d);
      return { ok: true, semana: "Prueba", abierto: true, peticion: d[clave] || null };
    }
    // Sin cabeceras: texto plano, sin consulta previa CORS.
    const r = await fetch(URL_API, { method: "POST", body: JSON.stringify(datos) });
    return r.json();
  }

  /* ---------- Aviso ---------- */
  let temporizador;
  function avisar(texto, deshacer) {
    const a = $("aviso");
    a.textContent = texto;
    if (deshacer) {
      const b = document.createElement("button");
      b.textContent = "Deshacer";
      b.onclick = () => { a.classList.remove("visible"); deshacer(); };
      a.appendChild(b);
    }
    a.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => a.classList.remove("visible"), deshacer ? 5000 : 2200);
  }

  /* ---------- Pintado ---------- */
  const PPM = 0.55; // píxeles por minuto: la altura de cada tramo es proporcional a su duración
  const M = R.minutos;
  const alto = (a, b) => (M(b) - M(a)) * PPM;
  const arriba = (h) => (M(h) - M(R.DIA_INI)) * PPM;
  const ALTO_DIA = alto(R.DIA_INI, R.DIA_FIN);

  function chip(texto, activo, alPulsar) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = texto;
    b.setAttribute("aria-pressed", activo ? "true" : "false");
    b.onclick = alPulsar;
    return b;
  }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function bandera(cia) {
    const img = el("img", "bandera"); img.src = "img/banderas/" + cia + ".webp"; img.alt = ""; return img;
  }
  function escudo(u) {
    const img = el("img", "escudo"); img.src = "img/banderas/" + u + ".webp"; img.alt = ""; return img;
  }
  /** Bandera o escudo + nombre. clave: "GT-B", "CAB"… */
  function etiquetaUnidad(clave) {
    const f = document.createDocumentFragment();
    if (clave.indexOf("GT-") === 0) f.append(bandera(clave.slice(3)), el("span", "nom", clave.slice(3)));
    else f.append(escudo(clave), el("span", "nom u-" + clave, clave));
    return f;
  }

  function pintarUnidad() {
    $("cias").replaceChildren(...R.CIAS_GT.map((c) => {
      const b = chip("", est.cia === c, () => elegirUnidad("GT", c));
      b.classList.add("cia");
      b.setAttribute("aria-label", "Compañía " + c);
      const img = bandera(c); img.width = 48; img.height = 32;
      b.append(img, el("span", "", c));
      return b;
    }));
    $("bloque-ciclo").hidden = !est.unidad;
    $("ciclos").replaceChildren(...R.CICLOS.map((c) => chip(R.CICLOS_LARGO[c], est.ciclo === c, () => {
      if (!est.abierto) return;
      est.ciclo = c; recordar(); pintarUnidad(); pintarBarra();
    })));
  }

  /** Pestañas de días (L–S) con su número. cuenta: {L: 2} opcional. */
  function pintarDias(contenedor, fechas, cuenta) {
    contenedor.replaceChildren(...R.DIAS.map((d) => {
      const b = chip("", est.dia === d, () => { est.dia = d; pintar(); });
      b.classList.add("dia-tab");
      b.setAttribute("aria-label", R.DIAS_LARGO[d]);
      b.append(el("b", "", d));
      if (fechas) b.append(el("small", "", String(fechas.dias[d])));
      if (cuenta && cuenta[d]) b.append(el("i", "punto", String(cuenta[d])));
      return b;
    }));
  }

  /** Eje de horas: 05 … 23. */
  function eje() {
    const e = el("div", "eje");
    const cuerpo = el("div", "eje-cuerpo"); cuerpo.style.height = ALTO_DIA + "px";
    for (let h = M(R.DIA_INI) / 60; h <= M(R.DIA_FIN) / 60; h++) {
      const t = el("span", "", String(h).padStart(2, "0"));
      t.style.top = (h * 60 - M(R.DIA_INI)) * PPM + "px";
      cuerpo.appendChild(t);
    }
    e.append(el("div", "eje-cab"), cuerpo);
    return e;
  }

  /** Tramos de una instalación en un día: cerrado, uso libre o ventana. */
  function tramos(dia, ins) {
    const [abre, cierra] = R.HORARIO[ins];
    const res = [];
    if (M(abre) > M(R.DIA_INI)) res.push({ tipo: "cerrado", ini: R.DIA_INI, fin: abre });
    let t = abre;
    for (const v of R.VENTANAS) {
      if (M(v.ini) >= M(cierra)) break;
      if (M(v.ini) > M(t)) res.push({ tipo: "libre", ini: t, fin: v.ini });
      const c = R.casilla(dia, v.id, ins);
      res.push(c.tipo === "LIBRE" ? { tipo: "libre", ini: v.ini, fin: v.fin } : { tipo: "ventana", ini: v.ini, fin: v.fin, c, v });
      t = v.fin;
    }
    if (M(cierra) > M(t)) res.push({ tipo: "libre", ini: t, fin: cierra });
    if (M(cierra) < M(R.DIA_FIN)) res.push({ tipo: "cerrado", ini: cierra, fin: R.DIA_FIN });
    // Une tramos libres seguidos (sábado tarde).
    return res.reduce((a, x) => { const u = a[a.length - 1]; if (u && u.tipo === "libre" && x.tipo === "libre") u.fin = x.fin; else a.push({ ...x }); return a; }, []);
  }

  /**
   * Columna vertical de un día. pintaVentana(bloque, tramo) rellena cada ventana pedible o fija.
   * pie: nodo para «Sin instalación».
   */
  function columnaDia(dia, fechas, pintaVentana, pie) {
    const col = el("div", "dia-v"); col.dataset.dia = dia;
    const cab = el("div", "dia-cab", R.DIAS_LARGO[dia]);
    if (fechas) cab.append(" ", el("small", "", String(fechas.dias[dia])));
    const ins = el("div", "ins-cab");
    for (const i of R.INST) ins.append(el("span", "", R.INST_LARGO[i]));
    const pistas = el("div", "pistas"); pistas.style.height = ALTO_DIA + "px";
    for (const i of R.INST) {
      const p = el("div", "pista");
      for (const t of tramos(dia, i)) {
        const b = el(t.tipo === "ventana" && t.c.tipo === "PEDIBLE" ? "button" : "div", "tramo " + t.tipo);
        b.style.top = arriba(t.ini) + "px";
        b.style.height = alto(t.ini, t.fin) + "px";
        if (t.tipo === "libre" && alto(t.ini, t.fin) >= 26) b.append(el("span", "rot", "Uso libre"));
        if (t.tipo === "cerrado" && alto(t.ini, t.fin) >= 26) b.append(el("span", "rot", "Cerrado"));
        if (t.tipo === "ventana") {
          if (t.c.tipo === "FIJA") { b.classList.add("fija", t.c.fija); b.append(etiquetaUnidad(t.c.fija)); b.setAttribute("aria-label", R.INST_LARGO[i] + ", " + t.v.nombre.toLowerCase() + ": " + t.c.fija); }
          else { b.type = "button"; b.dataset.id = t.c.id; pintaVentana(b, t); }
        }
        p.appendChild(b);
      }
      pistas.appendChild(p);
    }
    col.append(cab, ins, pistas);
    if (pie) col.appendChild(pie);
    return col;
  }

  /* --- Petición: un día cada vez --- */
  function pintarPeticion() {
    const fechas = R.fechasSemana(est.semana);
    const n = R.porDia(est.sel);
    const cuenta = {};
    for (const d of R.DIAS) cuenta[d] = (n[d] || 0) + (est.sel.includes(d + "-SIN") ? 1 : 0);
    pintarDias($("dias-pedir"), fechas, cuenta);
    const d = est.dia;
    const lim = R.limite(est.cia);
    $("cupo").textContent = (n[d] || 0) + " / " + lim;
    $("cupo").classList.toggle("lleno", (n[d] || 0) >= lim);
    const mia = R.clave(est.unidad, est.cia);
    const pinta = (b, t) => {
      const pedida = est.sel.includes(t.c.id);
      b.classList.add("pedible");
      b.setAttribute("aria-pressed", pedida ? "true" : "false");
      b.setAttribute("aria-label", R.INST_LARGO[t.c.inst] + ", " + t.v.nombre.toLowerCase() + (pedida ? ", pedida" : ""));
      b.disabled = !est.abierto && !pedida;
      if (pedida) b.append(etiquetaUnidad(mia));
      else b.append(el("span", "horas", t.v.horas));
      b.onclick = () => alternar(t.c.id);
    };
    const sinId = d + "-SIN";
    const pie = el("button", "sin-inst");
    pie.type = "button";
    pie.dataset.id = sinId;
    pie.setAttribute("aria-pressed", est.sel.includes(sinId) ? "true" : "false");
    pie.disabled = !est.abierto && !est.sel.includes(sinId);
    pie.append(el("i", "caja"), el("span", "", "Sin instalación"));
    pie.onclick = () => alternar(sinId);
    const v = $("vertical-pedir");
    v.classList.toggle("solo-lectura", !est.abierto);
    v.replaceChildren(eje(), columnaDia(d, fechas, pinta, pie));
  }

  /* --- Resultado: todos los días (en el móvil, uno cada vez) --- */
  function pintarSelector() {
    const sel = $("sel-semana");
    const lista = [];
    if (est.asignacion) lista.push(est.semana);
    for (const s of est.semanas) if (!lista.includes(s)) lista.push(s);
    sel.hidden = lista.length < 2;
    const actual = est.vista ? est.vista.semana : est.asignacion ? est.semana : lista[0] || "";
    sel.replaceChildren(...lista.map((s) => { const o = document.createElement("option"); o.value = s; o.textContent = "Semana " + s; o.selected = s === actual; return o; }));
    return lista.length > 0;
  }

  function pintarAsignacion() {
    const hay = pintarSelector();
    const vista = est.vista || (est.asignacion ? { semana: est.semana, asignacion: est.asignacion } : null);
    $("bloque-asig").hidden = !hay;
    if (!hay) return;
    if (!vista) { verSemana(est.semanas[0]); return; }
    const a = vista.asignacion || {};
    $("t-asig").textContent = $("sel-semana").hidden ? "Asignación · semana " + vista.semana : "Asignación";
    const mia = est.unidad ? R.clave(est.unidad, est.cia) : "";
    const fechas = R.fechasSemana(vista.semana);
    pintarDias($("dias-asig"), fechas);
    const dec = !est.vista && est.decidibles ? est.decidibles : {};
    const ciclo = (cia) => a["CICLO-" + cia] ? R.CICLOS_LARGO[a["CICLO-" + cia]] || a["CICLO-" + cia] : "";
    const conCiclo = (cia) => { const f = etiquetaUnidad("GT-" + cia); const c = ciclo(cia); if (c) f.append(el("small", "ciclo", c)); return f; };
    const pinta = (b, t) => {
      const r = a[t.c.id] || "";
      const nombre = R.DIAS_LARGO[t.c.dia] + ", " + t.v.nombre.toLowerCase() + ", " + R.INST_LARGO[t.c.inst];
      b.disabled = true;
      if (r === "") { b.classList.add("vacia"); b.append(el("span", "rot", "Uso libre")); }
      else if (r === "EMPATE") { b.classList.add("empate"); for (const c of dec[t.c.id] || []) b.append(bandera(c)); if (!dec[t.c.id]) b.append(el("span", "rot", "Pendiente")); }
      else { b.classList.add("gt"); b.append(conCiclo(r)); if ("GT-" + r === mia) b.classList.add("mia"); }
      b.setAttribute("aria-label", nombre + ": " + (r === "" ? "uso libre" : r === "EMPATE" ? "pendiente" : r));
      const cand = dec[t.c.id];
      if (cand) {
        b.disabled = false;
        b.classList.add("decidible");
        if (r === "") b.append(el("i", "mas", "+"));
        b.onclick = () => abrirBocadillo(b, t.c.id, cand, r === "EMPATE" ? "" : r);
      }
    };
    const dias = el("div", "dias-v");
    for (const d of R.DIAS) {
      const lista = (a["SIN-" + d] || "").split(",").filter(Boolean);
      const pie = el("div", "sin-res");
      pie.append(el("span", "rot", "Sin instalación"));
      for (const c of lista) { const s = el("span", "sin-cia"); s.append(conCiclo(c)); pie.append(s); }
      if (!lista.length) pie.append(el("span", "nadie", "—"));
      const col = columnaDia(d, fechas, pinta, pie);
      col.classList.toggle("activo", d === est.dia);
      dias.appendChild(col);
    }
    $("asig").replaceChildren(eje(), dias);
  }

  /* ---------- Bocadillo: Balú decide empates y da casillas libres (con su clave) ---------- */
  const CLAVE_BALU = "deporte-clave-balu";
  function cerrarBocadillo() { const b = $("bocadillo"); b.classList.remove("visible"); setTimeout(() => { b.hidden = true; }, 250); }
  function abrirBocadillo(celda, casilla, candidatos, actual) {
    const b = $("bocadillo");
    const [d, v, ins] = casilla.split("-");
    const nodos = [];
    const t = document.createElement("div"); t.className = "b-titulo";
    t.textContent = R.DIAS_LARGO[d] + " · " + R.VENTANAS.find((x) => x.id === v).nombre + " · " + R.INST_LARGO[ins];
    nodos.push(t);
    const fila = document.createElement("div"); fila.className = "b-opciones";
    for (const cand of candidatos) {
      const clave = "GT-" + cand;
      const o = chip("", actual === cand, () => decidir(casilla, actual === cand ? "" : cand));
      o.classList.add("cia");
      o.setAttribute("aria-label", "Dar a " + cand);
      o.appendChild(etiquetaUnidad(clave));
      fila.appendChild(o);
    }
    nodos.push(fila);
    if (!localStorage.getItem(CLAVE_BALU)) {
      const i = document.createElement("input");
      i.type = "password"; i.id = "clave-balu"; i.placeholder = "Clave de Balú"; i.autocomplete = "current-password";
      i.className = "b-clave";
      nodos.push(i);
    }
    b.replaceChildren(...nodos);
    b.hidden = false;
    const r = celda.getBoundingClientRect();
    const ancho = Math.min(260, innerWidth - 16);
    b.style.width = ancho + "px";
    b.style.left = Math.max(8, Math.min(innerWidth - ancho - 8, r.left + r.width / 2 - ancho / 2)) + "px";
    const arriba = r.top > 170;
    b.style.top = (scrollY + (arriba ? r.top - 8 : r.bottom + 8)) + "px";
    b.classList.toggle("arriba", arriba);
    requestAnimationFrame(() => b.classList.add("visible"));
  }
  document.addEventListener("click", (ev) => {
    const b = $("bocadillo");
    if (!b.hidden && !b.contains(ev.target) && !ev.target.closest(".decidible")) cerrarBocadillo();
  });

  async function decidir(casilla, ganador) {
    const campo = $("clave-balu");
    if (campo && campo.value.trim()) localStorage.setItem(CLAVE_BALU, campo.value.trim());
    const claveBalu = localStorage.getItem(CLAVE_BALU) || "";
    if (!claveBalu) { if (campo) campo.focus(); avisar("Falta la clave"); return; }
    try {
      const r = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "decidir", claveBalu, casilla, ganador }) }).then((x) => x.json());
      if (!r.ok) {
        if (r.error === "Clave incorrecta") localStorage.removeItem(CLAVE_BALU);
        avisar(r.error || "No guardado");
        return;
      }
      est.asignacion = r.asignacion; est.decidibles = r.decidibles || est.decidibles; est.semanas = r.semanas || est.semanas;
      cerrarBocadillo(); pintarAsignacion();
      avisar(ganador ? "Asignada a " + ganador : "Sin asignar");
    } catch (e) { avisar("Sin conexión"); }
  }

  async function verSemana(semana) {
    if (!semana || (est.vista && est.vista.semana === semana)) return;
    if (semana === est.semana && est.asignacion) { est.vista = null; pintarAsignacion(); return; }
    try {
      const r = await consultar("", semana);
      est.semanas = r.semanas || est.semanas;
      est.vista = r.historico && r.historico.asignacion ? r.historico : { semana, asignacion: {} };
    } catch (e) { avisar("Sin conexión"); return; }
    pintarAsignacion();
  }
  $("sel-semana").onchange = (ev) => verSemana(ev.target.value);

  function igual(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }

  function pintarBarra() {
    const barra = $("barra");
    barra.hidden = !est.unidad || !est.abierto;
    if (barra.hidden) return;
    const g = est.guardada;
    const cambios = !g || !igual(g.ventanas, est.sel) || (est.unidad === "GT" && g.ciclo !== est.ciclo);
    const falta = est.unidad === "GT" && !est.ciclo;
    const n = est.sel.length;
    const nc = est.sel.filter((id) => !/-SIN$/.test(id)).length;
    $("resumen").textContent = falta ? "Falta el ciclo" : n === 0 ? "Nada marcado" : nc === 1 ? "1 instalación" : nc + " instalaciones";
    const enviarB = $("enviar");
    enviarB.textContent = !g ? "Enviar" : cambios ? "Guardar cambios" : "Enviada";
    enviarB.disabled = est.ocupado || falta || !cambios || n === 0;
    $("borrar").hidden = !g;
    $("borrar").disabled = est.ocupado;
  }

  function pintarEstado() {
    if (!est.cargado) return;
    $("semana").textContent = est.semana ? "Semana " + est.semana : "Semana sin fijar";
    $("semana").classList.toggle("prueba", PRUEBA);
    const p = $("plazo");
    p.textContent = PRUEBA ? "Modo prueba" : est.abierto ? "Plazo abierto" : "Plazo cerrado";
    p.className = "pildora " + (PRUEBA ? "prueba" : est.abierto ? "abierto" : "cerrado");
    const f = R.fechasSemana(est.semana);
    $("mes").hidden = !f;
    if (f) $("mes").textContent = f.mes;
  }

  function pintar() {
    pintarEstado(); pintarUnidad(); pintarAsignacion();
    $("bloque-ventanas").hidden = !est.unidad;
    if (est.unidad) pintarPeticion();
    pintarBarra();
  }

  /* ---------- Acciones ---------- */
  function recordar() {
    localStorage.setItem("deporte-unidad", JSON.stringify({ unidad: est.unidad, cia: est.cia, ciclo: est.ciclo }));
  }

  function aplicar(r) {
    est.cargado = true;
    est.semana = r.semana || "";
    est.abierto = !!r.abierto && !!r.semana;
    est.guardada = r.peticion || null;
    est.asignacion = r.asignacion || null;
    est.semanas = r.semanas || [];
    est.decidibles = r.decidibles || null;
    est.sel = est.guardada ? est.guardada.ventanas.slice() : [];
    if (est.guardada && est.guardada.ciclo) est.ciclo = est.guardada.ciclo;
  }

  async function elegirUnidad(unidad, cia) {
    if (est.unidad === unidad && est.cia === cia) return;
    est.unidad = unidad; est.cia = cia;
    if (unidad !== "GT") est.ciclo = "";
    recordar();
    est.sel = []; est.guardada = null;
    pintar();
    try { aplicar(await consultar(R.clave(unidad, cia))); }
    catch (e) { avisar("Sin conexión"); }
    pintar();
  }

  function alternar(id) {
    if (!est.abierto) return;
    const i = est.sel.indexOf(id);
    if (i >= 0) est.sel.splice(i, 1);
    else {
      const c = R.leerId(id);
      const lim = R.limite(est.cia);
      if (c && !c.sin && (R.porDia(est.sel)[c.dia] || 0) >= lim) { avisar("Máximo " + lim + " al día"); return; }
      est.sel.push(id);
    }
    pintarPeticion(); pintarBarra();
  }

  async function mandar(accion, ventanas, ciclo) {
    est.ocupado = true; pintarBarra();
    try {
      const r = await enviar({ accion, unidad: est.unidad, cia: est.cia, ciclo: est.unidad === "GT" ? ciclo : "", ventanas });
      if (!r.ok) { avisar(r.error || "No enviada"); if (r.error === "Plazo cerrado") { est.abierto = false; pintar(); } return false; }
      aplicar(r);
      return true;
    } catch (e) {
      avisar("Sin conexión");
      return false;
    } finally {
      est.ocupado = false; pintar();
    }
  }

  $("enviar").onclick = async () => {
    const nueva = !est.guardada;
    if (await mandar("guardar", est.sel.slice(), est.ciclo)) avisar(nueva ? "Petición enviada" : "Cambios guardados");
  };

  $("borrar").onclick = async () => {
    const previa = est.guardada;
    if (await mandar("borrar", [], est.ciclo)) {
      avisar("Borrada", () => mandar("guardar", previa.ventanas.slice(), previa.ciclo || est.ciclo).then((ok) => ok && avisar("Recuperada")));
    }
  };

  /* ---------- Inicio ---------- */
  (async function iniciar() {
    let previa = {};
    try { previa = JSON.parse(localStorage.getItem("deporte-unidad") || "{}"); } catch (e) { /* nada */ }
    pintar();
    try { aplicar(await consultar("")); } catch (e) { avisar("Sin conexión"); }
    if (previa.unidad === "GT" && R.CIAS_GT.includes(previa.cia)) {
      est.ciclo = previa.ciclo || "";
      await elegirUnidad(previa.unidad, previa.cia || "");
    } else pintar();
  })();
})();
