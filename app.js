/* Web de peticiones de deporte. Usa REGLAS (reglas.js) y API_URL (config.js). */
(function () {
  const R = window.REGLAS;
  const $ = (id) => document.getElementById(id);
  const URL_API = (window.API_URL || "").trim();
  const PRUEBA = !URL_API;

  const est = { unidad: "", cia: "", ciclo: "", sel: [], guardada: null, asignacion: null, semanas: [], vista: null, decidibles: null, pedidas: null, editar: false, moviendo: null, pincel: "", ediciones: 0, registro: [], borrador: {}, guardando: false, definitiva: false, tocado: false, turno: 0, semana: "", abierto: false, ocupado: false };

  /* ---------- Comunicación ---------- */
  const almacen = {
    leer() { try { return JSON.parse(localStorage.getItem("deporte-prueba") || "{}"); } catch (e) { return {}; } },
    escribir(d) { localStorage.setItem("deporte-prueba", JSON.stringify(d)); },
  };

  /** Mientras la Hoja responde, se deja elegir y marcar; al enviar, el servidor dice si el plazo está cerrado. */
  const puedePedir = () => est.abierto || (!est.cargado && !PRUEBA);

  async function consultar(clave, semana) {
    if (PRUEBA) {
      const d = almacen.leer();
      return { ok: true, semana: "Prueba", abierto: true, peticion: clave ? d[clave] || null : null, semanas: [] };
    }
    const q = [];
    if (clave) q.push("clave=" + encodeURIComponent(clave));
    if (semana) q.push("semana=" + encodeURIComponent(semana));
    const marca = est.ediciones; // si Balú edita mientras llega la respuesta, esta respuesta ya es vieja
    const r = await fetch(URL_API + (q.length ? "?" + q.join("&") : ""), { cache: "no-store" });
    const j = await r.json();
    if (j && typeof j === "object") Object.defineProperty(j, "_marca", { value: marca });
    return j;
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

  const ESCUDO_CIA = ["A", "D"];
  function bandera(cia) {
    // A (Eslovenia) y D (Portugal) llevan escudo de compañía, no bandera (Balú, 26-12-2026): se ve entero
    const img = el("img", "bandera" + (ESCUDO_CIA.includes(cia) ? " escudo-cia" : "")); img.src = "img/banderas/" + cia + ".webp?v=2"; img.alt = ""; img.draggable = false; return img;
  }
  function escudo(u) {
    const img = el("img", "escudo"); img.src = "img/banderas/" + u + ".webp"; img.alt = ""; img.draggable = false; return img;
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
      if (!puedePedir()) return;
      est.ciclo = c; est.tocado = true; recordar(); pintarUnidad(); pintarBarra();
    })));
  }


  /**
   * Rejilla de la semana: columnas = días; filas = una por instalación en cada ventana.
   * pinta(celda, c) rellena cada casilla pedible. cabeza(d) y pie(d) añaden lo propio de cada modo.
   */
  function rejilla(fechas, pinta, cabeza, pie, todas) {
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
          if (todas) { e = el("button", "celda"); e.type = "button"; e.dataset.id = c.id; e.setAttribute("aria-label", nombre); pinta(e, c, v); }
          else if (c.tipo === "LIBRE") { e = el("div", "celda libre", i === 0 ? "Libre" : ""); e.setAttribute("aria-label", nombre + ": uso libre"); }
          // Fija de CAB o ART: también se pide, para compartirla con ellos (Balú, 22-12-2026)
          else if (c.tipo === "FIJA") { e = el("button", "celda fija comparte " + c.fija); e.type = "button"; e.dataset.id = c.id; e.setAttribute("aria-label", nombre + ": " + c.fija + ", compartir"); e.append(etiquetaUnidad(c.fija)); pinta(e, c, v); }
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
      b.disabled = !puedePedir() && !pedida;
      // Quién más la ha pedido (para negociar o compartir): se ve sin tocar la casilla
      const otras = String((est.pedidas || {})[c.id] || "").split(/,\s*/).filter((x) => x && x !== est.cia);
      if (otras.length) {
        const o = el("span", "otras");
        for (const x of otras) o.append(etiquetaUnidad(claveUnidad(x)));
        b.append(o);
        b.setAttribute("aria-label", b.getAttribute("aria-label") + ", también la pide " + otras.join(", "));
      }
      b.onclick = () => alternar(c.id);
    };
    const cabeza = (h, d) => { const x = el("i", "cuenta" + ((n[d] || 0) >= lim ? " lleno" : ""), (n[d] || 0) + "/" + lim); h.append(x); };
    const pie = (d) => {
      const id = d + "-SIN";
      const b = el("button", "celda sin-inst");
      b.type = "button"; b.dataset.id = id;
      b.setAttribute("aria-label", R.DIAS_LARGO[d] + ": sin instalación");
      b.setAttribute("aria-pressed", est.sel.includes(id) ? "true" : "false");
      b.disabled = !puedePedir() && !est.sel.includes(id);
      b.append(el("i", "caja"));
      b.onclick = () => alternar(id);
      return b;
    };
    const g = rejilla(fechas, pinta, cabeza, pie);
    g.id = "rejilla";
    const pp = $("prioridades-pet");
    if (pp.dataset.semana !== String(est.semana)) { pp.dataset.semana = String(est.semana); cuerpoPrioridades(pp, $("prioridades-pet-cuerpo"), est.semana); }
    g.classList.toggle("solo-lectura", !puedePedir());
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
      if (est.asignacion && est.definitiva) $("t-asig").append(" ", el("small", "definitiva", "Definitiva"));
      else if (est.asignacion && est.abierto) $("t-asig").append(" ", el("small", "provisional", "Provisional · plazo abierto"));
      if (est.asignacion && sinGuardar() && !est.editar) $("t-asig").append(" ", el("small", "provisional", "Cambios sin guardar"));
      if (est.asignacion) vista = { semana: est.semana, asignacion: est.asignacion, actual: true, editable: !est.definitiva, registro: est.registro };
      else vacio = !est.cargado ? "" : "Aún no hay asignación de esta semana.";
    } else {
      $("t-asig").textContent = "Histórico";
      if (est.vista && sinGuardar() && !est.editar) $("t-asig").append(" ", el("small", "provisional", "Cambios sin guardar"));
      if (!est.semanas.length) vacio = est.cargado ? "Aún no hay semanas archivadas." : "";
      else if (!est.vista) { verSemana(est.semanas[0]); return; }
      else vista = Object.assign(est.vista, { editable: true });
    }
    $("vacio-asig").hidden = !vacio;
    $("vacio-asig").textContent = vacio;
    $("asig").hidden = !vista;
    $("editar").hidden = true;
    $("final").hidden = true;
    if (!vista) { pintarBandeja(false); pintarRegistro(null); pintarPrioridades(false); }
    document.querySelector("#bloque-asig .leyenda").hidden = !vista;
    $("bloque-asig").querySelector(".imprimir:not(#editar)").hidden = !vista;
    if (!vista) return;
    const a = vista.asignacion || {};
    const mia = est.unidad ? R.clave(est.unidad, est.cia) : "";
    const fechas = R.fechasSemana(vista.semana);
    const dec0 = vista.actual && est.decidibles ? est.decidibles : {};
    const ped = (vista.actual ? est.pedidas : vista.pedidas) || {};
    // Candidatas de un empate: las del servidor o, si no llegan (histórico), quien pidió la casilla. Nunca «…» a secas.
    const dec = new Proxy(dec0, { get: (o, id) => o[id] || (ped[id] ? String(ped[id]).split(/,\s*/).filter(Boolean) : undefined) });
    const ciclo = (cia) => a["CICLO-" + cia] ? R.CICLOS_LARGO[a["CICLO-" + cia]] || a["CICLO-" + cia] : "";
    const conCiclo = (cia) => { const f = etiquetaUnidad("GT-" + cia); const c = ciclo(cia); if (c) f.append(el("small", "ciclo", c)); return f; };
    const pinta = (b, c) => {
      const r = valorCasilla(a, c);
      const ed = est.editar && vista.editable;
      b.disabled = !ed;
      if (r === "") {
        if (c.tipo === "LIBRE") { b.classList.add("libre"); if (c.inst === "G") b.append(el("span", "rot", "Libre")); }
        else b.classList.add("vacia");
      }
      else if (r === "EMPATE") { b.classList.add("empate"); for (const x of dec[c.id] || []) { const m = el("span", "mini"); m.append(etiquetaUnidad(claveUnidad(x))); const cc = ciclo(x); if (cc) m.append(el("small", "ciclo", cc)); b.append(m); } if (!dec[c.id]) b.append(el("span", "rot", "Pendiente")); }
      else if (r.indexOf(",") > 0) {
        b.classList.add("varias");
        for (const u of unidades(r)) {
          const m = el("span", "mini u-" + u);
          m.append(etiquetaUnidad(claveUnidad(u)));
          const cc = ciclo(u); if (cc) m.append(el("small", "ciclo", cc)); // ciclo de cada unidad, en pequeño
          if (ed) m.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); empezarArrastre(ev, u, c.id, m); });
          b.append(m);
        }
      }
      else if (r === "CAB" || r === "ART") { b.classList.add("fija", r); b.append(etiquetaUnidad(r)); }
      else { b.classList.add("gt"); b.append(conCiclo(r)); if ("GT-" + r === mia) b.classList.add("mia"); }
      b.setAttribute("aria-label", b.getAttribute("aria-label") + ": " + (r === "" ? "uso libre" : r === "EMPATE" ? "pendiente" : r));
      const cand = dec[c.id];
      if (cand && r === "" && !ed) b.append(el("i", "mas", "+"));
      if (!ed) {
        // Sin editar: tocar una casilla ocupada dice qué unidades hay (Balú, 27-12-2026; en el móvil no caben los nombres)
        const quien = r === "EMPATE" ? dec[c.id] || [] : unidades(r);
        if (quien.length) { b.disabled = false; b.classList.add("info"); b.onclick = (ev) => { ev.stopPropagation(); verCasilla(b, c.id, quien, r === "EMPATE", ciclo); }; }
        return;
      }
      b.classList.add("decidible");
      const ocupada = r && r !== "EMPATE";
      if (ocupada) {
        b.classList.add("ocupada");
        const x = el("span", "quitar", "×");
        x.setAttribute("role", "button");
        x.setAttribute("aria-label", "Quitar " + r);
        x.onclick = (ev) => { ev.stopPropagation(); if (sinClic) return; cambiar([{ casilla: c.id, ganador: "Libre" }], "Quitada " + unidades(r).join(" y ")); };
        b.append(x);
        b.addEventListener("pointerdown", (ev) => empezarArrastre(ev, unidades(r)[0], c.id, b));
      } else if (r !== "EMPATE") b.append(el("i", "mas", "+"));
      if (r === "EMPATE") {
        // Empate al editar: cada candidata se puede arrastrar; tocar la casilla abre el menú para decidir
        b.classList.add("empate-ed");
        b.querySelectorAll(".mini").forEach((m, k) => { const u = (dec[c.id] || [])[k]; if (u) m.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); empezarArrastre(ev, u, c.id, m); }); });
      }
      if (est.moviendo && est.moviendo.casilla === c.id) b.classList.add("moviendo");
      b.onclick = () => { if (!sinClic) pulsarCasilla(b, c.id, cand || [], r); };
    };
    const pie = (d) => {
      const id = d + "-SIN";
      const lista = unidades(a["SIN-" + d] || "");
      const ed = est.editar && vista.editable;
      const e = el("button", "celda sin-res");
      e.type = "button"; e.dataset.id = id; e.disabled = !ed;
      for (const c of lista) {
        const s = el("span", "sin-cia");
        s.append(etiquetaUnidad(claveUnidad(c)));
        const cc = ciclo(c); if (cc) s.append(el("small", "ciclo", cc));
        if (ed) s.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); empezarArrastre(ev, c, id, s); });
        e.append(s);
      }
      e.setAttribute("aria-label", R.DIAS_LARGO[d] + ": sin instalación " + (lista.join(", ") || "nadie"));
      if (!ed && lista.length) { e.disabled = false; e.classList.add("info"); e.onclick = (ev) => { ev.stopPropagation(); verCasilla(e, id, lista, false, ciclo); }; }
      if (ed) {
        e.classList.add("decidible");
        if (lista.length) {
          const x = el("span", "quitar", "×");
          x.setAttribute("role", "button");
          x.setAttribute("aria-label", "Quitar todas de sin instalación");
          x.onclick = (ev) => { ev.stopPropagation(); if (sinClic) return; cambiar([{ casilla: id, ganador: "Libre" }], "Sin instalación vacía"); };
          e.append(x);
        } else e.append(el("i", "mas", "+"));
        e.onclick = () => { if (!sinClic) pulsarCasilla(e, id, [], lista.join(",")); };
      }
      return e;
    };
    const editable = !!vista.editable && !PRUEBA;
    $("final").hidden = !editable || !vista.actual;
    $("editar").hidden = !editable;
    if (!editable) { est.editar = false; est.moviendo = null; est.pincel = ""; }
    $("editar").setAttribute("aria-pressed", est.editar ? "true" : "false");
    $("editar").textContent = est.editar ? "Salir" : "Editar";
    pintarBandeja(est.editar && editable);
    pintarPrioridades(true); // siempre a la izquierda de la tabla (Balú, 28-12-2026)
    pintarRegistro(editable ? vista.registro : null);
    const g = rejilla(fechas, pinta, null, pie, true);
    g.id = "asig";
    g.classList.toggle("editando", est.editar);
    g.classList.add("resultado");
    $("asig").replaceWith(g);
  }

  /* ---------- Bocadillo: Balú decide empates y da casillas libres (con su clave) ---------- */
  let ocultar;
  function cerrarBocadillo() { const b = $("bocadillo"); b.classList.remove("visible"); clearTimeout(ocultar); ocultar = setTimeout(() => { b.hidden = true; }, 250); }
  /** Pulsar una casilla del resultado: si hay una ficha en movimiento, la deja aquí; si no, abre el bocadillo. */
  function pulsarCasilla(celda, casilla, candidatos, actual) {
    if (est.pincel) { const u = est.pincel, us = unidades(actual); cambiar([{ casilla, ganador: juntar(alternar1(us, u)) }], u + (us.includes(u) ? " quitada de " : " en ") + nombreCasilla(casilla)); return; }
    const m = est.moviendo;
    if (m) {
      est.moviendo = null;
      if (m.casilla === casilla) { pintarAsignacion(); return; }
      cambiar(trasladar(m.ganador, m.casilla, casilla), "Movida a " + nombreCasilla(casilla));
      return;
    }
    abrirBocadillo(celda, casilla, candidatos, actual);
  }

  /** Solo lectura: qué unidades hay en una casilla, con su nombre y su ciclo. */
  function verCasilla(celda, casilla, lista, pendiente, ciclo) {
    const nombreLargo = (u) => (u === "CAB" ? "Caballería" : u === "ART" ? "Artillería" : "Compañía " + u);
    const filas = lista.map((u) => {
      const f = el("div", "b-unidad");
      f.append(etiquetaUnidad(claveUnidad(u)), el("span", "b-un-nom", nombreLargo(u)));
      const cc = ciclo(u); if (cc) f.append(el("small", "ciclo", cc));
      return f;
    });
    const nodos = [el("div", "b-titulo", nombreCasilla(casilla))];
    if (pendiente) nodos.push(el("div", "b-nota", "Pendiente: la piden varias"));
    mostrarBocadillo(celda, nodos.concat(filas));
  }
  function nombreCasilla(casilla) {
    const [d, v, ins] = casilla.split("-");
    if (v === "SIN") return R.DIAS_LARGO[d] + " · Sin instalación";
    return R.DIAS_LARGO[d] + " · " + R.VENTANAS.find((x) => x.id === v).nombre + " · " + R.INST_LARGO[ins];
  }

  /** Bocadillo de Balú: dar la casilla a una compañía, dejarla libre, volver a lo automático o mover la ficha. */
  function abrirBocadillo(celda, casilla, candidatos, actual) {
    const b = $("bocadillo");
    const nodos = [el("div", "b-titulo", nombreCasilla(casilla))];
    const pedida = (est.pedidas && est.pedidas[casilla]) || "";
    if (pedida || candidatos.length) nodos.push(el("div", "b-nota", pedida ? "Pedida por " + pedida : "Sin instalación: " + candidatos.join(", ")));
    const toca = quienToca(casilla, pedida ? pedida.split(/,\s*/) : candidatos);
    if (toca) nodos.push(el("div", "b-nota b-prioridad", toca));
    const fila = el("div", "b-opciones");
    const us = unidades(actual);
    const ocupada = us.length === 1 ? us[0] : "";
    for (const cia of R.UNIDADES_EDITAR) {
      // Cada unidad se marca o desmarca: puede haber varias en la misma casilla
      const o = chip("", us.includes(cia), () => {
        cambiar([{ casilla, ganador: juntar(alternar1(us, cia)) }], (us.includes(cia) ? "Quitada " : "Añadida ") + cia);
        const nueva = document.querySelector('#asig [data-id="' + casilla + '"]');
        if (nueva) abrirBocadillo(nueva, casilla, candidatos, valorCasilla(asigEd(), R.leerId(casilla)));
      });
      o.classList.add("cia");
      if (candidatos.includes(cia) || pedida.split(/,\s*/).includes(cia)) o.classList.add("pidio");
      o.setAttribute("aria-label", "Dar a " + cia);
      o.appendChild(etiquetaUnidad(claveUnidad(cia)));
      fila.appendChild(o);
    }
    nodos.push(fila);
    const acc = el("div", "b-acciones");
    const libre = chip(us.length > 1 ? "Quitar todas" : "Uso libre", false, () => cambiar([{ casilla, ganador: "Libre" }], "Uso libre"));
    libre.setAttribute("aria-label", "Dejar libre");
    acc.append(libre);
    if (ocupada) {
      const mover = chip("Mover", false, () => { est.moviendo = { casilla, ganador: ocupada }; cerrarBocadillo(); pintarAsignacion(); avisar("Toca el destino"); });
      mover.setAttribute("aria-label", "Mover ficha");
      acc.append(mover);
    }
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
    if (!ev.target.isConnected) return; // el bocadillo se redibujó con el clic (marcar varias unidades)
    if (!b.hidden && !b.contains(ev.target) && !ev.target.closest(".decidible")) cerrarBocadillo();
  });
  const AUTOR = "deporte-autor";
  function entrarEdicion() { est.editar = true; est.moviendo = null; est.pincel = ""; cerrarBocadillo(); pintarAsignacion(); }
  $("editar").onclick = (ev) => {
    ev.stopPropagation();
    if (est.editar) {
      if (sinGuardar()) { guardar().then((ok) => { if (ok) { est.editar = false; est.moviendo = null; est.pincel = ""; cerrarBocadillo(); pintarAsignacion(); } }); return; }
      est.editar = false; est.moviendo = null; est.pincel = ""; cerrarBocadillo(); pintarAsignacion(); return;
    }
    if (localStorage.getItem(AUTOR)) { entrarEdicion(); return; }
    // Una sola vez: quién edita, para el registro de cambios
    const f = el("form", "b-entrar");
    // Desplegable de unidades (Balú, 19-12-2026): más fácil que escribir
    const i = el("select", "b-clave selector"); i.id = "autor"; i.setAttribute("aria-label", "Unidad");
    const vacia = el("option", "", "Elige tu unidad"); vacia.value = ""; vacia.disabled = true; vacia.selected = true; i.append(vacia);
    for (const u of R.UNIDADES_EDITAR.concat("Balú")) { const o = el("option", "", u === "CAB" || u === "ART" || u === "Balú" ? u : "Compañía " + u); o.value = u; i.append(o); }
    const ok = el("button", "boton", "Entrar"); ok.type = "submit";
    f.append(i, ok);
    f.onsubmit = (e2) => {
      e2.preventDefault();
      const n = i.value;
      if (!n) { i.focus(); return; }
      localStorage.setItem(AUTOR, n);
      entrarEdicion();
    };
    mostrarBocadillo($("editar"), [el("div", "b-titulo", "¿Qué unidad edita?"), el("div", "b-nota", "Sale en el registro de cambios."), f]);
    setTimeout(() => i.focus(), 50);
  };

  /* ---------- Edición directa: arrastrar, quitar (×), añadir desde la bandeja ---------- */
  const claveUnidad = (u) => (u === "CAB" || u === "ART" ? u : "GT-" + u);
  /** Valor que se ve en una casilla: lo que dice la asignación o, si no figura, la fija de siempre. */
  const unidades = (v) => (v && v !== "EMPATE" ? v.split(",").filter(Boolean) : []);
  const juntar = (us) => (us.length ? us.join(",") : "Libre");
  const alternar1 = (us, u) => (us.includes(u) ? us.filter((x) => x !== u) : us.concat(u));
  /** Lleva una unidad de una casilla a otra. En el destino se añade a las que ya hay. origen "" = desde la bandeja. */
  function trasladar(unidad, origen, destino) {
    const a = asigEd() || {};
    const val = (id) => valorCasilla(a, R.leerId(id));
    const d = unidades(val(destino));
    const cambios = [{ casilla: destino, ganador: juntar(d.includes(unidad) ? d : d.concat(unidad)) }];
    if (origen) {
      // Desde un empate: quedan las demás candidatas
      const vo = val(origen);
      const us = vo === "EMPATE" ? ((est.decidibles && est.decidibles[origen]) || []) : unidades(vo);
      cambios.unshift({ casilla: origen, ganador: juntar(us.filter((x) => x !== unidad)) });
    }
    return cambios;
  }
  /** Clave de una casilla dentro de la asignación: "L-SIN" se guarda como "SIN-L". */
  const claveA = (id) => (/-SIN$/.test(id) ? "SIN-" + id.split("-")[0] : id);
  function valorCasilla(a, c) {
    if (c && c.sin) return (a && a["SIN-" + c.dia]) || ""; return a && c.id in a ? a[c.id] || "" : c.fija || ""; }

  /** Registro pequeño de cambios (quién y qué), a la izquierda de la tabla. */
  function pintarRegistro(registro) {
    const d = $("registro");
    const lista = registro || [];
    d.hidden = !lista.length;
    if (!lista.length) return;
    if (!d.dataset.iniciado) { d.open = matchMedia("(min-width: 900px)").matches; d.dataset.iniciado = "1"; }
    d.querySelector("summary").textContent = "Cambios (" + lista.length + ")";
    const corto = (id) => { const [dd, v, ins] = id.split("-"); return v === "SIN" ? dd + " · Sin inst." : dd + " · " + (R.VENTANAS.find((x) => x.id === v) || { nombre: v }).nombre + " · " + (R.INST_LARGO[ins] || ins); };
    const hora = (t) => { const f = new Date(t); return isNaN(f) ? "" : ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][f.getDay()] + " " + String(f.getHours()).padStart(2, "0") + ":" + String(f.getMinutes()).padStart(2, "0"); };
    $("registro-lista").replaceChildren(...lista.map((x) => {
      const li = el("li");
      li.append(el("span", "rg-cuando", hora(x.t) + " · " + x.quien));
      if (x.accion === "Final") li.append(el("span", "rg-que rg-final", "Cerró la semana"));
      else for (const parte of x.detalle.split("; ").filter(Boolean)) {
        const [id, val] = parte.split(" → ");
        li.append(el("span", "rg-que", corto(id) + " → " + (val === "Libre" ? "libre" : (val || "").replace(/,/g, ", "))));
      }
      // Desempates: quién empataba, regla aplicada, resultado e incidencia
      for (const n of String(x.nota || "").split("; ").filter(Boolean)) {
        const m = n.match(/^Desempate (\S+): (.*)$/);
        li.append(el("span", "rg-desempate" + (/distinto/.test(n) ? " rg-aviso" : ""), m ? "Desempate " + corto(m[1]) + ": " + m[2] : n));
      }
      return li;
    }));
  }

  /** Chuleta de prioridades por ventana, bajo la bandeja, para decidir de un vistazo. */
  function pintarPrioridades(ver) {
    const p = $("prioridades");
    p.hidden = !ver;
    if (!ver || (p.childElementCount && p.dataset.semana === semEd())) return;
    p.dataset.semana = semEd();
    cuerpoPrioridades(p, $("prioridades-cuerpo"), semEd());
  }

  /** Prioridades por franja y rotación de la semana (petición y semana actual, a la izquierda de la tabla). */
  function cuerpoPrioridades(p, cuerpo, semana) {
    const fila = (nombre, horas, orden) => {
      const f = el("div", "pr-fila");
      f.append(el("b", "", nombre), el("span", "pr-horas", horas));
      const o = el("span", "pr-orden");
      orden.forEach((x, i) => { if (i) o.append(el("i", "", "›")); o.append(el("span", i === 0 ? "pr-1" : "", x)); });
      f.append(o);
      return f;
    };
    if (!p.dataset.iniciado) { p.open = matchMedia("(min-width: 900px)").matches; p.dataset.iniciado = "1"; }
    cuerpo.replaceChildren(
      ...R.VENTANAS.map((v) => fila(v.nombre, v.horas, v.id === "FIN" ? ["Support", "resto igual"] : R.PRIORIDAD[v.id].map((c) => R.CICLOS_LARGO[c]))),
      fila("Mismo ciclo", "rotación de esta semana", R.rotacion(semana)),
      el("div", "pr-nota", "La primera pasa al final cada semana. Cada desempate queda en «Cambios»."));
  }

  /** Para el menú de una casilla: a quién le toca por ciclo entre las que la pidieron. */
  function quienToca(casilla, cias) {
    const a = asigEd() || {};
    const v = casilla.split("-")[1];
    const con = cias.map((c) => ({ c, ciclo: a["CICLO-" + c] || "" })).filter((x) => x.ciclo);
    if (con.length < 2 || !R.PRIORIDAD[v]) return "";
    con.sort((x, y) => R.rango(v, x.ciclo) - R.rango(v, y.ciclo));
    const mejor = R.rango(v, con[0].ciclo);
    const primeros = con.filter((x) => R.rango(v, x.ciclo) === mejor);
    if (primeros.length > 1 && primeros.some((x) => x.ciclo !== primeros[0].ciclo)) return "Misma prioridad (" + primeros.map((x) => x.c).join(", ") + "): decides tú";
    if (primeros.length > 1) {
      // Mismo ciclo: manda la rotación semanal (Balú, 28-12-2026)
      const rot = R.rotacion(semEd());
      primeros.sort((x, y) => rot.indexOf(x.c) - rot.indexOf(y.c));
      return "Prioridad: " + primeros[0].c + " (mismo ciclo; rotación " + rot.join(" › ") + ")";
    }
    return "Prioridad: " + con[0].c + " (" + R.CICLOS_LARGO[con[0].ciclo] + ")";
  }

  function pintarBandeja(ver) {
    const b = $("bandeja");
    b.hidden = !ver;
    if (!ver) { b.replaceChildren(); return; }
    b.style.top = ($("cabecera").offsetHeight + 6) + "px"; // fija bajo la cabecera al bajar por la semana
    const n = sinGuardar();
    const g = el("button", "boton guardar" + (n ? " pendiente" : ""), est.guardando ? "Guardando…" : n ? "Guardar · " + n : "Guardado");
    g.type = "button"; g.id = "guardar"; g.disabled = !n || est.guardando;
    g.onclick = () => guardar();
    const acc = el("div", "acciones-edicion");
    acc.append(g);
    b.replaceChildren(acc, ...R.UNIDADES_EDITAR.map((u) => {
      const f = el("button", "ficha" + (est.pincel === u ? " activa" : ""));
      f.type = "button";
      f.setAttribute("aria-pressed", est.pincel === u ? "true" : "false");
      f.setAttribute("aria-label", "Poner " + u);
      f.append(etiquetaUnidad(claveUnidad(u)));
      f.addEventListener("pointerdown", (ev) => empezarArrastre(ev, u, "", f));
      f.onclick = () => { if (sinClic) return; est.pincel = est.pincel === u ? "" : u; est.moviendo = null; cerrarBocadillo(); pintarAsignacion(); if (est.pincel) avisar("Toca las casillas para poner " + u); };
      return f;
    }));
  }

  let sinClic = false;
  /** Arrastre con ratón o dedo. origen "" = desde la bandeja (añadir). */
  function empezarArrastre(ev, unidad, origen, fuente) {
    if (ev.button > 0) return;
    const x0 = ev.clientX, y0 = ev.clientY;
    let fantasma = null, sobre = null, px = x0, py = y0, bucle = 0;
    const buscar = () => {
      const bajo = document.elementFromPoint(px, py);
      const c = bajo && bajo.closest("#asig .celda[data-id]");
      if (sobre !== c) { if (sobre) sobre.classList.remove("destino"); sobre = c; if (c) c.classList.add("destino"); }
    };
    // Cerca del borde de la pantalla, la página se desplaza sola
    const desplazar = () => {
      // Franja de arriba: justo bajo la bandeja (sobre la bandeja no se desplaza). Franja de abajo: el borde inferior.
      const m = 56, borde = Math.max(0, $("bandeja").getBoundingClientRect().bottom), arriba = borde + m;
      const v = py > borde && py < arriba ? -(arriba - py) / 3 : py > innerHeight - m ? (py - innerHeight + m) / 3 : 0;
      if (v) { scrollBy(0, v); buscar(); }
      bucle = requestAnimationFrame(desplazar);
    };
    const mover = (e) => {
      if (!fantasma) {
        if (Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
        fantasma = el("div", "fantasma");
        fantasma.append(etiquetaUnidad(claveUnidad(unidad)));
        document.body.append(fantasma);
        document.body.classList.add("arrastrando");
        fuente.classList.add("origen");
        cerrarBocadillo();
        bucle = requestAnimationFrame(desplazar);
      }
      e.preventDefault();
      px = e.clientX; py = e.clientY;
      fantasma.style.transform = "translate(" + px + "px," + py + "px)";
      buscar();
    };
    const fin = () => {
      removeEventListener("pointermove", mover);
      removeEventListener("pointerup", soltar);
      removeEventListener("pointercancel", fin);
      cancelAnimationFrame(bucle);
      if (!fantasma) return;
      fantasma.remove();
      document.body.classList.remove("arrastrando");
      fuente.classList.remove("origen");
      if (sobre) sobre.classList.remove("destino");
      sinClic = true; setTimeout(() => { sinClic = false; }, 0);
    };
    const soltar = () => {
      const destino = sobre && sobre.dataset.id;
      const hubo = !!fantasma;
      fin();
      if (!hubo || !destino || destino === origen) return;
      cambiar(trasladar(unidad, origen, destino), unidad + (origen ? " movida a " : " en ") + nombreCasilla(destino));
    };
    addEventListener("pointermove", mover, { passive: false });
    addEventListener("pointerup", soltar);
    addEventListener("pointercancel", fin);
  }

  document.addEventListener("dragstart", (e) => { if (e.target.closest && e.target.closest("#asig, #bandeja")) e.preventDefault(); });

  /** Aplica los cambios en pantalla al momento y los guarda en la Hoja por orden. Con «Deshacer». */
  /* Los cambios de Balú se quedan en pantalla (borrador) hasta que pulsa Guardar. El borrador sobrevive a recargar. */
  // Semana que se edita: la actual o la del histórico que se está viendo (Balú, 21-12-2026)
  const enHist = () => ruta() === "historico" && !!est.vista;
  const semEd = () => (enHist() ? est.vista.semana : est.semana);
  const asigEd = () => (enHist() ? est.vista.asignacion || (est.vista.asignacion = {}) : est.asignacion);
  const claveBorrador = (s) => "deporte-borrador-" + (s || semEd());
  function leerBorrador(s) { try { return JSON.parse(localStorage.getItem(claveBorrador(s)) || "{}"); } catch (e) { return {}; } }
  function escribirBorrador() {
    if (Object.keys(est.borrador).length) localStorage.setItem(claveBorrador(), JSON.stringify(est.borrador));
    else localStorage.removeItem(claveBorrador());
  }
  /** Pone el borrador encima de lo que dice la Hoja. */
  function superponerBorrador(a = est.asignacion, s = est.semana) {
    const b = leerBorrador(s);
    if (s === semEd()) est.borrador = b;
    if (!a) return;
    for (const [casilla, g] of Object.entries(b)) if (g !== "") a[claveA(casilla)] = g === "Libre" ? "" : g;
  }
  const sinGuardar = () => Object.keys(est.borrador).length;

  function cambiar(cambios, mensaje, sinDeshacer) {
    const a = asigEd() || {};
    const inversos = cambios.map((x) => {
      const v = valorCasilla(a, R.leerId(x.casilla));
      return { casilla: x.casilla, ganador: v === "" ? "Libre" : v === "EMPATE" ? "" : v, local: v };
    });
    for (const x of cambios) {
      const k = claveA(x.casilla);
      a[k] = x.ganador === "Libre" ? "" : x.ganador === "" ? (x.local != null ? x.local : a[k]) : x.ganador;
      est.borrador[x.casilla] = x.ganador;
    }
    escribirBorrador();
    if (enHist()) est.vista.asignacion = a; else est.asignacion = a;
    est.moviendo = null; est.ediciones++;
    cerrarBocadillo(); pintarAsignacion();
    avisar(mensaje, sinDeshacer ? null : () => cambiar(inversos, "Deshecho", true));
  }

  /** Manda a la Hoja todos los cambios sin guardar, de una vez. */
  async function guardar() {
    const lista = Object.entries(est.borrador).map(([casilla, ganador]) => ({ casilla, ganador }));
    if (!lista.length) return true;
    if (est.guardando) return false;
    est.guardando = true; pintarBandeja(est.editar);
    const marca = est.ediciones;
    const hist = enHist(), vista = est.vista;
    try {
      const r = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "decidir", semana: hist ? vista.semana : est.semana, autor: localStorage.getItem(AUTOR) || "", cambios: lista }) }).then((x) => x.json());
      if (!r.ok) {
        avisar("No guardado: " + (r.error || "error"));
        return false;
      }
      for (const c of lista) if (est.borrador[c.casilla] === c.ganador) delete est.borrador[c.casilla]; // lo cambiado mientras se guardaba sigue pendiente
      escribirBorrador();
      if (hist) {
        if (r.historico) { vista.registro = r.historico.registro; if (marca === est.ediciones) vista.asignacion = r.historico.asignacion; }
        est.semanas = r.semanas || est.semanas;
        avisar("Guardado");
        return true;
      }
      est.decidibles = r.decidibles || est.decidibles; est.pedidas = r.pedidas || est.pedidas; est.semanas = r.semanas || est.semanas;
      est.registro = r.registro || est.registro;
      if (r.asignacion && marca === est.ediciones) est.asignacion = r.asignacion;
      avisar("Guardado");
      return true;
    } catch (e) { avisar("Sin conexión: no guardado"); return false; }
    finally { est.guardando = false; if (!document.body.classList.contains("arrastrando")) pintarAsignacion(); }
  }

  /** Final: guarda, cierra el plazo y marca la semana como definitiva. */
  function pedirFinal(boton) {
    const f = el("form", "b-entrar");
    const clave = el("input", "b-clave"); clave.type = "password"; clave.id = "clave-final"; clave.placeholder = "Contraseña"; clave.autocomplete = "current-password";
    const ok = el("button", "boton", "Cerrar la semana"); ok.type = "submit";
    f.append(clave, ok);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!clave.value.trim()) { clave.focus(); return; }
      ok.disabled = true;
      try {
        const c = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "clave", claveBalu: clave.value.trim() }) }).then((x) => x.json());
        if (!c.ok) { avisar(c.error === "Clave incorrecta" ? "Contraseña incorrecta" : c.error || "No se pudo comprobar"); clave.select(); ok.disabled = false; return; }
        if (!(await guardar())) { ok.disabled = false; return; }
        const r = await fetch(URL_API, { method: "POST", body: JSON.stringify({ accion: "finalizar", claveBalu: clave.value.trim(), autor: localStorage.getItem(AUTOR) || "Balú" }) }).then((x) => x.json());
        if (!r.ok) { avisar("No cerrada: " + (r.error || "error")); ok.disabled = false; return; }
        // Final cierra la semana y el servidor abre la siguiente: se muestra ya la nueva
        localStorage.removeItem(claveBorrador());
        est.ediciones++; est.vista = null;
        aplicar(r);
        est.editar = false; est.pincel = ""; cerrarBocadillo(); pintar();
        avisar(r.aviso ? "Semana " + r.cerrada + " cerrada. " + r.aviso : r.semana !== r.cerrada ? "Semana " + r.cerrada + " cerrada · abierta la " + r.semana : "Semana definitiva");
      } catch (x) { avisar("Sin conexión"); ok.disabled = false; }
    };
    mostrarBocadillo(boton, [el("div", "b-titulo", "Cerrar la semana"), el("div", "b-nota", "Guarda los cambios, archiva la semana como definitiva y abre la siguiente con el plazo abierto."), f]);
    setTimeout(() => clave.focus(), 50);
  }
  $("final").onclick = (ev) => { ev.stopPropagation(); pedirFinal($("final")); };
  addEventListener("beforeunload", (e) => { if (sinGuardar()) { e.preventDefault(); e.returnValue = ""; } });

  async function verSemana(semana) {
    if (!semana || (est.vista && est.vista.semana === semana)) return;
    if (est.vista && sinGuardar() && !(await guardar())) { pintarSelector(); return; } // no se pierde lo editado
    try {
      const r = await consultar("", semana);
      est.semanas = r.semanas || est.semanas;
      est.vista = r.historico && r.historico.asignacion ? r.historico : { semana, asignacion: {} };
    } catch (e) { avisar("Sin conexión"); return; }
    est.editar = false; est.moviendo = null; est.pincel = ""; cerrarBocadillo();
    superponerBorrador(est.vista.asignacion, semana);
    pintarAsignacion();
  }
  $("sel-semana").onchange = (ev) => verSemana(ev.target.value);

  function igual(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }

  function pintarBarra() {
    const barra = $("barra");
    barra.hidden = !est.unidad || !puedePedir() || ruta() !== "peticion";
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
    if (!est.cargado) {
      // La Hoja de Google tarda unos segundos: se puede ir marcando mientras tanto
      $("plazo").textContent = "Cargando…"; $("plazo").className = "pildora cargando";
      $("inicio-plazo").textContent = "Cargando…"; $("inicio-plazo").className = "cargando";
      return;
    }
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
  window.addEventListener("hashchange", () => { est.editar = false; est.moviendo = null; est.pincel = ""; cerrarBocadillo(); est.borrador = leerBorrador(); pintar(); scrollTo(0, 0); });

  /* ---------- Acciones ---------- */
  function recordar() {
    localStorage.setItem("deporte-unidad", JSON.stringify({ unidad: est.unidad, cia: est.cia, ciclo: est.ciclo }));
  }

  function aplicar(r) {
    est.cargado = true;
    est.semana = r.semana || "";
    est.abierto = !!r.abierto && !!r.semana;
    est.definitiva = !!r.definitiva;
    est.registro = r.registro || [];
    // No pisar cambios de Balú hechos mientras llegaba esta respuesta; lo no guardado se pone encima
    if (r._marca === undefined || r._marca === est.ediciones) { est.asignacion = r.asignacion || null; superponerBorrador(); }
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
    if (!puedePedir()) return;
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
    const antes = est.sel.slice(), cicloAntes = est.ciclo;
    try {
      const r = await enviar({ accion, unidad: est.unidad, cia: est.cia, ciclo: est.unidad === "GT" ? ciclo : "", ventanas });
      if (!r.ok) { avisar(r.error || "No enviada"); if (r.error === "Plazo cerrado") { est.abierto = false; pintar(); } return false; }
      est.semana = r.semana || est.semana; est.abierto = !!r.abierto;
      if (igual(est.sel, antes) && est.ciclo === cicloAntes) { est.tocado = false; aplicarPeticion(r); }
      else est.guardada = r.peticion || null; // siguió marcando mientras se enviaba: no se pisa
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
    // Varios intentos: con mucha gente a la vez, Google puede tardar o fallar alguna vez
    for (let intento = 0; intento < 4 && !est.cargado; intento++) {
      try { const r = await consultar(""); if (r && r.ok !== false) { aplicar(r); pintar(); } }
      catch (e) { if (intento === 3) avisar("Sin conexión con la Hoja. Recarga la página."); else await new Promise((ok) => setTimeout(ok, 1500 * (intento + 1))); }
    }
    if (previa.unidad === "GT" && R.CIAS_GT.includes(previa.cia)) {
      est.ciclo = previa.ciclo || "";
      await elegirUnidad(previa.unidad, previa.cia || "");
    } else pintar();
  })();
})();
