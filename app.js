/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semana: "", abierto: false, ocupado: false };

  /* ---------- Comunicación ---------- */
  const almacen = {
    leer() { try { return JSON.parse(localStorage.getItem("deporte-prueba") || "{}"); } catch (e) { return {}; } },
    escribir(d) { localStorage.setItem("deporte-prueba", JSON.stringify(d)); },
  };

  async function consultar(clave) {
    if (PRUEBA) {
      const d = almacen.leer();
      return { ok: true, semana: "Prueba", abierto: true, peticion: clave ? d[clave] || null : null };
    }
    const r = await fetch(URL_API + (clave ? "?clave=" + encodeURIComponent(clave) : ""), { cache: "no-store" });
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
    otras.replaceChildren(...["CAB", "ART"].map((u) => chip(u, est.unidad === u, () => elegirUnidad(u, ""))));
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
    for (const d of R.DIAS) {
      const s = document.createElement("span");
      s.className = "dia"; s.textContent = d; s.title = R.DIAS_LARGO[d];
      nodos.push(s);
    }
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
      const t = document.createElement("span"); t.textContent = clave; t.className = "u-" + clave;
      f.append(t);
    }
    return f;
  }

  function pintarAsignacion() {
    const a = est.asignacion;
    $("bloque-asig").hidden = !a;
    if (!a) return;
    const mia = est.unidad ? R.clave(est.unidad, est.cia) : "";
    const nodos = [document.createElement("span")];
    for (const d of R.DIAS) {
      const s = document.createElement("span");
      s.className = "dia"; s.textContent = d;
      nodos.push(s);
    }
    for (const v of R.VENTANAS) {
      const e = document.createElement("span");
      e.className = "ven";
      e.innerHTML = "<b>" + v.nombre + "</b>" + v.horas;
      nodos.push(e);
      for (const d of R.DIAS) {
        const c = R.casilla(d, v.id);
        const b = document.createElement("div");
        b.className = "celda res";
        b.dataset.id = c.id;
        const r = a[c.id];
        const nombre = R.DIAS_LARGO[d] + ", " + v.nombre.toLowerCase() + ": ";
        if (c.tipo === "LIBRE" || !r) {
          b.classList.add("libre"); b.textContent = "Libre";
          b.setAttribute("aria-label", nombre + "uso libre");
        } else if (r === "EMPATE") {
          b.classList.add("empate"); b.textContent = "…";
          b.setAttribute("aria-label", nombre + "pendiente de decisión");
        } else {
          const clave = r === "CAB" || r === "ART" ? r : "GT-" + r;
          b.appendChild(etiquetaUnidad(clave));
          if (clave === mia) b.classList.add("mia");
          b.setAttribute("aria-label", nombre + (clave.indexOf("GT-") === 0 ? "compañía " + r : r));
        }
        nodos.push(b);
      }
    }
    $("asig").replaceChildren(...nodos);
  }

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
