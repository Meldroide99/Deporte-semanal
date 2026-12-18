/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semanas: [], vista: null, decidibles: null, semana: "", abierto: false, ocupado: false };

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
      est.ciclo = c; recordar(); pintarUnidad(); pintarBarra();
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
    const dec = !est.vista && est.decidibles ? est.decidibles : {};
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
      if (cand) {
        b.disabled = false;
        b.classList.add("decidible");
        if (r === "") b.append(el("i", "mas", "+"));
        b.onclick = () => abrirBocadillo(b, c.id, cand, r === "EMPATE" ? "" : r);
      }
    };
    const pie = (d) => {
      const lista = (a["SIN-" + d] || "").split(",").filter(Boolean);
      const e = el("div", "celda sin-res");
      for (const c of lista) { const s = el("span", "sin-cia"); s.append(bandera(c), el("span", "nom", c)); const cc = ciclo(c); if (cc) s.append(el("small", "ciclo", cc)); e.append(s); }
      e.setAttribute("aria-label", R.DIAS_LARGO[d] + ": sin instalación " + (lista.join(", ") || "nadie"));
      return e;
    };
    const g = rejilla(fechas, pinta, null, pie);
    g.id = "asig";
    g.classList.add("resultado");
    $("asig").replaceWith(g);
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
