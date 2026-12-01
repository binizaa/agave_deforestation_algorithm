// Portada: coloca las siluetas de las especies sobre las colinas y se cierra con «Entrar al mapa» (o Esc / Enter).
(() => {
  const portada = document.getElementById("portada");
  if (!portada) return;
  const escena = document.getElementById("portada-escena");
  const IMG = window.IMAGENES_INLINE || {};

  // Margen transparente bajo cada silueta (fracción de su alto) para que la planta pise la colina.
  const PIE = { cant: 0, enge: 0, lech: .212, pros: .04, robu: .054, salm: .194, scab: .212, stre: 0, stri: .112, yucc: 0 };
  // Verdes del banner: cada silueta se pinta con uno de ellos (la forma sigue siendo la de la especie).
  const V = { lima: "#a5d65a", claro: "#8fcf5a", medio: "#5fb35a", teal: "#3f9e6e", oscuro: "#2f7a4b", palido: "#c5e88a" };
  // [especie, colina, x %, alto (vh), retardo s, color]
  const PLANTAS = [
    ["pros", "atras", 9, 30, 0.10, V.medio], ["scab", "atras", 72, 10, 0.20, V.oscuro], ["stre", "atras", 87, 18, 0.15, V.teal],
    ["cant", "media", 21, 15, 0.30, V.teal], ["salm", "media", 33, 11, 0.40, V.oscuro], ["robu", "media", 80, 15, 0.35, V.lima], ["yucc", "media", 94, 18, 0.25, V.oscuro],
    ["lech", "frente", 13, 9, 0.55, V.oscuro], ["stri", "frente", 28, 8, 0.65, V.palido], ["lech", "frente", 58, 7, 0.70, V.teal],
    ["enge", "frente", 69, 12, 0.50, V.oscuro], ["salm", "frente", 97, 9, 0.60, V.palido], ["stri", "frente", 2, 7, 0.75, V.oscuro],
  ];
  const CAPA = { atras: 2, media: 4, frente: 6 };

  // Altura de la colina en x (% del ancho) muestreando el trazo del SVG (viewBox 1440 × 400).
  const perfiles = {};
  for (const c of Object.keys(CAPA)) {
    const path = document.getElementById("colina-" + c), L = path.getTotalLength(), pts = [];
    for (let i = 0; i <= 400; i++) { const p = path.getPointAtLength(L * i / 400); if (p.y < 399) pts.push(p); }
    perfiles[c] = (xPct) => {
      const x = xPct / 100 * 1440; let mejor = pts[0];
      for (const p of pts) if (Math.abs(p.x - x) < Math.abs(mejor.x - x) && p.y < 399) mejor = p;
      return (400 - mejor.y) / 400 * 100;
    };
  }

  for (const [id, colina, x, h, d, c] of PLANTAS) {
    if (!IMG[id]) continue;
    const el = document.createElement("div");
    el.className = "planta";
    el.style.cssText = `left:${x}%; z-index:${CAPA[colina]}; --h:${h}; --p:${PIE[id]}; --b:${(perfiles[colina](x) - 1.5).toFixed(2)}%; --d:${d}s; --c:${c}`;
    el.style.setProperty("--m", `url("${IMG[id]}")`);
    escena.appendChild(el);
  }

  // Nubes planas que cruzan el cielo despacio.
  const NUBE = '<path d="M20 60 a28 28 0 0 1 30-34 a36 36 0 0 1 66-6 a26 26 0 0 1 38 20 a20 20 0 0 1 -4 40 H28 a20 20 0 0 1 -8 -20z"/>';
  [[8, 150, 70, -10], [22, 110, 95, -55], [14, 90, 120, -85], [30, 130, 85, -30]].forEach(([top, w, dur, delay]) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 160 80"); s.setAttribute("class", "nube"); s.setAttribute("aria-hidden", "true");
    s.style.cssText = `top:${top}vh; left:0; width:${w}px; animation-duration:${dur}s; animation-delay:${delay}s`;
    s.innerHTML = NUBE; portada.insertBefore(s, portada.firstChild);
  });

  document.body.style.overflow = "hidden";
  const entrar = document.getElementById("portada-entrar");
  function cerrar(vista) {
    if (portada.classList.contains("saliendo")) return;
    portada.classList.add("saliendo");
    if (vista) document.querySelector(`#vistas [data-v="${vista}"]`)?.click();
    const fin = () => { portada.hidden = true; window.SIEMBRA?.invalidar?.(); document.getElementById("buscar")?.focus({ preventScroll: true });
      document.dispatchEvent(new CustomEvent("portada-cerrada", { detail: vista || "mapa" })); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) fin(); else setTimeout(fin, 500);
    document.removeEventListener("keydown", teclas);
  }
  function teclas(e) { if (e.key === "Escape" || (e.key === "Enter" && document.activeElement === document.body)) cerrar(); }
  entrar.addEventListener("click", () => cerrar());
  document.getElementById("portada-compra").addEventListener("click", () => cerrar("com"));
  document.addEventListener("keydown", teclas);
})();
