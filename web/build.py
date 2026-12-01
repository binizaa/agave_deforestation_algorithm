# Arma el sitio en un solo archivo: index.html (documento completo para cualquier servidor)
# y artifact.html (mismo contenido sin <html>/<head>, para publicarlo como Artifact).
import pathlib, sys
import math, sqlite3, unicodedata
raiz = pathlib.Path(__file__).parent
css = pathlib.Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else (raiz / "src/leaflet.css").read_text()
html = (raiz / "src/app.html").read_text()
# Las imágenes de img/ se incrustan como data URI para que index.html funcione solo, incluso con doble clic
import base64, json
imgs = {f.stem: "data:image/png;base64," + base64.b64encode(f.read_bytes()).decode() for f in sorted((raiz / "img").glob("*.png"))}

def normalizar(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto.casefold()) if unicodedata.category(c) != "Mn")

archivo_plantas = raiz / "data/shapefile/mapa_siembra.gpkg"
plantas_js = "window.PLANTAS_REALES = null;\n"
if archivo_plantas.exists():
    indices_especie = {
        normalizar(nombre): indice
        for indice, nombre in enumerate((
            "Agave lechuguilla", "Agave salmiana", "Agave scabra", "Agave striata",
            "Opuntia cantabrigiensis", "Opuntia engelmannii", "Opuntia robusta",
            "Opuntia streptacantha", "Prosopis laevigata", "Yucca filifera", "vacío",
        ))
    }
    conn = sqlite3.connect(archivo_plantas)
    try:
        capa = conn.execute(
            "SELECT srs_id FROM gpkg_contents WHERE table_name = 'puntos' AND data_type = 'features'"
        ).fetchone()
        if not capa or capa[0] != 32614:
            raise ValueError("El GeoPackage debe incluir la capa «puntos» en EPSG:32614.")
        columnas = {fila[1] for fila in conn.execute('PRAGMA table_info("puntos")')}
        requeridas = {"x", "y", "fila", "columna", "pol_mapa", "especie", "cambiado"}
        if not requeridas.issubset(columnas):
            raise ValueError(f"Faltan campos en la capa «puntos»: {', '.join(sorted(requeridas - columnas))}.")
        plantas = []
        especies_desconocidas = set()
        for este, norte, especie, poligono, fila, columna, cambiado in conn.execute(
            "SELECT x, y, especie, pol_mapa, fila, columna, cambiado FROM puntos ORDER BY fid"
        ):
            indice = indices_especie.get(normalizar(especie or ""))
            if indice is None:
                especies_desconocidas.add(especie or "")
                continue
            if este is None or norte is None or not math.isfinite(este) or not math.isfinite(norte):
                raise ValueError("La capa «puntos» contiene coordenadas vacías o inválidas.")
            plantas.append([
                este, norte, indice, poligono or 0, fila if fila is not None else -1,
                columna if columna is not None else -1, bool(cambiado),
            ])
        if especies_desconocidas:
            nombres = ", ".join(sorted(especies_desconocidas)[:5])
            raise ValueError(f"Especies sin imagen/configuración en app.js: {nombres}.")
        if not plantas:
            raise ValueError("La capa «puntos» no contiene plantas.")
        plantas_js = "window.PLANTAS_REALES = " + json.dumps(plantas, separators=(",", ":"), ensure_ascii=False) + ";\n"
    finally:
        conn.close()

# ---------- Resultados del modelo (pestañas Compra, Mosaico y Comparación) ----------
# Se leen de data/modelo/, que servidor.py llena tras cada corrida; el plan de compra cae al CSV de la raíz si falta.
import csv
MODELO_DIR = raiz / "data/modelo"
ORDEN_ESPECIES = ("Agave lechuguilla", "Agave salmiana", "Agave scabra", "Agave striata", "Opuntia cantabrigiensis",
                  "Opuntia engelmannii", "Opuntia robusta", "Opuntia streptacantha", "Prosopis laevigata", "Yucca filifera")
INDICE_ESPECIE = {normalizar(n): i for i, n in enumerate(ORDEN_ESPECIES + ("vacío",))}

def numero(v):
    if v is None or v == "": return None
    try: x = float(v)
    except ValueError: return v
    return int(x) if x.is_integer() and "." not in v and "e" not in v.lower() else (x if math.isfinite(x) else None)

