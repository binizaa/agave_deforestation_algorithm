# Servidor local del sitio: sirve web/ y permite correr el modelo desde el botón «Correr modelo».
#   python3 web/servidor.py                      (http://127.0.0.1:8000)
#   MODELO_PYTHON=/ruta/.venv/bin/python python3 web/servidor.py
# MODELO_PYTHON es el Python con las dependencias del modelo; por omisión, el que corre este servidor.
# Al terminar el notebook, copia ../salidas/mapa_siembra.gpkg a web/data/shapefile/, los resultados que muestra la web
# (compra, plantillas, comparación) a web/data/modelo/ y ejecuta build.py.
# Los parámetros de la corrida llegan en el cuerpo del POST, se validan contra datos/parametros_modelo.json
# y pasan al notebook en la variable de entorno MODELO_PARAMS.
import json, os, shutil, subprocess, sys, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WEB      = Path(__file__).resolve().parent
REPO     = WEB.parent
NOTEBOOK = REPO / "modelo_compra_acoplado_v6.ipynb"
DATOS    = REPO / "datos"                         # el notebook lee datos/ y escribe ../salidas
SALIDAS  = REPO.parent / "salidas"
GPKG_WEB = WEB / "data/shapefile/mapa_siembra.gpkg"
MODELO_WEB = WEB / "data/modelo"
PARAMETROS = DATOS / "parametros_modelo.json"
# Resultados que la web lee de cada corrida (build.py los incrusta en index.html)
RESULTADOS = [SALIDAS / n for n in (
    "parametros_usados.json", "resumen_especies.csv", "faltante_poligono.csv", "poligonos_datos_mapa.csv",
    "plantillas_poligono.csv", "plantilla_plan.csv", "resumen_plantillas.csv", "competencia.csv",
    "comparacion_metodos.csv", "comparacion_metodos_poligono.csv", "comparacion_metodos_especie.csv",
    "costo_vs_faltante.csv")] + [REPO / "plan_compra_equilibrado.csv"]
PYTHON   = os.environ.get("MODELO_PYTHON", sys.executable)
HOST     = os.environ.get("HOST", "127.0.0.1")
PUERTO   = int(os.environ.get("PUERTO", "8000"))

ENTRADAS = [DATOS / "especies y poligonos/datos_limpios.csv",
            DATOS / "especies y poligonos/parametros_especies.csv",
            DATOS / "mapa/MapaCONAFOR.shp",
            PARAMETROS]
MODULOS  = ["numpy", "pandas", "scipy", "matplotlib", "geopandas", "shapely", "numba", "nbclient", "nbformat", "ipykernel"]

candado = threading.Lock()
estado = dict(estado="inactivo", celda=0, total=0, seccion="", mensaje="", inicio=None, fin=None, log=[])
proceso = None

def actualizar(**cambios):
    with candado: estado.update(cambios)

def registrar(linea):
    with candado: estado["log"] = (estado["log"] + [linea])[-60:]

def revisar():
    """Lista de problemas que impiden correr el modelo (archivos o módulos faltantes)."""
    problemas = [f"Falta el archivo {p.relative_to(REPO)}" for p in ENTRADAS if not p.exists()]
    if not NOTEBOOK.exists(): problemas.append(f"Falta el notebook {NOTEBOOK.name}")
    modulos = MODULOS + (["openpyxl"] if (DATOS / "especies y poligonos/Competencia.xlsx").exists() else [])
    codigo = f"import importlib.util as u; print(','.join(m for m in {modulos!r} if u.find_spec(m) is None))"
    try:
        r = subprocess.run([PYTHON, "-c", codigo], capture_output=True, text=True, timeout=60)
        faltan = r.stdout.strip()
        if r.returncode: problemas.append(f"No se pudo usar {PYTHON}: {r.stderr.strip()[-200:]}")
        elif faltan: problemas.append(f"Faltan módulos en {PYTHON}: {faltan.replace(',', ', ')}")
    except (OSError, subprocess.TimeoutExpired) as err:
        problemas.append(f"No se pudo usar {PYTHON}: {err}")
    return problemas

def validar_parametros(pedidos):
    """Devuelve (parámetros válidos, problemas). Solo se aceptan los de datos/parametros_modelo.json, dentro de su rango."""
    esquema = json.loads(PARAMETROS.read_text(encoding="utf-8"))["parametros"]
    if not isinstance(pedidos, dict): return {}, ["Los parámetros deben ser un objeto JSON"]
    validos, problemas = {}, []
    for nombre, valor in pedidos.items():
        e = esquema.get(nombre)
        if e is None: problemas.append(f"Parámetro desconocido: {nombre}"); continue
        etiqueta = e.get("etiqueta", nombre)
        if e["tipo"] == "opcion":
            if valor not in e["opciones"]: problemas.append(f"{etiqueta}: «{valor}» no es una opción válida"); continue
        else:
            if isinstance(valor, bool) or not isinstance(valor, (int, float)) or valor != valor:
                problemas.append(f"{etiqueta}: debe ser un número"); continue
            if e["tipo"] == "entero":
                if valor != int(valor): problemas.append(f"{etiqueta}: debe ser entero"); continue
                valor = int(valor)
            if not e["min"] <= valor <= e["max"]:
                problemas.append(f"{etiqueta}: debe estar entre {e['min']} y {e['max']}"); continue
        validos[nombre] = valor
    return validos, problemas

