/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semanas: [], vista: null, decidibles: null, pedidas: null, editar: false, moviendo: null, tocado: false, turno: 0, semana: "", abierto: false, ocupado: false };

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
  /* ---------- Pintado ---------- */
  const PPH = 20; // píxeles por hora: la altura de cada fila es proporcional a la duración de la ventana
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
      est.ciclo = c; est.tocado = true; recordar(); pintarUnidad(); pintarBarra();
    })));
  }


  /**
   * Rejilla de la semana: columnas = días; filas = una por instalación en cada ventana.
   * pinta(celda, c) rellena cada casilla pedible. cabeza(d) y pie(d) añaden lo propio de cada modo.
   */
  function rejilla(fechas, pinta, cabeza, pie) {
    const nodos = [];
    const pon = (e, fila, col, alto) => { e.style.gridRow = fila + " / span " + (alto || 1); e.style.gridColumn = String(col); nodos.push(e); return e; };
    const filas = ["auto"];
    R.DIAS.forEach((d, k) => {
      const h = pon(el("div", "dia"), 1, 3 + k);
      h.append(el("b", "", d));
      if (fechas) h.append(el("small", "", String(fechas.dias[d])));
      h.title = R.DIAS_LARGO[d];
      if (cabeza) cabeza(h, d);
    });
    let fila = 2;
    R.VENTANAS.forEach((v, w) => {
      const alto = Math.round((R.minutos(v.fin) - R.minutos(v.ini)) / 60 * PPH);
      if (w > 0) { filas.push("6px"); fila++; }
      const ve = pon(el("div", "ven"), fila, 1, 3);
      ve.append(el("b", "", v.nombre), el("span", "", v.horas));
      R.INST.forEach((ins, i) => {
        filas.push(alto + "px");
        pon(el("div", "ins", R.INST_LARGO[ins]), fila + i, 2);
        R.DIAS.forEach((d, k) => {
          const c = R.casilla(d, v.id, ins);
          const nombre = R.DIAS_LARGO[d] + ", " + v.nombre.toLowerCase() + ", " + R.INST_LARGO[ins];
          let e;
          if (c.tipo === "LIBRE") { e = el("div", "celda libre", i === 0 ? "Libre" : ""); e.setAttribute("aria-label", nombre + ": uso libre"); }
          else if (c.tipo === "FIJA") { e = el("div", "celda fija " + c.fija); e.append(etiquetaUnidad(c.fija)); e.setAttribute("aria-label", nombre + ": " + c.fija); }
          else { e = el("button", "celda"); e.type = "button"; e.dataset.id = c.id; e.setAttribute("aria-label", nombre); pinta(e, c, v); }
          pon(e, fila + i, 3 + k);
        });
      });
      fila += 3;
    });
    if (pie) {
      filas.push("6px", "auto"); fila++;
      pon(el("div", "ven sin-etq", "Sin instalación"), fila, 1).style.gridColumn = "1 / span 2";
      R.DIAS.forEach((d, k) => pon(pie(d), fila, 3 + k));
    }
    const g = el("div", "rejilla");
    g.style.gridTemplateRows = filas.join(" ");
    g.replaceChildren(...nodos);
    return g;
  }

  /* --- Petición --- */
  function pintarPeticion() {
    const fechas = R.fechasSemana(est.semana);
    const n = R.porDia(est.sel);
    const lim = R.limite(est.cia);
    const mia = R.clave(est.unidad, est.cia);
    const pinta = (b, c) => {
      const pedida = est.sel.includes(c.id);
      b.classList.add("pedible");
      b.setAttribute("aria-pressed", pedida ? "true" : "false");
      if (pedida) { b.append(bandera(est.cia)); b.setAttribute("aria-label", b.getAttribute("aria-label") + ", pedida"); }
      b.disabled = !est.abierto && !pedida;
      b.onclick = () => alternar(c.id);
    };
    const cabeza = (h, d) => { const x = el("i", "cuenta" + ((n[d] || 0) >= lim ? " lleno" : ""), (n[d] || 0) + "/" + lim); h.append(x); };
    const pie = (d) => {
      const id = d + "-SIN";
      const b = el("button", "celda sin-inst");
      b.type = "button"; b.dataset.id = id;
      b.setAttribute("aria-label", R.DIAS_LARGO[d] + ": sin instalación");
      b.setAttribute("aria-pressed", est.sel.includes(id) ? "true" : "false");
      b.disabled = !est.abierto && !est.sel.includes(id);
      b.append(el("i", "caja"));
      b.onclick = () => alternar(id);
      return b;
    };
    const g = rejilla(fechas, pinta, cabeza, pie);
    g.id = "rejilla";
    g.classList.toggle("solo-lectura", !est.abierto);
    $("rejilla").replaceWith(g);
  }

  /* --- Resultado --- */
  const ruta = () => { const r = location.hash.replace(/^#\/?/, ""); return ["peticion", "semana", "historico"].includes(r) ? r : "inicio"; };

  function pintarSelector() {
    const sel = $("sel-semana");
    const lista = est.semanas.slice();
    sel.hidden = ruta() !== "historico" || lista.length < 1;
    const actual = est.vista ? est.vista.semana : lista[0] || "";
    sel.replaceChildren(...lista.map((s) => { const o = document.createElement("option"); o.value = s; o.textContent = "Semana " + s; o.selected = s === actual; return o; }));
  }

  function pintarAsignacion() {
    const r = ruta();
    $("bloque-asig").hidden = r !== "semana" && r !== "historico";
    if ($("bloque-asig").hidden) return;
    pintarSelector();
    let vista = null, vacio = "";
    if (r === "semana") {
      $("t-asig").textContent = est.semana ? "Semana " + est.semana : "Semana actual";
      if (est.asignacion && est.abierto) $("t-asig").append(" ", el("small", "provisional", "Provisional · plazo abierto"));
      if (est.asignacion) vista = { semana: est.semana, asignacion: est.asignacion, actual: true };
      else vacio = !est.cargado ? "" : "Aún no hay asignación de esta semana. Sale al cerrar el plazo o con «Asignar ahora».";
    } else {
      $("t-asig").textContent = "Histórico";
      if (!est.semanas.length) vacio = est.cargado ? "Aún no hay semanas archivadas." : "";
      else if (!est.vista) { verSemana(est.semanas[0]); return; }
      else vista = est.vista;
    }
    $("vacio-asig").hidden = !vacio;
    $("vacio-asig").textContent = vacio;
    $("asig").hidden = !vista;
    $("editar").hidden = true;
    document.querySelector("#bloque-asig .leyenda").hidden = !vista;
    $("bloque-asig").querySelector(".imprimir:not(#editar)").hidden = !vista;
    if (!vista) return;
    const a = vista.asignacion || {};
    const mia = est.unidad ? R.clave(est.unidad, est.cia) : "";
    const fechas = R.fechasSemana(vista.semana);
    const dec = vista.actual && est.decidibles ? est.decidibles : {};
    const ciclo = (cia) => a["CICLO-" + cia] ? R.CICLOS_LARGO[a["CICLO-" + cia]] || a["CICLO-" + cia] : "";
    const conCiclo = (cia) => { const f = etiquetaUnidad("GT-" + cia); const c = ciclo(cia); if (c) f.append(el("small", "ciclo", c)); return f; };
    const pinta = (b, c) => {
      const r = a[c.id] || "";
      b.disabled = true;
      if (r === "") b.classList.add("vacia");
      else if (r === "EMPATE") { b.classList.add("empate"); for (const x of dec[c.id] || []) b.append(bandera(x)); if (!dec[c.id]) b.append(el("span", "rot", "…")); }
      else { b.classList.add("gt"); b.append(conCiclo(r)); if ("GT-" + r === mia) b.classList.add("mia"); }
      b.setAttribute("aria-label", b.getAttribute("aria-label") + ": " + (r === "" ? "uso libre" : r === "EMPATE" ? "pendiente" : r));
      const cand = dec[c.id];
      if (cand && r === "") b.append(el("i", "mas", "+"));
      if (est.editar && vista.actual) {
        b.disabled = false;
        b.classList.add("decidible");
        if (est.moviendo && est.moviendo.casilla === c.id) b.classList.add("moviendo");
        b.onclick = () => pulsarCasilla(b, c.id, cand || [], r);
      }
    };
    const pie = (d) => {
      const lista = (a["SIN-" + d] || "").split(",").filter(Boolean);
      const e = el("div", "celda sin-res");
      for (const c of lista) { const s = el("span", "sin-cia"); s.append(bandera(c), el("span", "nom", c)); const cc = ciclo(c); if (cc) s.append(el("small", "ciclo", cc)); e.append(s); }
      e.setAttribute("aria-label", R.DIAS_LARGO[d] + ": sin instalación " + (lista.join(", ") || "nadie"));
      return e;
    };
    const editable = !!vista.actual && !PRUEBA;
    $("editar").hidden = !editable;
    if (!editable) { est.editar = false; est.moviendo = null; }
    $("editar").setAttribute("aria-pressed", est.editar ? "true" : "false");
    $("editar").textContent = est.editar ? "Hecho" : "Editar";
    const g = rejilla(fechas, pinta, null, pie);
    g.id = "asig";
    g.classList.toggle("editando", est.editar);
    g.classList.add("resultado");
    $("asig").replaceWith(g);
  }

  /* ---------- Bocadillo: Balú decide empates y da casillas libres (con su clave) ---------- */
  const CLAVE_BALU = "deporte-clave-balu";
  let ocultar;
  function cerrarBocadillo() { const b = $("bocadillo"); b.classList.remove("visible"); clearTimeout(ocultar); ocultar = setTimeout(() => { b.hidden = true; }, 250); }
  /** Pulsar una casilla del resultado: si hay una ficha en movimiento, la deja aquí; si no, abre el bocadillo. */
  function pulsarCasilla(celda, casilla, candidatos, actual) {
    const m = est.moviendo;
    if (m) {
      est.moviendo = null;
      if (m.casilla === casilla) { pintarAsignacion(); return; }
      decidir([{ casilla: m.casilla, ganador: "Libre" }, { casilla, ganador: m.ganador }], "Movida a " + nombreCasilla(casilla));
      return;
    }
    abrirBocadillo(celda, casilla, candidatos, actual);
  }

  function nombreCasilla(casilla) {
    const [d, v, ins] = casilla.split("-");
    return R.DIAS_LARGO[d] + " · " + R.VENTANAS.find((x) => x.id === v).nombre + " · " + R.INST_LARGO[ins];
  }

  /** Bocadillo de Balú: dar la casilla a una compañía, dejarla libre, volver a lo automático o mover la ficha. */
  function abrirBocadillo(celda, casilla, candidatos, actual) {
    const b = $("bocadillo");
    const nodos = [el("div", "b-titulo", nombreCasilla(casilla))];
    const pedida = (est.pedidas && est.pedidas[casilla]) || "";
    if (pedida || candidatos.length) nodos.push(el("div", "b-nota", pedida ? "Pedida por " + pedida : "Sin instalación: " + candidatos.join(", ")));
    const fila = el("div", "b-opciones");
    const ocupada = actual && actual !== "EMPATE" ? actual : "";
    for (const cia of R.CIAS_GT) {
      const o = chip("", ocupada === cia, () => decidir([{ casilla, ganador: cia }], "Asignada a " + cia));
      o.classList.add("cia");
      if (candidatos.includes(cia)) o.classList.add("pidio");
      o.setAttribute("aria-label", "Dar a " + cia);
      o.appendChild(etiquetaUnidad("GT-" + cia));
      fila.appendChild(o);
    }
    nodos.push(fila);
    const acc = el("div", "b-acciones");
    const libre = chip("Uso libre", false, () => decidir([{ casilla, ganador: "Libre" }], "Uso libre"));
    libre.setAttribute("aria-label", "Dejar libre");
    acc.append(libre);
    if (ocupada) {
      const mover = chip("Mover", false, () => { est.moviendo = { casilla, ganador: ocupada }; cerrarBocadillo(); pintarAsignacion(); avisar("Toca el destino"); });
      mover.setAttribute("aria-label", "Mover ficha");
      acc.append(mover);
    }
    const auto = chip("Automático", false, () => decidir([{ casilla, ganador: "" }], "Automático"));
    auto.setAttribute("aria-label", "Volver a lo automático");
    acc.append(auto);
    nodos.push(acc);
    mostrarBocadillo(celda, nodos);
  }

  function mostrarBocadillo(celda, nodos) {
    const b = $("bocadillo");
    clearTimeout(ocultar);
    b.replaceChildren(...nodos);
    b.hidden = false;
    const r = celda.getBoundingClientRect();
    const ancho = Math.min(300, innerWidth - 16);
    b.style.width = ancho + "px";
    b.style.left = Math.max(8, Math.min(innerWidth - ancho - 8, r.left + r.width / 2 - ancho / 2)) + "px";
    const arriba = r.top > 240;
    b.style.top = (scrollY + (arriba ? r.top - 8 : r.bottom + 8)) + "px";
    b.classList.toggle("arriba", arriba);
    requestAnimationFrame(() => b.classList.add("visible"));
  }
  document.addEventListener("click", (ev) => {
    const b = $("bocadillo");
    if (!b.hidden && !b.contains(ev.target) && !ev.target.closest(".decidible")) cerrarBocadillo();
  });
  function entrarEdicion() { est.editar = true; est.moviendo = null; cerrarBocadillo(); pintarAsignacion(); }
  $("editar").onclick = (ev) => {
    ev.stopPropagation();
    if (est.editar) { est.editar = false; est.moviendo = null; cerrarBocadillo(); pintarAsignacion(); return; }
    if (localStorage.getItem(CLAVE_BALU)) { entrarEdicion(); return; }
    // Pide la contraseña antes de dejar editar
    const f = el("form", "b-entrar");
    const i = el("input", "b-clave"); i.type = "password"; i.id = "clave-balu"; i.placeholder = "Contraseña"; i.autocomplete = "current-password"; i.inputMode = "numeric";
    const ok = el("button", "boton", "Entrar"); ok.type = "submit";
    f.append(i, ok);
    f.onsubmit = async (e2) => {
      e2.preventDefault();
      const clave = i.value.trim();
      if (!clave) { i.focus(); return; }
      ok.disabled = true;
      try {
        const r = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "clave", claveBalu: clave }) }).then((x) => x.json());
        if (!r.ok) { avisar("Contraseña incorrecta"); i.select(); ok.disabled = false; return; }
        localStorage.setItem(CLAVE_BALU, clave);
        entrarEdicion();
        avisar("Modo editar");
      } catch (x) { avisar("Sin conexión"); ok.disabled = false; }
    };
    mostrarBocadillo($("editar"), [el("div", "b-titulo", "Editar la asignación"), f]);
    setTimeout(() => i.focus(), 50);
  };

  async function decidir(cambios, mensaje) {
    const claveBalu = localStorage.getItem(CLAVE_BALU) || "";
    if (!claveBalu) { est.editar = false; pintarAsignacion(); avisar("Pulsa Editar y pon la contraseña"); return; }
    try {
      const r = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "decidir", claveBalu, cambios }) }).then((x) => x.json());
      if (!r.ok) {
        if (r.error === "Clave incorrecta") { localStorage.removeItem(CLAVE_BALU); est.editar = false; }
        avisar(r.error || "No guardado");
        pintarAsignacion();
        return;
      }
      est.asignacion = r.asignacion; est.decidibles = r.decidibles || est.decidibles; est.pedidas = r.pedidas || est.pedidas; est.semanas = r.semanas || est.semanas;
      cerrarBocadillo(); pintarAsignacion();
      avisar(mensaje);
    } catch (e) { avisar("Sin conexión"); }
  }

  async function verSemana(semana) {
    if (!semana || (est.vista && est.vista.semana === semana)) return;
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
    barra.hidden = !est.unidad || !est.abierto || ruta() !== "peticion";
    if (barra.hidden) return;
    const g = est.guardada;
    const cambios = !g || !igual(g.ventanas, est.sel) || (est.unidad === "GT" && g.ciclo !== est.ciclo);
    const falta = est.unidad === "GT" && !est.ciclo;
    const n = est.sel.length;
    const nc = est.sel.filter((id) => !/-SIN$/.test(id)).length;
    const ns = n - nc;
    const partes = [];
    if (nc) partes.push(nc === 1 ? "1 instalación" : nc + " instalaciones");
    if (ns) partes.push(ns + " sin instalación");
    $("resumen").textContent = falta ? "Falta el ciclo" : n === 0 ? "Nada marcado" : partes.join(" · ");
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
    $("mes").hidden = !f || ruta() === "historico";
    if (f) $("mes").textContent = f.mes;
    $("inicio-semana").textContent = est.semana ? "Semana " + est.semana + (f ? " · " + f.mes : "") : "";
    $("inicio-plazo").textContent = PRUEBA ? "Modo prueba" : est.abierto ? "Plazo abierto" : "Plazo cerrado";
    $("inicio-plazo").className = PRUEBA ? "prueba" : est.abierto ? "abierto" : "cerrado";
  }

  function pintar() {
    const r = ruta();
    document.body.dataset.ruta = r;
    $("inicio").hidden = r !== "inicio";
    $("cabecera").hidden = $("contenido").hidden = r === "inicio";
    $("t-pagina").textContent = { inicio: "Deporte semanal", peticion: "Petición semanal", semana: "Semana actual", historico: "Histórico" }[r];
    pintarEstado(); pintarAsignacion();
    $("bloque-unidad").hidden = r !== "peticion";
    $("bloque-ventanas").hidden = r !== "peticion" || !est.unidad;
    if (r === "peticion") { pintarUnidad(); if (est.unidad) pintarPeticion(); }
    pintarBarra();
  }
  window.addEventListener("hashchange", () => { est.editar = false; est.moviendo = null; cerrarBocadillo(); pintar(); scrollTo(0, 0); });

  /* ---------- Acciones ---------- */
  function recordar() {
    localStorage.setItem("deporte-unidad", JSON.stringify({ unidad: est.unidad, cia: est.cia, ciclo: est.ciclo }));
  }

  function aplicar(r) {
    est.cargado = true;
    est.semana = r.semana || "";
    est.abierto = !!r.abierto && !!r.semana;
    est.asignacion = r.asignacion || null;
    est.semanas = r.semanas || [];
    est.decidibles = r.decidibles || null;
    est.pedidas = r.pedidas || null;
  }

  /** Petición guardada de la compañía elegida. Si ya empezó a marcar, no se le borra nada. */
  function aplicarPeticion(r) {
    est.guardada = r.peticion || null;
    if (est.tocado) return;
    est.sel = est.guardada ? est.guardada.ventanas.slice() : [];
    if (est.guardada && est.guardada.ciclo) est.ciclo = est.guardada.ciclo;
  }

  async function elegirUnidad(unidad, cia) {
    if (est.unidad === unidad && est.cia === cia) return;
    est.unidad = unidad; est.cia = cia;
    if (unidad !== "GT") est.ciclo = "";
    recordar();
    est.sel = []; est.guardada = null; est.tocado = false;
    const turno = ++est.turno;
    pintar();
    try {
      const r = await consultar(R.clave(unidad, cia));
      if (turno !== est.turno) return; // ya eligió otra compañía
      aplicar(r); aplicarPeticion(r);
    } catch (e) { avisar("Sin conexión"); }
    pintar();
  }

  function alternar(id) {
    if (!est.abierto) return;
    est.tocado = true;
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
      est.semana = r.semana || est.semana; est.abierto = !!r.abierto;
      est.tocado = false; aplicarPeticion(r);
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
