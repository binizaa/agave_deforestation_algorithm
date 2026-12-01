# Agave deforestation algorithm

## Mapa de siembra (`web/`)

Sitio web para visualizar los 31 polígonos del proyecto CONAFOR (196 ha, WGS 84 / UTM zona 14N) sobre un mapa geográfico real, con cada planta dibujada en su posición.

### Imágenes por especie

Las ilustraciones de cada especie están en `web/img/` (extraídas del diseño de Canva, en el orden de la leyenda). Al acercarse, cada planta se dibuja con su imagen; en la vista lejana se usa un punto del color de la especie. Para cambiar una ilustración, reemplaza el PNG (fondo transparente) con el mismo nombre y ejecuta `python3 web/build.py`, que las incrusta en `index.html`.

| archivo | especie |
|---|---|
| `lech.png` | Agave lechuguilla |
| `salm.png` | Agave salmiana |
| `scab.png` | Agave scabra |
| `stri.png` | Agave striata |
| `cant.png` | Opuntia cantabrigiensis |
| `enge.png` | Opuntia engelmannii |
| `robu.png` | Opuntia robusta |
| `stre.png` | Opuntia streptacantha |
| `pros.png` | Prosopis laevigata |
| `yucc.png` | Yucca filifera |

### Resultados del modelo y parámetros

Arriba del área grande hay un selector **Mapa · Compra · Mosaico · Comparación**. Las tres vistas de resultados ocupan el área del mapa, y el botón a la izquierda del selector oculta el panel lateral para tener todo el ancho:

- **Compra**: plan por escenario (A/B/C), con plantas a sembrar, reposición, gasto frente al presupuesto y cobertura esperada. Hay una tabla ordenable de polígonos y el detalle por especie del polígono elegido. El plan se descarga en CSV.
- **Mosaico**: la plantilla de 14 × 47 de cada polígono, coloreada por especie o por competencia local. Muestra la competencia total Z comparada con la esperada al azar y con la cota inferior.
- **Comparación**: los cuatro métodos de plantación de la sección 7, con el faltante por especie y la curva de costo contra faltante.

Los parámetros del modelo viven en `datos/parametros_modelo.json` (valor por omisión, rango y etiqueta). El notebook los lee de ahí. Con `web/servidor.py`, la pestaña **Modelo** los muestra como formulario: el servidor los valida y los pasa al notebook en `MODELO_PARAMS`. Al terminar, copia los resultados a `web/data/modelo/` y `build.py` los incrusta en `index.html`.

### Estructura

```
web/
  index.html            sitio listo para abrir (generado)
  img/                  ilustraciones de cada especie
  build.py              une src/ + data/ en index.html
  servidor.py           servidor local con el botón «Correr modelo»
  correr_modelo.py      ejecuta el notebook e informa el avance (lo usa servidor.py)
  shp_a_js.py           convierte el shapefile a data/poligonos_utm.js (pyshp)
  src/app.html          maquetación y estilos
  src/app.js            mapa, proyección UTM, generación y dibujo de plantas
  src/resultados.js     vistas Compra, Mosaico y Comparación (área grande) y formulario de parámetros
  src/portada.js        pantalla de bienvenida (escena con las siluetas de las especies)
  src/tecnologias.js    vista Tecnologías (logos de Simple Icons, CC0)
  src/guia.js           barra del navbar y guía animada (botón «Guía»)
  data/modelo/          resultados de la última corrida del notebook (los llena servidor.py)
  src/leaflet.css       estilos de Leaflet 1.9.4
  data/shapefile/       MapaCONAFOR.* y mapa_siembra.gpkg (datos de plantas)
  data/poligonos.geojson  polígonos en WGS 84
  data/poligonos_utm.js   polígonos en UTM usados por el sitio
```

Después de editar algo en `src/` o `data/`, ejecuta `python3 web/build.py` para regenerar `web/index.html`.