def publicar_resultados(inicio):
    """Copia los resultados de esta corrida a web/data/modelo/ y devuelve la carpeta de respaldo (o None)."""
    viejos = [p.name for p in RESULTADOS if not p.exists() or p.stat().st_mtime < inicio]
    if viejos: raise RuntimeError("El notebook no generó: " + ", ".join(viejos))
    respaldo = None
    if MODELO_WEB.exists():
        respaldo = MODELO_WEB.with_name("modelo.anterior")
        shutil.rmtree(respaldo, ignore_errors=True); shutil.copytree(MODELO_WEB, respaldo)
    MODELO_WEB.mkdir(parents=True, exist_ok=True)
    for p in RESULTADOS: shutil.copy2(p, MODELO_WEB / p.name)
    return respaldo

def correr(parametros):
    global proceso
    try:
        SALIDAS.mkdir(exist_ok=True)
        ejecutado = SALIDAS / (NOTEBOOK.stem + ".ejecutado.ipynb")
        env = dict(os.environ, MPLBACKEND="Agg", PYTHONUNBUFFERED="1", MODELO_PARAMS=json.dumps(parametros))
        inicio = time.time()
        proceso = subprocess.Popen([PYTHON, str(WEB / "correr_modelo.py"), str(NOTEBOOK), str(ejecutado)],
                                   cwd=REPO, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        error = None
        for linea in proceso.stdout:
            linea = linea.rstrip()
            try: dato = json.loads(linea)
            except ValueError: dato = None
            if not isinstance(dato, dict): registrar(linea); continue
            if "error" in dato: error = f"Falló la celda {dato['celda']} ({dato['seccion']}): {dato['error']}"
            else: actualizar(celda=dato["celda"], total=dato["total"], seccion=dato["seccion"],
                             mensaje=f"Celda {dato['celda']} de {dato['total']}")
        codigo = proceso.wait()
        if estado["estado"] == "detenido": return
        if codigo: raise RuntimeError(error or f"El notebook terminó con código {codigo}. Revisa el registro.")

        actualizar(mensaje="Actualizando el sitio")
        nuevo = SALIDAS / "mapa_siembra.gpkg"
        if not nuevo.exists(): raise RuntimeError("El notebook no generó salidas/mapa_siembra.gpkg")
        if nuevo.stat().st_mtime < inicio: raise RuntimeError("salidas/mapa_siembra.gpkg no se actualizó en esta corrida")
        respaldo = GPKG_WEB.with_suffix(".anterior.gpkg")
        if GPKG_WEB.exists(): shutil.copy2(GPKG_WEB, respaldo)
        respaldo_modelo = publicar_resultados(inicio)
        shutil.copy2(nuevo, GPKG_WEB)
        r = subprocess.run([sys.executable, str(WEB / "build.py")], capture_output=True, text=True)
        if r.returncode:                                   # se restaura lo anterior para no dejar el sitio roto
            if respaldo.exists(): shutil.copy2(respaldo, GPKG_WEB)
            if respaldo_modelo: shutil.rmtree(MODELO_WEB, ignore_errors=True); shutil.copytree(respaldo_modelo, MODELO_WEB)
            subprocess.run([sys.executable, str(WEB / "build.py")], capture_output=True)
            raise RuntimeError("build.py falló: " + (r.stderr.strip().splitlines() or ["sin detalle"])[-1])
        actualizar(estado="ok", mensaje="Modelo terminado y sitio actualizado", fin=time.time())
    except Exception as err:
        actualizar(estado="error", mensaje=str(err), fin=time.time())
    finally:
        proceso = None

class Manejador(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(WEB), **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")         # index.html cambia después de cada corrida
        super().end_headers()

    def responder(self, codigo, datos):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode()
        self.send_response(codigo); self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo))); self.end_headers(); self.wfile.write(cuerpo)

    def do_GET(self):
        if self.path == "/api/modelo":
            with candado: self.responder(200, dict(estado, ahora=time.time()))
        else: super().do_GET()

    def do_POST(self):
        if self.path == "/api/modelo":
            with candado:
                if estado["estado"] == "corriendo": return self.responder(409, dict(error="El modelo ya se está corriendo"))
            try:
                largo = int(self.headers.get("Content-Length") or 0)
                cuerpo = json.loads(self.rfile.read(largo) or b"{}") if 0 <= largo <= 100_000 else None
                if not isinstance(cuerpo, dict): raise ValueError
            except ValueError:
                return self.responder(400, dict(error="La petición no es un JSON válido"))
            problemas = revisar()
            parametros = {}
            if not problemas: parametros, problemas = validar_parametros(cuerpo.get("parametros", {}))
            if problemas: return self.responder(400, dict(error="No se puede correr el modelo", problemas=problemas))
            with candado:                                  # dos clics casi a la vez: solo arranca una corrida
                if estado["estado"] == "corriendo": return self.responder(409, dict(error="El modelo ya se está corriendo"))
                estado.update(estado="corriendo", celda=0, total=0, seccion="", mensaje="Iniciando", inicio=time.time(),
                              fin=None, log=[], parametros=parametros)
            threading.Thread(target=correr, args=(parametros,), daemon=True).start()
            self.responder(202, dict(ok=True))
        elif self.path == "/api/modelo/detener":
            p = proceso
            if estado["estado"] != "corriendo" or p is None: return self.responder(409, dict(error="No hay una corrida en curso"))
            actualizar(estado="detenido", mensaje="Corrida detenida; el sitio no cambió", fin=time.time())
            p.terminate()
            self.responder(200, dict(ok=True))
        else: self.send_error(404)

    def log_message(self, fmt, *args):
        if not self.path.startswith("/api/"): super().log_message(fmt, *args)

if __name__ == "__main__":
    print(f"Sitio en http://{HOST}:{PUERTO}  |  Python del modelo: {PYTHON}")
    for p in revisar(): print("  aviso:", p)
    ThreadingHTTPServer((HOST, PUERTO), Manejador).serve_forever()