def leer_csv(nombre, respaldo=None):
    ruta = MODELO_DIR / nombre
    if not ruta.exists() and respaldo is not None and respaldo.exists(): ruta = respaldo
    if not ruta.exists(): return None
    with open(ruta, newline="", encoding="utf-8-sig") as f:
        return [{k: numero(v) for k, v in fila.items()} for fila in csv.DictReader(f)]

def indice_especie(nombre):
    i = INDICE_ESPECIE.get(normalizar(str(nombre)).replace("vacio", "vacío"))
    if i is None: raise ValueError(f"Especie desconocida en los resultados del modelo: {nombre}")
    return i

def plantilla(filas):
    # Bloque de 14 × 47 como lista de índices de especie, en orden fila-columna (como `pos` en el notebook)
    filas = sorted(filas, key=lambda r: (r["fila"], r["columna"]))
    return [indice_especie(r["especie"]) for r in filas]

modelo = {"esquema": json.loads((raiz.parent / "datos/parametros_modelo.json").read_text(encoding="utf-8"))}
usados = MODELO_DIR / "parametros_usados.json"
modelo["usados"] = json.loads(usados.read_text(encoding="utf-8")) if usados.exists() else None
plan = leer_csv("plan_compra_equilibrado.csv", raiz.parent / "plan_compra_equilibrado.csv")
modelo["plan"] = [[r["escenario"], r["presupuesto_ha"], r["puntos_malla_ha"], r["poligono"], r["area_ha"],
                   indice_especie(r["especie"]), r["q_siembra"], r["q_reposicion"], r["costo"]] for r in plan] if plan else None
falt = leer_csv("faltante_poligono.csv")
modelo["faltante"] = [[r["escenario"], r["poligono"], indice_especie(r["especie"]), r["meta"], r["faltante_esperado"]]
                      for r in falt] if falt else None
modelo["resumen_especies"] = leer_csv("resumen_especies.csv")
mapa = leer_csv("poligonos_datos_mapa.csv")
modelo["datos_a_mapa"] = {r["pol_datos"]: r["pol_mapa"] for r in mapa} if mapa else None
pl = leer_csv("plantillas_poligono.csv")
if pl:
    por_pol = {}
    for r in pl: por_pol.setdefault(r["poligono"], []).append(r)
    modelo["plantillas"] = {p: plantilla(f) for p, f in por_pol.items()}
else: modelo["plantillas"] = None
pp = leer_csv("plantilla_plan.csv")
modelo["plantilla_plan"] = plantilla(pp) if pp else None
modelo["resumen_plantillas"] = leer_csv("resumen_plantillas.csv")
comp = leer_csv("competencia.csv")
modelo["competencia"] = [[r[n] for n in ORDEN_ESPECIES] for r in sorted(comp, key=lambda r: indice_especie(r[""]))] if comp else None
modelo["metodos"] = leer_csv("comparacion_metodos.csv")
modelo["metodos_especie"] = leer_csv("comparacion_metodos_especie.csv")
modelo["metodos_poligono"] = leer_csv("comparacion_metodos_poligono.csv")
modelo["curva"] = leer_csv("costo_vs_faltante.csv")
modelo_js = "window.MODELO = " + json.dumps(modelo, separators=(",", ":"), ensure_ascii=False) + ";\n"

datos = ((raiz / "data/poligonos_utm.js").read_text() + plantas_js + modelo_js
         + "window.IMAGENES_INLINE = " + json.dumps(imgs) + ";\n")
html = (html.replace("/*LEAFLET_CSS*/", css).replace("/*DATA*/", datos).replace("/*APP*/", (raiz / "src/app.js").read_text())
        .replace("/*RESULTADOS*/", (raiz / "src/resultados.js").read_text())
        .replace("/*TECNOLOGIAS*/", (raiz / "src/tecnologias.js").read_text())
        .replace("/*GUIA*/", (raiz / "src/guia.js").read_text())
        .replace("/*PORTADA*/", (raiz / "src/portada.js").read_text()))
(raiz / "artifact.html").write_text(html)
doc = ('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
       '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
       '<style>body{margin:0}[hidden]{display:none!important}</style>\n')
head, _, body = html.partition('<div class="app">')
(raiz / "index.html").write_text(doc + head + '</head>\n<body>\n<div class="app">' + body + "</body>\n</html>\n")
print("ok", len(html))
