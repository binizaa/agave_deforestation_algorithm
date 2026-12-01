// Barra deslizante del navbar y guía animada (foco que se mueve entre elementos + tarjeta con pasos).
(() => {
  const $ = (s) => document.querySelector(s);
  const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------- Barra verde bajo la vista activa ----------
  const links = $(".nav-links"), barra = $(".nav-barra");
  function moverBarra() {
    const b = links.querySelector('[aria-checked="true"]'); if (!b) return;
    barra.style.width = b.offsetWidth - 20 + "px";
    barra.style.transform = `translateX(${b.offsetLeft + 10}px)`;
  }
  new MutationObserver(moverBarra).observe(links, { subtree: true, attributes: true, attributeFilter: ["aria-checked"] });
  addEventListener("resize", moverBarra);
  document.fonts?.ready.then(moverBarra);
  moverBarra();

  // ---------- Guía ----------
  const IMG = window.IMAGENES_INLINE || {};
  const vista = (v) => $(`#vistas [data-v="${v}"]`)?.click();
  const pestana = (id) => $(`#${id}`)?.click();
  // [selector o null (centro), ícono, título, texto, preparar()]
  const PASOS = [
    [null, "waving_hand", "¡Bienvenido!", "En un minuto te muestro cómo moverte por la plataforma. Puedes salir cuando quieras con Esc.", () => vista("mapa")],
    [".nav-links", "dashboard", "Elige qué ver", "Desde aquí cambias entre el mapa, el plan de compra, el mosaico de siembra, la comparación de métodos y las tecnologías."],
    ["#mapa", "map", "El mapa", `Cada punto es una planta en su lugar real. Pruébalo: acércate o aléjate con estos botones (${matchMedia("(pointer: coarse)").matches ? "o pellizcando la pantalla" : "o con la rueda del mouse"}) y toca una planta para ver su ficha.`, null, "zoom"],
    ["#modo", "hexagon", "Plantas o polígonos", "Dibuja cada planta con su silueta o como hexágonos de color pegados, para ver el acomodo de un vistazo."],
    [".busqueda .caja", "search", "Busca", "Escribe un número de polígono o el nombre de una especie para ir directo a ella."],
    [".acciones", "zoom_in", "Acércate o aléjate", "«Detalle 80 m» te lleva a ver planta por planta; «Todo el predio» muestra los 31 polígonos."],
    [".tabs", "tune", "Filtros", "Prende o apaga especies, elige un polígono, cambia el fondo del mapa o registra reportes de campo.", () => pestana("tab-esp")],
    ['#vistas [data-v="com"]', "shopping_cart", "Plan de compra", "Cuántas plantas de cada especie comprar en cada polígono y cuánto cuesta, por escenario de presupuesto."],
    ['#vistas [data-v="mos"]', "grid_view", "Mosaico", "La plantilla de 14 × 47 que acomoda las especies para que compitan lo menos posible entre vecinas."],
    ['#vistas [data-v="cmp"]', "compare_arrows", "Comparación", "Qué se gana y qué se pierde con cada método de plantación."],
    ["#tab-mod", "play_circle", "Corre el modelo", "Cambia presupuestos o iteraciones y vuelve a calcular todo. Solo aparece con el servidor local.", () => pestana("tab-mod")],
    ["#guia-btn", "explore", "¡Listo!", "Vuelve a esta guía cuando quieras desde aquí. ¡A sembrar!", () => pestana("tab-esp")],
  ];

  const raiz = document.createElement("div");
  raiz.id = "guia"; raiz.hidden = true;
  raiz.setAttribute("role", "dialog"); raiz.setAttribute("aria-modal", "true"); raiz.setAttribute("aria-labelledby", "guia-titulo");
  raiz.innerHTML = `<div class="guia-bloqueo"></div><div class="guia-foco"></div>
    <div class="guia-tarjeta"><button class="guia-saltar" type="button" aria-label="Cerrar la guía"><span class="ms">close</span></button><div class="guia-cont"></div></div>`;
  document.body.appendChild(raiz);
  const foco = raiz.querySelector(".guia-foco"), tarjeta = raiz.querySelector(".guia-tarjeta"), cont = raiz.querySelector(".guia-cont");

  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  let pasos = [], i = 0;

  function plantas() {
    const lista = ["salm", "cant", "pros", "lech", "yucc"].filter((id) => IMG[id]);
    const verdes = ["#5fb35a", "#3f9e6e", "#2f7a4b", "#8fcf5a", "#3f9e6e"];
    return `<div class="guia-plantas" aria-hidden="true">${lista.map((id, k) =>
      `<span style="--m:url('${IMG[id]}'); --c:${verdes[k]}; --d:${-k * 0.4}s; --d0:${0.1 + k * 0.08}s"></span>`).join("")}</div>`;
  }

  function colocar() {
    const [sel] = pasos[i], el = sel && $(sel);
    const W = tarjeta.offsetWidth, H = tarjeta.offsetHeight, m = 16;
    if (!el) {
      foco.classList.add("centro");
      Object.assign(foco.style, { top: innerHeight / 2 + "px", left: innerWidth / 2 + "px", width: "0px", height: "0px" });
      Object.assign(tarjeta.style, { top: (innerHeight - H) / 2 + "px", left: (innerWidth - W) / 2 + "px" });
      return;
    }
    foco.classList.remove("centro");
    const r = el.getBoundingClientRect(), p = 6;
    const t = Math.max(4, r.top - p), l = Math.max(4, r.left - p);
    const w = Math.min(innerWidth - 8, r.right + p) - l, h = Math.min(innerHeight - 8, r.bottom + p) - t;
    Object.assign(foco.style, { top: t + "px", left: l + "px", width: w + "px", height: h + "px", borderRadius: Math.min(16, h / 2) + "px" });
    let top, left;
    if (t + h + 14 + H < innerHeight - m) { top = t + h + 14; left = l + w / 2 - W / 2; }           // abajo
    else if (t - 14 - H > m) { top = t - 14 - H; left = l + w / 2 - W / 2; }                       // arriba
    else if (l + w + 14 + W < innerWidth - m) { left = l + w + 14; top = t + h / 2 - H / 2; }      // derecha
    else if (l - 14 - W > m) { left = l - 14 - W; top = t + h / 2 - H / 2; }                       // izquierda
    else { top = innerHeight - H - m; left = (innerWidth - W) / 2; }                               // encima, abajo al centro
    tarjeta.style.left = Math.max(m, Math.min(innerWidth - W - m, left)) + "px";
    tarjeta.style.top = Math.max(m, Math.min(innerHeight - H - m, top)) + "px";
  }

  function mostrar(n) {
    i = n;
    const [, ico, titulo, texto, prep, extra] = pasos[i];
    prep?.();
    const ultimo = i === pasos.length - 1;
    cont.innerHTML = `${i === 0 ? plantas() : `<div class="guia-ico"><span class="ms">${ico}</span></div>`}
      <h2 id="guia-titulo">${titulo}</h2><p>${texto}</p>${extra === "zoom" ? `<div class="guia-zoom">
        <button type="button" data-z="out" aria-label="Alejar el mapa"><span class="ms">remove</span></button>
        <span>Zoom</span>
        <button type="button" data-z="in" aria-label="Acercar el mapa"><span class="ms">add</span></button></div>` : ""}
      <div class="guia-pie"><div class="guia-puntos" aria-label="Paso ${i + 1} de ${pasos.length}">${pasos.map((_, k) => `<i class="${k === i ? "si" : ""}"></i>`).join("")}</div>
        <div class="guia-btns">${i ? '<button type="button" class="ant">Anterior</button>' : '<button type="button" class="ant">Saltar</button>'}
          <button type="button" class="sig">${ultimo ? "Terminar" : i ? "Siguiente" : "Empezar"}</button></div></div>`;
    cont.classList.remove("entra"); void cont.offsetWidth; cont.classList.add("entra");
    requestAnimationFrame(() => { colocar(); cont.querySelector(".sig").focus({ preventScroll: true }); });
  }

  function abrir() {
    vista("mapa");
    document.body.classList.remove("panel-abierto");
    pasos = PASOS.filter(([sel], k) => k === 0 || visible($(sel)));
    raiz.hidden = false;
    $("#guia-btn").classList.remove("latido");
    mostrar(0);
    addEventListener("keydown", teclas); addEventListener("resize", colocar);
  }
  function cerrar() {
    raiz.hidden = true; guardar("guia-vista", true);
    removeEventListener("keydown", teclas); removeEventListener("resize", colocar);
    $("#guia-btn").focus({ preventScroll: true });
  }
  function teclas(e) {
    if (e.key === "Escape") cerrar();
    else if (e.key === "ArrowRight") i < pasos.length - 1 ? mostrar(i + 1) : cerrar();
    else if (e.key === "ArrowLeft" && i > 0) mostrar(i - 1);
  }
  raiz.addEventListener("click", (e) => {
    const z = e.target.closest("[data-z]");
    if (z) { document.querySelector(z.dataset.z === "in" ? ".leaflet-control-zoom-in" : ".leaflet-control-zoom-out")?.click(); return; }
    if (e.target.closest(".guia-saltar")) cerrar();
    else if (e.target.closest(".sig")) i < pasos.length - 1 ? mostrar(i + 1) : cerrar();
    else if (e.target.closest(".ant")) i > 0 ? mostrar(i - 1) : cerrar();
  });
  $("#guia-btn").addEventListener("click", abrir);

  // Primera visita: la guía arranca sola al entrar al mapa desde la portada; si no, el botón late para invitar.
  document.addEventListener("portada-cerrada", (e) => {
    if (leer("guia-vista", false)) return;
    if (e.detail === "mapa") setTimeout(abrir, 350); else $("#guia-btn").classList.add("latido");
  });
  window.SIEMBRA_GUIA = abrir;
})();
