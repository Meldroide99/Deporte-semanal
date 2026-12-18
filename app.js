/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semanas: [], vista: null, semana: "", abierto: false, ocupado: false };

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
  function cabDia(d, fechas, cls) {
    const s = document.createElement(cls === "div" ? "div" : "span");
    s.className = "dia";
    s.title = R.DIAS_LARGO[d];
    s.textContent = d;
    if (fechas) { const n = document.createElement("small"); n.textContent = fechas.dias[d]; s.append(" ", n); }
    return s;
  }
  function chip(texto, activo, alPulsar) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = texto;
    b.setAttribute("aria-pressed", activo ? "true" : "false");
    b.onclick = alPulsar;
    return b;
  }

  function pintarUnidad() {
    const cias = $("cias"), otras = $("otras"), ciclos = $("ciclos");
    cias.replaceChildren(...R.CIAS_GT.map((c) => {
      const b = chip("", est.unidad === "GT" && est.cia === c, () => elegirUnidad("GT", c));
      b.classList.add("cia");
      b.setAttribute("aria-label", "Compañía " + c);
      const img = document.createElement("img");
      img.src = "img/banderas/" + c + ".webp"; img.alt = ""; img.width = 48; img.height = 32;
      const t = document.createElement("span"); t.textContent = c;
      b.append(img, t);
      return b;
    }));
    otras.replaceChildren(...["CAB", "ART"].map((u) => {
      const b = chip("", est.unidad === u, () => elegirUnidad(u, ""));
      b.classList.add("arma");
      b.appendChild(etiquetaUnidad(u));
      return b;
    }));
    $("bloque-ciclo").hidden = est.unidad !== "GT";
    ciclos.replaceChildren(...R.CICLOS.map((c) => chip(R.CICLOS_LARGO[c], est.ciclo === c, () => {
      if (!est.abierto) return;
      est.ciclo = c; recordar(); pintarUnidad(); pintarBarra();
    })));
  }

  function pintarRejilla() {
    const g = $("rejilla");
    g.classList.toggle("solo-lectura", !est.abierto);
    const nodos = [document.createElement("span")];
    const fechas = R.fechasSemana(est.semana);
    for (const d of R.DIAS) nodos.push(cabDia(d, fechas));
    const orden = R.ordenDelDia(est.sel);
    for (const v of R.VENTANAS) {
      const e = document.createElement("span");
      e.className = "ven";
      e.innerHTML = "<b>" + v.nombre + "</b>" + v.horas;
      nodos.push(e);
      for (const d of R.DIAS) {
        const c = R.casilla(d, v.id);
        const b = document.createElement("button");
        b.type = "button";
        b.className = "celda";
        b.dataset.id = c.id;
        const nombre = R.DIAS_LARGO[d] + ", " + v.nombre.toLowerCase();
        if (c.tipo === "LIBRE") {
          b.classList.add("libre"); b.textContent = "Libre"; b.disabled = true;
          b.setAttribute("aria-label", nombre + ": uso libre");
        } else {
          const lote = document.createElement("span");
          lote.textContent = c.tipo === "MAN" ? "G·C·N" : c.inst.join("·");
          b.appendChild(lote);
          for (const [i, u] of Object.entries(c.fijas)) {
            const f = document.createElement("span");
            f.className = "fija " + u; f.textContent = u + " " + i;
            b.appendChild(f);
          }
          const puede = R.pedible(est.unidad, c);
          const pedida = est.sel.includes(c.id);
          b.setAttribute("aria-pressed", pedida ? "true" : "false");
          b.disabled = !puede || (!est.abierto && !pedida);
          if (pedida && orden[c.id] > 1) {
            const o = document.createElement("span");
            o.className = "orden"; o.textContent = orden[c.id] + "ª";
            b.appendChild(o);
          }
          b.setAttribute("aria-label", nombre + ": " + (c.tipo === "MAN" ? "G, C y N" : c.inst.join(" y ")) + (pedida ? ", pedida" : ""));
          b.onclick = () => alternar(c.id);
        }
        nodos.push(b);
      }
    }
    g.replaceChildren(...nodos);
  }

  function etiquetaUnidad(clave) {
    const f = document.createDocumentFragment();
    if (clave.indexOf("GT-") === 0) {
      const cia = clave.slice(3);
      const img = document.createElement("img");
      img.src = "img/banderas/" + cia + ".webp"; img.alt = ""; img.className = "bandera";
      const t = document.createElement("span"); t.textContent = cia;
      f.append(img, t);
    } else {
      const img = document.createElement("img");
      img.src = "img/banderas/" + clave + ".webp"; img.alt = ""; img.className = "escudo";
      const t = document.createElement("span"); t.textContent = clave; t.className = "u-" + clave;
      f.append(img, t);
    }
    return f;
  }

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
    const g = $("asig");
    const nodos = [];
    const pon = (el, fila, col, alto) => { el.style.gridRow = fila + " / span " + (alto || 1); el.style.gridColumn = String(col); nodos.push(el); return el; };
    const span = (cls, txt) => { const e = document.createElement("div"); e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const fechas = R.fechasSemana(vista.semana);
    R.DIAS.forEach((d, k) => pon(cabDia(d, fechas, "div"), 1, 3 + k));
    R.VENTANAS.forEach((v, w) => {
      const top = 2 + w * 3;
      const ve = pon(span("ven"), top, 1, 3);
      ve.innerHTML = "<b>" + v.nombre + "</b>" + v.horas;
      R.INST.forEach((ins, i) => pon(span("ins", ins), top + i, 2));
      R.DIAS.forEach((d, k) => {
        const c = R.casilla(d, v.id), col = 3 + k;
        const etiqueta = (nombre) => R.DIAS_LARGO[d] + ", " + v.nombre.toLowerCase() + ", " + nombre;
        if (c.tipo === "LIBRE") { const e = pon(span("r libre", "Libre"), top, col, 3); e.setAttribute("aria-label", etiqueta("uso libre")); return; }
        const r = a[c.id] || "";
        const ganador = r === "" || r === "EMPATE" ? "" : (r === "CAB" || r === "ART" ? r : "GT-" + r);
        const celdaGanador = (fila, alto, insts) => {
          const e = pon(span("r"), fila, col, alto);
          if (r === "") { e.classList.add(c.tipo === "MAN" ? "libre" : "lote"); e.textContent = c.tipo === "MAN" ? "Libre" : ""; }
          else if (r === "EMPATE") { e.classList.add("empate"); e.textContent = "…"; }
          else { e.classList.add(ganador.indexOf("GT-") === 0 ? "gt" : ganador); e.appendChild(etiquetaUnidad(ganador)); if (ganador === mia) e.classList.add("mia"); }
          e.setAttribute("aria-label", etiqueta(insts + ": " + (r === "" ? "uso libre" : r === "EMPATE" ? "pendiente" : r)));
          const emp = !est.vista && est.empates && est.empates[c.id];
          if (emp) {
            e.classList.add("decidible"); e.tabIndex = 0; e.setAttribute("role", "button");
            e.dataset.casilla = c.id;
            e.onclick = () => abrirBocadillo(e, c.id, emp, r);
          }
        };
        if (c.tipo === "MAN") { celdaGanador(top, 3, "G, C y N"); return; }
        R.INST.forEach((ins, i) => {
          const fija = c.fijas[ins];
          if (fija) { const e = pon(span("r " + fija), top + i, col); e.appendChild(etiquetaUnidad(fija)); if (fija === mia) e.classList.add("mia"); e.setAttribute("aria-label", etiqueta(ins + ": " + fija)); }
          else celdaGanador(top + i, 1, ins);
        });
      });
    });
    g.replaceChildren(...nodos);
  }

  /* ---------- Bocadillo de empate (solo Balú, con su clave) ---------- */
  const CLAVE_BALU = "deporte-clave-balu";
  function cerrarBocadillo() { const b = $("bocadillo"); b.classList.remove("visible"); setTimeout(() => { b.hidden = true; }, 250); }
  function abrirBocadillo(celda, casilla, candidatos, actual) {
    const b = $("bocadillo");
    const [d, v] = casilla.split("-");
    const nodos = [];
    const t = document.createElement("div"); t.className = "b-titulo";
    t.textContent = R.DIAS_LARGO[d] + " · " + R.VENTANAS.find((x) => x.id === v).nombre;
    nodos.push(t);
    const fila = document.createElement("div"); fila.className = "b-opciones";
    for (const cand of candidatos) {
      const clave = cand === "CAB" || cand === "ART" ? cand : "GT-" + cand;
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
      est.asignacion = r.asignacion; est.empates = r.empates || est.empates; est.semanas = r.semanas || est.semanas;
      cerrarBocadillo(); pintarAsignacion();
      avisar(ganador ? "Asignada a " + ganador : "Empate de nuevo");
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
    $("resumen").textContent = falta ? "Falta el ciclo" : n === 0 ? "Ninguna ventana" : n === 1 ? "1 ventana" : n + " ventanas";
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
    if (est.unidad) pintarRejilla();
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
    est.empates = r.empates || null;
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
    if (i >= 0) est.sel.splice(i, 1); else est.sel.push(id);
    pintarRejilla(); pintarBarra();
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
    if (previa.unidad) {
      est.ciclo = previa.ciclo || "";
      await elegirUnidad(previa.unidad, previa.cia || "");
    } else pintar();
  })();
})();
