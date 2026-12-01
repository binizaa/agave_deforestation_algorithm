/* Resultados del modelo en el área grande: vistas Compra, Mosaico y Comparación (en lugar del mapa), y el
 * formulario de parámetros de la pestaña Modelo del panel.
 * Los datos los incrusta build.py en window.MODELO a partir de web/data/modelo/ (que llena servidor.py tras cada
 * corrida). Ninguna cifra se inventa aquí: todo sale de los CSV del notebook o se calcula a partir de ellos.
 */
(function () {
  "use strict";
  const S = window.SIEMBRA, M = window.MODELO;
  if (!S || !M) return;
  const { ESPECIES, POLIS, fmt } = S;
  const NE = 10, VACIO = 10;                       // 10 especies; el índice 10 es el punto vacío
  const NF = 14, NK = 47, NN = NF * NK;            // bloque de la plantilla (sección 5 del notebook)
  const $ = (s, raiz = document) => raiz.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pesos = (v) => "$" + fmt(v);
  const pct = (v, d = 1) => (v == null || !isFinite(v) ? "—" : fmt(v, d) + " %");
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const leer = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch (e) { return def; } };
  const nombreEsp = (s) => s === VACIO ? "vacío" : ESPECIES[s].nombre;
  const iconoEsp = (s) => S.icono(s);
  const SIN_DATOS = (texto) => `<p class="vacio-res"><span class="ms">info</span><span>${texto}</span></p>`;
  const correrPrimero = "Todavía no hay resultados de una corrida. Abre el sitio con <code>python3 web/servidor.py</code> y usa la pestaña <b>Modelo</b> del panel para correrlo.";
  const P = M.usados || Object.fromEntries(Object.entries(M.esquema.parametros).map(([k, v]) => [k, v.valor]));

  // ---------- Polígonos: el mapa usa su propia numeración (pol_mapa); el modelo, la de los datos ----------
  const datosAMapa = M.datos_a_mapa ? new Map(Object.entries(M.datos_a_mapa).map(([d, m]) => [+d, +m])) : null;
  const mapaADatos = datosAMapa ? new Map([...datosAMapa].map(([d, m]) => [m, d])) : null;
  const numMapa = (d) => datosAMapa ? datosAMapa.get(d) : null;
  const etiquetaPol = (d) => datosAMapa ? `${datosAMapa.get(d)}` : `${d}*`;
  const polDatosSeleccionado = () => {
    const m = S.seleccion();
    if (m == null) return { mapa: null, datos: null };
    return { mapa: m, datos: mapaADatos ? (mapaADatos.get(m) ?? null) : null };
  };
  const seleccionarDatos = (d) => { const m = numMapa(d); if (m != null) S.seleccionar(m === S.seleccion() ? null : m); };

  // ---------- Plan de compra por escenario ----------
  const PLAN = new Map();     // escenario -> { B, ptos, pols: Map(datos -> { area, esp: Array(10) }) }
  for (const [e, B, ptos, pol, area, s, qs, qr, costo] of M.plan || []) {
    if (!PLAN.has(e)) PLAN.set(e, { B, ptos, pols: new Map() });
    const pe = PLAN.get(e).pols;
    if (!pe.has(pol)) pe.set(pol, { area, esp: Array.from({ length: NE }, () => ({ qs: 0, qr: 0, costo: 0 })) });
    pe.get(pol).esp[s] = { qs, qr, costo };
  }
  const FALT = new Map();     // escenario -> Map(datos -> Array(10) de { meta, falt })
  for (const [e, pol, s, meta, falt] of M.faltante || []) {
    if (!FALT.has(e)) FALT.set(e, new Map());
    const fe = FALT.get(e);
    if (!fe.has(pol)) fe.set(pol, Array.from({ length: NE }, () => null));
    fe.get(pol)[s] = { meta, falt };
  }
  const ESCENARIOS = [...PLAN.keys()];
  let escenario = leer("compra-escenario", P.ESC_ACOMODO);
  if (!PLAN.has(escenario)) escenario = ESCENARIOS.includes(P.ESC_ACOMODO) ? P.ESC_ACOMODO : ESCENARIOS[0];

  // Cobertura = 1 − faltante esperado / meta (el notebook la valida fuera de muestra con N_VAL escenarios)
  function coberturas(e, d) {
    const f = FALT.get(e)?.get(d); if (!f) return { min: null, media: null };
    let min = Infinity, meta = 0, falt = 0;
    for (const x of f) if (x && x.meta > 0) { min = Math.min(min, 100 * (1 - x.falt / x.meta)); meta += x.meta; falt += x.falt; }
    return { min: isFinite(min) ? min : null, media: meta > 0 ? 100 * (1 - falt / meta) : null };
  }
  function coberturaGlobal(e) {
    const fe = FALT.get(e); if (!fe) return null;
    let meta = 0, falt = 0;
    for (const f of fe.values()) for (const x of f) if (x) { meta += x.meta; falt += x.falt; }
    return meta > 0 ? 100 * (1 - falt / meta) : null;
  }
  function totalesPol(p) {
    let qs = 0, qr = 0, costo = 0;
    for (const x of p.esp) { qs += x.qs; qr += x.qr; costo += x.costo; }
    return { qs, qr, costo };
  }

  // ---------- Piezas comunes ----------
  function tooltip(contenedor) {
    const t = document.createElement("div"); t.className = "tip-res"; t.hidden = true; contenedor.append(t);
    return {
      el: t,
      mostrar(html, x, y) {
        t.innerHTML = html; t.hidden = false;
        const w = contenedor.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
        t.style.left = Math.max(0, Math.min(w - tw, x - tw / 2)) + "px";
        t.style.top = (y - th - 10 < 0 ? y + 14 : y - th - 10) + "px";
      },
      ocultar() { t.hidden = true; },
    };
  }
  // Encabezado de cada vista: título, controles propios, selector de polígono y «Ver en el mapa»
  function cabecera(titulo, sub, controles = "") {
    const m = S.seleccion();
    const opciones = POLIS.slice().sort((a, b) => a.p - b.p).map((p) =>
      `<option value="${p.p}" ${p.p === m ? "selected" : ""}>Polígono ${p.p} · ${fmt(p.ha, 2)} ha${mapaADatos && !mapaADatos.has(p.p) ? " (sin datos)" : ""}</option>`).join("");
    return `<header class="cab-vista">
      <div class="cab-txt"><h1>${titulo}</h1>${sub ? `<p>${sub}</p>` : ""}</div>
      <div class="cab-ctl">${controles}
        <label class="sel-pol"><span class="ms">location_on</span><select data-pol aria-label="Polígono"><option value="">Todos los polígonos</option>${opciones}</select></label>
        ${m != null ? `<button class="btn-pildora" type="button" data-ver-mapa><span class="ms">map</span>Ver en el mapa</button>` : ""}
      </div></header>`;
  }
  const seg = (aria, items, actual, attr) => `<div class="seg" role="group" aria-label="${aria}">${items.map(([v, txt, title]) =>
    `<button type="button" data-${attr}="${v}" aria-pressed="${v === actual}"${title ? ` title="${esc(title)}"` : ""}>${txt}</button>`).join("")}</div>`;
  function eventosComunes(raiz) {
    raiz.addEventListener("change", (ev) => {
      if (ev.target.matches("select[data-pol]")) S.seleccionar(ev.target.value ? +ev.target.value : null);
    });
    raiz.addEventListener("click", (ev) => { if (ev.target.closest("[data-ver-mapa]")) ponerVista("mapa"); });
  }

  // =====================================================================
  // Compra
  // =====================================================================
  const vCompra = $("#vista-com");
  let orden = leer("compra-orden", { col: "mapa", dir: 1 });

  function pintarCompra() {
    if (!PLAN.size) { vCompra.innerHTML = cabecera("Plan de compra", "") + SIN_DATOS(correrPrimero); return; }
    const plan = PLAN.get(escenario), sel = polDatosSeleccionado();
    const controles = seg("Escenario de presupuesto", ESCENARIOS.map((e) => [e, `${e} · ${pesos(PLAN.get(e).B)}`, `${pesos(PLAN.get(e).B)}/ha · ${fmt(PLAN.get(e).ptos)} puntos/ha`]), escenario, "esc");
    let html = cabecera("Plan de compra", `Escenario ${escenario}: ${pesos(plan.B)}/ha y ${fmt(plan.ptos)} puntos de malla por hectárea.`, controles);
    html += kpisCompra(plan);
    html += `<div class="rejilla-compra"><section class="tarjeta">${tablaPoligonos(plan, sel.datos)}</section>
      <section class="tarjeta">${sel.mapa == null ? detalleEscenario(plan) : detallePoligono(plan, sel)}</section></div>`;
    html += `<div class="pie-vista"><button class="btn-pildora" type="button" data-descargar><span class="ms">download</span>Descargar plan ${escenario} (CSV)</button>
      <p class="nota"><span class="ms">info</span><span><b>Siembra</b>: plantas nuevas en puntos libres. <b>Reposición</b>: plantas compradas para reponer las que mueran. <b>Cobertura</b>: 1 − faltante esperado ÷ meta, validada con ${fmt(P.N_VAL)} escenarios.${datosAMapa ? "" : " * número de polígono de los datos, no del mapa."}</span></p></div>`;
    vCompra.innerHTML = html;
  }

  function kpisCompra(plan) {
    let qs = 0, qr = 0, costo = 0, area = 0, cmin = Infinity;
    for (const [d, p] of plan.pols) {
      const t = totalesPol(p); qs += t.qs; qr += t.qr; costo += t.costo; area += p.area;
      const c = coberturas(escenario, d).min; if (c != null) cmin = Math.min(cmin, c);
    }
    const presupuesto = plan.B * area;
    return `<div class="kpis kpis-4">
      <div><b>${fmt(qs)}</b><small>plantas a sembrar en ${plan.pols.size} polígonos (${fmt(area, 2)} ha)</small></div>
      <div><b>${fmt(qr)}</b><small>plantas de reposición</small></div>
      <div><b class="${costo > presupuesto + 0.5 ? "malo" : ""}">${pesos(costo)}</b><small>${pct(100 * costo / presupuesto)} del presupuesto de ${pesos(presupuesto)}</small></div>
      <div><b>${pct(coberturaGlobal(escenario))}</b><small>cobertura esperada de la meta${isFinite(cmin) ? ` · la peor especie de un polígono, ${pct(cmin)}` : ""}</small></div>
    </div>`;
  }

  function tablaPoligonos(plan, dSel) {
    const filas = [];
    for (const [d, p] of plan.pols) {
      const t = totalesPol(p), c = coberturas(escenario, d);
      filas.push({ d, mapa: numMapa(d) ?? d, area: p.area, qs: t.qs, qr: t.qr, costo: t.costo, ha: t.costo / p.area, cob: c.min, media: c.media });
    }
    filas.sort((a, b) => ((a[orden.col] ?? -Infinity) - (b[orden.col] ?? -Infinity)) * orden.dir || a.mapa - b.mapa);
    const col = (id, txt) => `<th aria-sort="${orden.col === id ? (orden.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-orden="${id}">${txt}${orden.col === id ? `<span class="ms">${orden.dir > 0 ? "arrow_upward" : "arrow_downward"}</span>` : ""}</button></th>`;
    return `<h2>Polígonos</h2><p class="sub-res">Toca un renglón para ver su compra por especie; vuelve a tocarlo para quitar la selección.</p>
      <div class="envoltura-tabla alta"><table class="tabla-res">
        <thead><tr>${col("mapa", "Polígono")}${col("area", "ha")}${col("qs", "Siembra")}${col("qr", "Reposición")}${col("costo", "Costo")}${col("ha", "$/ha")}${col("media", "Cobertura")}${col("cob", "Peor especie")}</tr></thead>
        <tbody>${filas.map((f) => `<tr data-p="${f.d}" tabindex="0" aria-selected="${f.d === dSel}" title="Polígono ${etiquetaPol(f.d)} (datos ${f.d})">
          <td>${etiquetaPol(f.d)}</td><td>${fmt(f.area, 2)}</td><td>${fmt(f.qs)}</td><td>${fmt(f.qr)}</td><td>${pesos(f.costo)}</td>
          <td class="${f.ha > plan.B + 0.5 ? "malo" : ""}">${fmt(f.ha)}</td><td>${pct(f.media)}</td><td>${pct(f.cob)}</td></tr>`).join("")}</tbody>
      </table></div>`;
  }

  // Sin polígono elegido: compra y cobertura por especie de todo el escenario (resumen_especies.csv)
  function detalleEscenario(plan) {
    const res = (M.resumen_especies || []).filter((r) => r.escenario === escenario);
    const filas = ESPECIES.slice(0, NE).map((e, s) => {
      let qs = 0, qr = 0, costo = 0; for (const p of plan.pols.values()) { qs += p.esp[s].qs; qr += p.esp[s].qr; costo += p.esp[s].costo; }
      const r = res.find((x) => x.especie === e.nombre);
      return { s, qs, qr, costo, meta: r?.meta, cob: r?.["cobertura_%"] };
    });
    return `<h2>Por especie</h2><p class="sub-res">Todo el escenario ${escenario}. Elige un polígono para ver el suyo.</p>
      <div class="envoltura-tabla"><table class="tabla-res">
        <thead><tr><th>Especie</th><th>Meta</th><th>Siembra</th><th>Reposición</th><th>Costo</th><th>Cobertura</th></tr></thead>
        <tbody>${filas.map((x) => `<tr><td class="esp-celda">${iconoEsp(x.s)}<span class="cursiva">${esc(nombreEsp(x.s))}</span></td>
          <td>${x.meta != null ? fmt(x.meta) : "—"}</td><td>${fmt(x.qs)}</td><td>${fmt(x.qr)}</td><td>${pesos(x.costo)}</td><td>${pct(x.cob)}</td></tr>`).join("")}</tbody>
      </table></div>`;
  }

  function detallePoligono(plan, sel) {
    if (sel.datos == null || !plan.pols.has(sel.datos)) {
      return `<h2>Polígono ${sel.mapa}</h2>` + SIN_DATOS(mapaADatos ? `Este polígono del mapa no tiene datos de inventario, así que el modelo no le asigna compra.`
        : "Falta la relación entre polígonos del mapa y de los datos (<code>poligonos_datos_mapa.csv</code>). Corre el modelo para generarla.");
    }
    const d = sel.datos, p = plan.pols.get(d), t = totalesPol(p), presupuesto = plan.B * p.area, f = FALT.get(escenario)?.get(d);
    const filas = p.esp.map((x, s) => ({ s, ...x, meta: f?.[s]?.meta, cob: f?.[s] && f[s].meta > 0 ? 100 * (1 - f[s].falt / f[s].meta) : null }))
      .filter((x) => x.qs || x.qr || x.cob != null);
    return `<h2>Polígono ${etiquetaPol(d)}</h2><p class="sub-res">${datosAMapa ? `Datos ${d} · ` : ""}${fmt(p.area, 2)} ha · escenario ${escenario}</p>
      <div class="kpis kpis-4 compactos">
        <div><b>${fmt(t.qs)}</b><small>a sembrar</small></div>
        <div><b>${fmt(t.qr)}</b><small>de reposición</small></div>
        <div><b class="${t.costo > presupuesto + 0.5 ? "malo" : ""}">${pesos(t.costo)}</b><small>${pct(100 * t.costo / presupuesto)} de ${pesos(presupuesto)}</small></div>
        <div><b>${pct(coberturas(escenario, d).min)}</b><small>cobertura de la peor especie</small></div>
      </div>
      <div class="envoltura-tabla"><table class="tabla-res">
        <thead><tr><th>Especie</th><th>Meta</th><th>Siembra</th><th>Reposición</th><th>Costo</th><th>Cobertura</th></tr></thead>
        <tbody>${filas.map((x) => `<tr><td class="esp-celda">${iconoEsp(x.s)}<span class="cursiva">${esc(nombreEsp(x.s))}</span></td>
          <td>${x.meta != null ? fmt(x.meta) : "—"}</td><td>${fmt(x.qs)}</td><td>${fmt(x.qr)}</td><td>${pesos(x.costo)}</td><td>${pct(x.cob)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td>Total</td><td></td><td>${fmt(t.qs)}</td><td>${fmt(t.qr)}</td><td>${pesos(t.costo)}</td><td></td></tr></tfoot>
      </table></div>`;
  }

  function descargarPlan() {
    const plan = PLAN.get(escenario), cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const filas = [["escenario", "presupuesto_ha", "puntos_malla_ha", "poligono_mapa", "poligono_datos", "area_ha", "especie",
      "q_siembra", "q_reposicion", "q_total", "costo", "faltante_esperado", "meta"]];
    for (const [d, p] of plan.pols) p.esp.forEach((x, s) => {
      const f = FALT.get(escenario)?.get(d)?.[s];
      filas.push([escenario, plan.B, plan.ptos, numMapa(d) ?? "", d, p.area, nombreEsp(s), x.qs, x.qr, x.qs + x.qr, x.costo, f ? f.falt : "", f ? f.meta : ""]);
    });
    const url = URL.createObjectURL(new Blob(["﻿" + filas.map((f) => f.map(cel).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `plan_compra_${escenario}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  eventosComunes(vCompra);
  vCompra.addEventListener("click", (ev) => {
    const b = ev.target.closest("button, tr[data-p]"); if (!b) return;
    if (b.dataset.esc) { escenario = b.dataset.esc; guardar("compra-escenario", escenario); pintarCompra(); }
    else if (b.dataset.orden) {
      const c = b.dataset.orden; orden = { col: c, dir: orden.col === c ? -orden.dir : (c === "mapa" ? 1 : -1) };
      guardar("compra-orden", orden); pintarCompra();
    } else if ("descargar" in b.dataset) descargarPlan();
    else if (b.dataset.p) seleccionarDatos(+b.dataset.p);
  });
  vCompra.addEventListener("keydown", (ev) => {
    const tr = ev.target.closest("tr[data-p]");
    if (tr && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); seleccionarDatos(+tr.dataset.p); }
  });

  // =====================================================================
  // Mosaico: la plantilla de 14 × 47 de cada polígono (bordes periódicos, 6 vecinas)
  // =====================================================================
  const vMos = $("#vista-mos");
  // Competencia: 10 × 10 de Competencia.xlsx; el vacío no compite (como C en el notebook)
  const C = M.competencia ? Array.from({ length: NE + 1 }, (_, a) => Array.from({ length: NE + 1 }, (_, b) =>
    a < NE && b < NE ? M.competencia[a][b] : 0)) : null;
  // Vecinas en el bloque periódico, con la misma regla de paridad que `vecinos(r, k)` del notebook (base 1)
  const VECINAS = (() => {
    const idx = (r, k) => (((r - 1) % NF + NF) % NF) * NK + (((k - 1) % NK + NK) % NK);
    const v = [];
    for (let r = 1; r <= NF; r++) for (let k = 1; k <= NK; k++) {
      const d = r % 2 === 1 ? [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]] : [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]];
      v.push(d.map(([dr, dk]) => idx(r + dr, k + dk)));
    }
    return v;
  })();
  const RESUMEN_PL = new Map((M.resumen_plantillas || []).map((r) => [r.poligono, r]));
  let modoMos = leer("mosaico-modo", "esp");
  if (modoMos !== "esp" && modoMos !== "comp") modoMos = "esp";
  let mosActual = null; // { s, local, maxLocal } para dibujar y para el tooltip

  function analizar(s) {
    const local = new Float64Array(NN); let Z = 0;
    for (let i = 0; i < NN; i++) for (const j of VECINAS[i]) {
      const w = C[s[i]][s[j]]; local[i] += w; if (j > i) Z += w;
    }
    // Competencia esperada al azar con los mismos conteos: cada arista toma un par de posiciones sin reemplazo
    const n = new Array(NE + 1).fill(0); for (const x of s) n[x]++;
    let pares = 0;
    for (let a = 0; a <= NE; a++) for (let b = 0; b <= NE; b++) pares += (a === b ? n[a] * (n[a] - 1) : n[a] * n[b]) * C[a][b];
    return { local, Z, Zr: 3 * NN * pares / (NN * (NN - 1)), n };
  }

  // Rampa secuencial de un solo tono (claro → oscuro) para la competencia local
  const RAMPA = ["#eff3ff", "#c6dbef", "#9ecae1", "#6baed6", "#3182bd", "#08519c"];
  function colorRampa(t) {
    t = Math.max(0, Math.min(1, t)) * (RAMPA.length - 1);
    const i = Math.min(RAMPA.length - 2, Math.floor(t)), f = t - i;
    const a = RAMPA[i], b = RAMPA[i + 1], c = (h, k) => parseInt(h.slice(k, k + 2), 16);
    return "rgb(" + [1, 3, 5].map((k) => Math.round(c(a, k) + (c(b, k) - c(a, k)) * f)).join(",") + ")";
  }

  function pintarMosaico() {
    const controles = seg("Colorear por", [["esp", "Especie"], ["comp", "Competencia"]], modoMos, "modo");
    if (!M.plantillas || !C) { vMos.innerHTML = cabecera("Plantilla de siembra", "", controles) + SIN_DATOS(correrPrimero); mosActual = null; return; }
    const sel = polDatosSeleccionado();
    let s, sub, d = null;
    if (sel.mapa == null) { s = M.plantilla_plan; sub = "Plantilla del plan (meta de 658 plantas/ha). Elige un polígono para ver la suya."; }
    else {
      d = sel.datos; s = d != null ? M.plantillas[d] : null;
      sub = `Polígono ${sel.mapa}${datosAMapa && d != null ? ` (datos ${d})` : ""} · escenario ${esc(P.ESC_ACOMODO)}.`;
    }
    let html = cabecera("Plantilla de siembra", sub + ` Bloque de ${NF} × ${NK} posiciones que se repite sobre la malla del polígono.`, controles);
    if (!s) {
      vMos.innerHTML = html + SIN_DATOS(d == null ? `El polígono ${sel.mapa} no tiene datos de inventario ni plantilla.` : `El polígono ${sel.mapa} no siembra plantas nuevas en el escenario ${esc(P.ESC_ACOMODO)}, así que no tiene plantilla.`);
      mosActual = null; return;
    }
    if (s.length !== NN) { vMos.innerHTML = html + SIN_DATOS("La plantilla no tiene las 658 posiciones esperadas."); mosActual = null; return; }
    const a = analizar(s), res = d != null ? RESUMEN_PL.get(d) : null;
    const LB = res && res.cota_inferior > 0 ? res.cota_inferior : null;
    let maxLocal = 0; for (const v of a.local) maxLocal = Math.max(maxLocal, v);
    const leyenda = modoMos === "comp"
      ? `<h2>Competencia local</h2><div class="escala-mos"><span>0</span><span class="rampa" style="background:linear-gradient(90deg,${RAMPA.join(",")})"></span><span>${fmt(maxLocal, 1)}</span></div>
         <p class="sub-res" style="margin-top:6px">Suma de W con sus 6 vecinas. Los vacíos no compiten.</p>`
      : `<h2>Especies</h2><ul class="leyenda-res vertical columnas">${a.n.map((c, x) => c ? `<li>${iconoEsp(x)}<span class="${x === VACIO ? "" : "cursiva"}">${esc(nombreEsp(x))}</span><small>${c} · ${pct(100 * c / NN)}</small></li>` : "").join("")}</ul>`;
    html += `<section class="tarjeta"><div class="lienzo-mos"><canvas aria-label="Plantilla de ${NF} por ${NK} posiciones coloreada por ${modoMos === "esp" ? "especie" : "competencia local"}"></canvas></div>
        <p class="sub-res" style="margin-top:8px">Pasa el cursor sobre una posición para ver su especie y su competencia; se marcan sus 6 vecinas. Los bordes se conectan: la fila 14 es vecina de la 1 y la columna 47 de la 1.</p></section>
      <div class="rejilla-mos"><section class="tarjeta"><h2>Competencia</h2>
        <div class="kpis">
          <div><b>${fmt(a.Z, 1)}</b><small>competencia total Z</small></div>
          <div><b>${fmt(a.Zr, 1)}</b><small>esperada sembrando al azar</small></div>
          <div><b>${pct(100 * (1 - a.Z / a.Zr))}</b><small>menos competencia que al azar</small></div>
          <div><b>${LB != null ? pct(100 * (a.Z / LB - 1), 2) : "—"}</b><small>${LB != null ? `sobre la cota inferior (${fmt(LB, 1)})` : "sobre la cota inferior (solo por polígono)"}</small></div>
        </div></section><section class="tarjeta">${leyenda}</section></div>`;
    vMos.innerHTML = html;
    mosActual = { s, local: a.local, maxLocal };
    dibujarMosaico();
  }

  // Geometría: hexágonos con punta arriba; las filas impares van media posición a la izquierda (malla del notebook)
  function geometria(ancho) {
    const a = ancho / (NK + 0.5), R = a / Math.sqrt(3), h = a * Math.sqrt(3) / 2;
    return { a, R, h, alto: (NF - 1) * h + 2 * R, cx: (r, k) => (k - 1 + (r % 2 === 1 ? 0 : 0.5) + 0.5) * a, cy: (r) => R + (r - 1) * h };
  }
  function dibujarMosaico(resaltar = -1) {
    const cv = $(".lienzo-mos canvas", vMos); if (!cv || !mosActual) return;
    const ancho = cv.parentElement.clientWidth; if (!ancho) return;
    const g = geometria(ancho), dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(ancho * dpr); cv.height = Math.round(g.alto * dpr); cv.style.height = g.alto + "px";
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    const { s, local, maxLocal } = mosActual, estilo = getComputedStyle(document.body);
    const vacioCol = estilo.getPropertyValue("--line").trim() || "#ddd", fg = estilo.getPropertyValue("--fg").trim() || "#000";
    const hex = (i, r0) => {
      const r = Math.floor(i / NK) + 1, k = (i % NK) + 1, x = g.cx(r, k), y = g.cy(r);
      ctx.beginPath(); ctx.moveTo(x, y - r0);
      for (let q = 1; q < 6; q++) ctx.lineTo(x + r0 * Math.sin(q * Math.PI / 3), y - r0 * Math.cos(q * Math.PI / 3));
      ctx.closePath();
    };
    for (let i = 0; i < NN; i++) {
      hex(i, g.R * 0.94);
      ctx.fillStyle = s[i] === VACIO ? vacioCol : modoMos === "esp" ? ESPECIES[s[i]].color : colorRampa(maxLocal ? local[i] / maxLocal : 0);
      ctx.fill();
    }
    if (resaltar >= 0) {
      ctx.strokeStyle = fg;
      for (const j of VECINAS[resaltar]) { hex(j, g.R * 0.94); ctx.lineWidth = 1.5; ctx.stroke(); }
      hex(resaltar, g.R * 0.94); ctx.lineWidth = 3; ctx.stroke();
    }
  }
  function posicionBajo(ev) {
    const cv = $(".lienzo-mos canvas", vMos), rc = cv.getBoundingClientRect(), g = geometria(rc.width);
    const x = ev.clientX - rc.left, y = ev.clientY - rc.top;
    let mejor = -1, dmin = Infinity;
    const r0 = Math.round((y - g.R) / g.h) + 1;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 1 || r > NF) continue;
      const k0 = Math.round(x / g.a - (r % 2 === 1 ? 0 : 0.5) + 0.5);
      for (let k = k0 - 1; k <= k0 + 1; k++) {
        if (k < 1 || k > NK) continue;
        const dd = (g.cx(r, k) - x) ** 2 + (g.cy(r) - y) ** 2;
        if (dd < dmin) { dmin = dd; mejor = (r - 1) * NK + (k - 1); }
      }
    }
    return dmin <= g.a * g.a ? { i: mejor, x, y } : null;
  }
  let tipMos = null;
  vMos.addEventListener("pointermove", (ev) => {
    if (!ev.target.matches(".lienzo-mos canvas") || !mosActual) return;
    if (!tipMos || !ev.target.parentElement.contains(tipMos.el)) tipMos = tooltip(ev.target.parentElement);
    const p = posicionBajo(ev);
    if (!p) { tipMos.ocultar(); dibujarMosaico(); return; }
    const sp = mosActual.s[p.i];
    tipMos.mostrar(`<b class="${sp === VACIO ? "" : "cursiva"}">${esc(nombreEsp(sp))}</b><small>fila ${Math.floor(p.i / NK) + 1} · columna ${(p.i % NK) + 1}</small><small>competencia con sus 6 vecinas: ${fmt(mosActual.local[p.i], 2)}</small>`, p.x, p.y);
    dibujarMosaico(p.i);
  });
  vMos.addEventListener("pointerleave", () => { tipMos?.ocultar(); dibujarMosaico(); });
  eventosComunes(vMos);
  vMos.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-modo]"); if (!b) return;
    modoMos = b.dataset.modo; guardar("mosaico-modo", modoMos); pintarMosaico();
  });

  // =====================================================================
  // Comparación de métodos de plantación (sección 7 del notebook)
  // =====================================================================
  const vCmp = $("#vista-cmp");
  const METODOS = ["Mapa completo", "Plantilla por polígono", "Plantilla única, mismo presupuesto", "Plantilla única, reponer todo"];
  const COLOR_M = ["var(--m1)", "var(--m2)", "var(--m3)", "var(--m4)"];
  let metricaCurva = leer("comparacion-metrica", "total");
  if (metricaCurva !== "total" && metricaCurva !== "peor") metricaCurva = "total";
  const filaMetodo = (m) => (M.metodos || []).find((r) => r["método"] === m);
  const muestra = (i) => `<span class="muestra" style="--c:${COLOR_M[i]}"></span>`;

  function escala(d0, d1, r0, r1) { const k = (r1 - r0) / ((d1 - d0) || 1); return (v) => r0 + (v - d0) * k; }
  function marcas(max, n = 4) {
    const paso0 = max / n, mag = 10 ** Math.floor(Math.log10(paso0 || 1)), paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= paso0);
    const t = [0]; while (t[t.length - 1] < max - 1e-9) t.push(+(t[t.length - 1] + paso).toFixed(10)); // el último cubre el máximo
    return t;
  }
  const anchoDe = (sel) => Math.max(320, Math.round($(sel, vCmp)?.clientWidth || 480));

  function pintarComparacion() {
    if (!M.metodos || !M.metodos_especie || !M.curva) { vCmp.innerHTML = cabecera("Comparación de métodos", "") + SIN_DATOS(correrPrimero); return; }
    const B = P[`B_${P.ESC_ACOMODO}`];
    const met = METODOS.map((m, i) => ({ m, i, r: filaMetodo(m) })).filter((x) => x.r);
    let html = cabecera("Comparación de métodos", `¿Qué se pierde al sembrar con una sola plantilla repetida? Escenario ${esc(P.ESC_ACOMODO)} (${pesos(B)}/ha), ${fmt(P.N_COMP)} escenarios de supervivencia a 2 años.`);
    html += `<div class="tarjetas-metodo">${met.map(({ m, i, r }) => `<section class="tarjeta metodo">
        <h3>${muestra(i)}${esc(m)}</h3>
        <b class="cifra">${pct(r["faltante_2_anios_%"], 2)}</b><small>faltante esperado a 2 años (${fmt(r.faltante_2_anios_plantas)} plantas)</small>
        <dl><div><dt>Peor especie</dt><dd>${pct(r["peor_especie_%"])}</dd></div>
          <div><dt>Peor especie en un polígono</dt><dd>${pct(r["peor_especie_poligono_%"])}</dd></div>
          <div><dt>Faltante tras la 1.ª siembra</dt><dd>${pct(r["faltante_1a_siembra_%"], 2)}</dd></div>
          <div><dt>Costo</dt><dd>${pesos(r.costo_ha)}/ha</dd></div>
          <div><dt>Frente al presupuesto</dt><dd class="${r.sobre_presupuesto > 0.5 ? "malo" : ""}">${r.sobre_presupuesto > 0.5 ? "+" + pesos(r.sobre_presupuesto) : "−" + pesos(-r.sobre_presupuesto)}</dd></div></dl>
      </section>`).join("")}</div>`;
    html += `<div class="rejilla-2">
      <section class="tarjeta"><h2>Faltante por especie</h2><p class="sub-res">Faltante esperado a 2 años, % de la meta de cada especie.</p>
        <div class="lienzo-graf" id="graf-especie"></div>
        <details class="ver-tabla"><summary>Ver como tabla</summary>${tablaEspecies()}</details></section>
      <section class="tarjeta"><div class="fila-seg"><h2 style="margin:0">Costo contra faltante</h2>${seg("Faltante", [["total", "Total"], ["peor", "Peor especie"]], metricaCurva, "metrica")}</div>
        <p class="sub-res">La línea es la plantilla única reponiendo de 0 a 100 % de las muertas; cada punto, un método.</p>
        <div class="lienzo-graf" id="graf-curva"></div>
        <details class="ver-tabla"><summary>Ver como tabla</summary>${tablaCurva()}</details></section></div>`;
    html += tablaPoligonosMetodo();
    vCmp.innerHTML = html;
    dibujarGraficas();
  }
  function dibujarGraficas() {
    const ge = $("#graf-especie", vCmp), gc = $("#graf-curva", vCmp); if (!ge || !gc) return;
    ge.innerHTML = svgEspecies(anchoDe("#graf-especie"));
    gc.innerHTML = svgCurva(P[`B_${P.ESC_ACOMODO}`], anchoDe("#graf-curva"));
  }

  function tablaPoligonosMetodo() {
    const filas = M.metodos_poligono; if (!filas?.length) return "";
    const clave = Object.keys(filas[0])[0], dSel = polDatosSeleccionado().datos;
    const datos = filas.map((r) => ({ r, d: parseInt(String(r[clave]), 10) })).sort((a, b) => (numMapa(a.d) ?? a.d) - (numMapa(b.d) ?? b.d));
    return `<section class="tarjeta" style="margin-top:16px"><h2>Por polígono</h2><p class="sub-res">Faltante esperado a 2 años, % de la meta del polígono. Toca un renglón para seleccionarlo.</p>
      <div class="envoltura-tabla alta"><table class="tabla-res">
        <thead><tr><th>Polígono</th>${METODOS.map((m, i) => `<th>${muestra(i)} ${esc(m)}</th>`).join("")}<th>Peor especie, mapa completo</th><th>Peor especie, plantilla única</th></tr></thead>
        <tbody>${datos.map(({ r, d }) => `<tr data-p="${d}" tabindex="0" aria-selected="${d === dSel}"><td>${etiquetaPol(d)}</td>${METODOS.map((m) => `<td>${pct(r[m])}</td>`).join("")}<td>${pct(r["peor_especie_mapa_%"])}</td><td>${pct(r["peor_especie_plantilla_unica_%"])}</td></tr>`).join("")}</tbody>
      </table></div></section>`;
  }

  function svgEspecies(W) {
    const filas = Array.from({ length: NE }, (_, s) => M.metodos_especie.find((r) => r.especie === ESPECIES[s].nombre)).filter(Boolean);
    const izq = 160, der = 16, alto = 30, arriba = 8, H = arriba + filas.length * alto + 26;
    let max = 0; for (const r of filas) for (const m of METODOS) max = Math.max(max, r[m] ?? 0);
    const tk = marcas(max, W > 520 ? 6 : 4), x = escala(0, tk[tk.length - 1], izq, W - der);
    let g = tk.map((v) => `<line class="rejilla" x1="${x(v)}" x2="${x(v)}" y1="${arriba}" y2="${H - 22}"/><text x="${x(v)}" y="${H - 6}" text-anchor="middle">${fmt(v, v % 1 ? 1 : 0)} %</text>`).join("");
    filas.forEach((r, k) => {
      const y = arriba + k * alto + alto / 2;
      g += `<text class="esp-txt" x="${izq - 10}" y="${y + 4}" text-anchor="end">${esc(r.especie)}</text>`;
      const vals = METODOS.map((m) => r[m]).filter((v) => v != null);
      g += `<line class="eje" x1="${x(Math.min(...vals))}" x2="${x(Math.max(...vals))}" y1="${y}" y2="${y}"/>`;
      METODOS.forEach((m, i) => {
        if (r[m] == null) return;
        g += `<circle class="golpe" cx="${x(r[m])}" cy="${y}" r="11" data-tip="${esc(`<b class="cursiva">${esc(r.especie)}</b><small>${esc(m)}: ${pct(r[m])}</small>`)}"/>`
          + `<g><circle class="punto" cx="${x(r[m])}" cy="${y}" r="5.5" fill="${COLOR_M[i]}" stroke="var(--panel)" stroke-width="2" pointer-events="none"/></g>`;
      });
    });
    return `<svg class="graf" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Faltante esperado a 2 años por especie y método">${g}</svg>`;
  }
  function tablaEspecies() {
    return `<div class="envoltura-tabla"><table class="tabla-res"><thead><tr><th>Especie</th>${METODOS.map((m, i) => `<th>${muestra(i)} ${esc(m)}</th>`).join("")}</tr></thead>
      <tbody>${M.metodos_especie.map((r) => `<tr><td class="cursiva">${esc(r.especie)}</td>${METODOS.map((m) => `<td>${pct(r[m])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function svgCurva(B, W) {
    const yCurva = metricaCurva === "total" ? "faltante_total_%" : "peor_especie_%";
    const yMet = metricaCurva === "total" ? "faltante_2_anios_%" : "peor_especie_%";
    const met = METODOS.map((m, i) => ({ m, i, r: filaMetodo(m) })).filter((x) => x.r);
    const xs = [...M.curva.map((c) => c.costo_ha), ...met.map((x) => x.r.costo_ha), B];
    const ys = [...M.curva.map((c) => c[yCurva]), ...met.map((x) => x.r[yMet])];
    const H = Math.round(Math.min(360, Math.max(240, W * 0.55))), izq = 44, der = 16, arriba = 12, abajo = 38;
    const x0 = Math.min(...xs), x1 = Math.max(...xs), pad = (x1 - x0) * 0.05;
    const x = escala(x0 - pad, x1 + pad, izq, W - der);
    const tky = marcas(Math.max(...ys), 5), y = escala(0, tky[tky.length - 1], H - abajo, arriba);
    let g = tky.map((v) => `<line class="rejilla" x1="${izq}" x2="${W - der}" y1="${y(v)}" y2="${y(v)}"/><text x="${izq - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, v % 1 ? 1 : 0)} %</text>`).join("");
    const nx = W > 520 ? 6 : 4, paso = (() => { const p0 = (x1 - x0 + 2 * pad) / nx, mag = 10 ** Math.floor(Math.log10(p0)); return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= p0); })();
    for (let v = Math.ceil((x0 - pad) / paso) * paso; v <= x1 + pad; v += paso) g += `<text x="${x(v)}" y="${H - abajo + 16}" text-anchor="middle">${pesos(v)}</text>`;
    g += `<text x="${(izq + W - der) / 2}" y="${H - 4}" text-anchor="middle">costo por hectárea</text>`;
    g += `<line class="presup" x1="${x(B)}" x2="${x(B)}" y1="${arriba}" y2="${H - abajo}"/><text x="${x(B) + 4}" y="${arriba + 10}">presupuesto</text>`;
    const pts = M.curva.map((c) => [x(c.costo_ha), y(c[yCurva])]);
    g += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linejoin="round"/>`;
    g += `<line class="cruz" x1="0" x2="0" y1="${arriba}" y2="${H - abajo}" stroke="var(--line-2)" visibility="hidden"/><circle class="cursor" r="4" fill="var(--muted)" stroke="var(--panel)" stroke-width="2" visibility="hidden"/>`;
    g += `<rect class="golpe-curva" x="${izq}" y="${arriba}" width="${W - der - izq}" height="${H - abajo - arriba}" fill="transparent"/>`;
    for (const { m, i, r } of met) {
      g += `<circle class="golpe" cx="${x(r.costo_ha)}" cy="${y(r[yMet])}" r="11" data-tip="${esc(`<b>${esc(m)}</b><small>${pesos(r.costo_ha)}/ha · faltante ${pct(r[yMet], 2)}</small>`)}"/>`
        + `<g><circle class="punto" cx="${x(r.costo_ha)}" cy="${y(r[yMet])}" r="6.5" fill="${COLOR_M[i]}" stroke="var(--panel)" stroke-width="2" pointer-events="none"/></g>`;
    }
    return `<svg class="graf" viewBox="0 0 ${W} ${H}" width="${W}" role="img" aria-label="Costo por hectárea contra faltante esperado a 2 años">${g}</svg>`;
  }
  function tablaCurva() {
    return `<div class="envoltura-tabla"><table class="tabla-res"><thead><tr><th>Muertas repuestas</th><th>$/ha</th><th>Faltante total</th><th>Peor especie</th></tr></thead>
      <tbody>${M.curva.filter((_, i) => i % 4 === 0).map((c) => `<tr><td>${pct(100 * c.fraccion_repuesta, 0)}</td><td>${fmt(c.costo_ha)}</td><td>${pct(c["faltante_total_%"], 2)}</td><td>${pct(c["peor_especie_%"])}</td></tr>`).join("")}</tbody></table></div>`;
  }

  // Hover: puntos (por marca) y crosshair sobre la curva
  const tipsCmp = new Map();
  const tipDe = (cont) => { if (!tipsCmp.has(cont) || !cont.contains(tipsCmp.get(cont).el)) tipsCmp.set(cont, tooltip(cont)); return tipsCmp.get(cont); };
  vCmp.addEventListener("pointermove", (ev) => {
    const cont = ev.target.closest(".lienzo-graf"); if (!cont) return;
    const svg = $("svg", cont), rc = svg.getBoundingClientRect(), k = svg.viewBox.baseVal.width / rc.width;
    const px = ev.clientX - rc.left, py = ev.clientY - rc.top, t = tipDe(cont);
    vCmp.querySelectorAll(".graf .activo").forEach((e) => e.classList.remove("activo"));
    const golpe = ev.target.closest(".golpe"), cruz = $(".cruz", svg), cursor = $(".cursor", svg);
    if (cruz) { cruz.setAttribute("visibility", "hidden"); cursor.setAttribute("visibility", "hidden"); }
    if (golpe) { golpe.nextElementSibling?.classList.add("activo"); t.mostrar(golpe.dataset.tip, px, py); return; }
    if (ev.target.matches(".golpe-curva")) {
      const B = P[`B_${P.ESC_ACOMODO}`], xsvg = px * k, yCol = metricaCurva === "total" ? "faltante_total_%" : "peor_especie_%";
      // el punto de la curva más cercano en x, leído de la polilínea dibujada
      const pts = $("polyline", svg).getAttribute("points").split(" ").map((p) => p.split(",").map(Number));
      let j = 0; for (let q = 1; q < pts.length; q++) if (Math.abs(pts[q][0] - xsvg) < Math.abs(pts[j][0] - xsvg)) j = q;
      const c = M.curva[j];
      cruz.setAttribute("x1", pts[j][0]); cruz.setAttribute("x2", pts[j][0]); cruz.setAttribute("visibility", "visible");
      cursor.setAttribute("cx", pts[j][0]); cursor.setAttribute("cy", pts[j][1]); cursor.setAttribute("visibility", "visible");
      t.mostrar(`<b>Plantilla única, reponiendo ${pct(100 * c.fraccion_repuesta, 0)} de las muertas</b><small>${pesos(c.costo_ha)}/ha${c.costo_ha > B ? " (sobre el presupuesto)" : ""} · faltante ${pct(c[yCol], 2)}</small>`, pts[j][0] / k, pts[j][1] / k);
      return;
    }
    t.ocultar();
  });
  vCmp.addEventListener("pointerleave", () => {
    for (const t of tipsCmp.values()) t.ocultar();
    vCmp.querySelectorAll(".cruz, .cursor").forEach((e) => e.setAttribute("visibility", "hidden"));
  });
  eventosComunes(vCmp);
  vCmp.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-metrica], tr[data-p]"); if (!b) return;
    if (b.dataset.metrica) { metricaCurva = b.dataset.metrica; guardar("comparacion-metrica", metricaCurva); pintarComparacion(); }
    else seleccionarDatos(+b.dataset.p);
  });
  vCmp.addEventListener("keydown", (ev) => {
    const tr = ev.target.closest("tr[data-p]");
    if (tr && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); seleccionarDatos(+tr.dataset.p); }
  });

  // =====================================================================
  // Vistas del área grande: Mapa, Compra, Mosaico, Comparación
  // =====================================================================
  const VISTAS = { com: pintarCompra, mos: pintarMosaico, cmp: pintarComparacion, tec: () => window.SIEMBRA_TECNOLOGIAS() };
  let vista = leer("vista", "mapa");
  if (vista !== "mapa" && !(vista in VISTAS)) vista = "mapa";
  function ponerVista(v) {
    vista = v; guardar("vista", v);
    document.querySelectorAll("#vistas [data-v]").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === v));
    $("#vista").hidden = v === "mapa";
    for (const id of Object.keys(VISTAS)) $(`#vista-${id}`).hidden = id !== v;
    document.body.classList.toggle("vista-activa", v !== "mapa");
    if (v === "mapa") S.invalidar(); else { $("#vista").scrollTop = 0; VISTAS[v](); }
  }
  const repintar = () => { if (vista in VISTAS) VISTAS[vista](); };
  $("#vistas").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-v]"); if (b) ponerVista(b.dataset.v);
    if (ev.target.closest("#ocultar-panel")) {
      const oculto = document.body.classList.toggle("sin-panel");
      guardar("sin-panel", oculto);
      $("#ocultar-panel .ms").textContent = oculto ? "left_panel_open" : "left_panel_close";
      $("#ocultar-panel").setAttribute("aria-label", oculto ? "Mostrar el panel" : "Ocultar el panel");
      $("#ocultar-panel").title = oculto ? "Mostrar el panel" : "Ocultar el panel";
      setTimeout(() => { S.invalidar(); repintar(); }, 0);
    }
  });
  if (leer("sin-panel", false)) $("#ocultar-panel").click();

  // ---------- Parámetros del modelo (pestaña Modelo del panel; solo visible con web/servidor.py) ----------
  const ESQ = M.esquema.parametros, CLAVE_PARAM = "parametros-modelo-v1";
  const omision = Object.fromEntries(Object.entries(ESQ).map(([k, v]) => [k, v.valor]));
  let valores = { ...omision, ...(M.usados || {}), ...leer(CLAVE_PARAM, {}) };
  for (const k of Object.keys(valores)) if (!(k in ESQ)) delete valores[k];

  function pintarParametros() {
    const cont = $("#parametros"); if (!cont) return;
    cont.innerHTML = M.esquema.grupos.map((gr, gi) => `<details ${gi === 0 ? "open" : ""}><summary>${esc(gr.titulo)}</summary>${gr.parametros.map((k) => {
      const e = ESQ[k], v = valores[k], id = `param-${k}`;
      const control = e.tipo === "opcion"
        ? `<select id="${id}" data-k="${k}">${e.opciones.map((o, i) => `<option value="${esc(o)}" ${o === v ? "selected" : ""}>${esc(e.etiquetas?.[i] ?? o)}</option>`).join("")}</select>`
        : `<input id="${id}" data-k="${k}" type="number" inputmode="${e.tipo === "entero" ? "numeric" : "decimal"}" min="${e.min}" max="${e.max}" step="${e.paso ?? "any"}" value="${v}" required>`;
      return `<label class="campo" for="${id}"><span>${esc(e.etiqueta)}${e.unidad ? ` <small style="display:inline;grid-column:auto">(${esc(e.unidad)})</small>` : ""}</span>${control}${e.ayuda ? `<small>${esc(e.ayuda)}</small>` : ""}</label>`;
    }).join("")}</details>`).join("");
    marcarCambios();
  }
  function marcarCambios() {
    let alguno = false;
    document.querySelectorAll("#parametros .campo").forEach((c) => {
      const k = $("[data-k]", c).dataset.k, distinto = M.usados ? valores[k] !== M.usados[k] : false;
      c.dataset.cambio = distinto; alguno ||= distinto;
    });
    const aviso = $("#parametros-aviso"); if (aviso) aviso.hidden = !alguno;
  }
  $("#parametros")?.addEventListener("input", (ev) => {
    const el = ev.target.closest("[data-k]"); if (!el) return;
    const e = ESQ[el.dataset.k];
    valores[el.dataset.k] = e.tipo === "opcion" ? el.value : (el.value === "" ? null : Number(el.value));
    guardar(CLAVE_PARAM, valores); marcarCambios();
  });
  $("#parametros-restablecer")?.addEventListener("click", () => { valores = { ...omision }; guardar(CLAVE_PARAM, valores); pintarParametros(); });
  // app.js manda estos valores al pulsar «Correr modelo»; el servidor los valida y responde con los problemas
  window.SIEMBRA_PARAMETROS = () => ({ ...valores });

  // ---------- Arranque y sincronía con el mapa ----------
  S.alSeleccionar(() => repintar());
  let espera = null;
  window.addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(() => { if (vista === "mos") dibujarMosaico(); else if (vista === "cmp") dibujarGraficas(); }, 120); });
  pintarParametros();
  ponerVista(vista);
})();
