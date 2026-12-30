# Archivos abiertos y memoria al procesar imágenes en WASM

Comparamos el motor anterior (`b0ac5aa`) y el corregido (`7e2b298`) con el mismo frontend. El primero abría el archivo de salida dos veces y dejaba una referencia abierta en MEMFS. El segundo elimina la apertura redundante en [write_image](../../engine/src/io/image_io.cpp).

## Resultados

Medianas de tres repeticiones por versión, de anterior a corregida. [54 mediciones](results.jsonl) y [validación y resumen](summary.py).

| Formato | Imágenes | Archivos abiertos extra | Pico adicional (MiB) | PSS adicional al terminar (MiB) | Tiempo (ms) |
|---|---:|---:|---:|---:|---:|
| JPG | 1 | 1 → 0 | 2.3 → 2.4 | 2.3 → 2.4 | 191 → 202 |
| JPG | 10 | 10 → 0 | 12.6 → 11.4 | 12.6 → 10.9 | 2008 → 1989 |
| JPG | 100 | 100 → 0 | 82.3 → 57.9 | 82.3 → 54.4 | 18719 → 18467 |
| PPM | 1 | 1 → 0 | 13.6 → 13.5 | 13.5 → 13.5 | 140 → 134 |
| PPM | 10 | 10 → 0 | 82.2 → 56.7 | 82.2 → 50.5 | 1362 → 1244 |
| PPM | 100 | 100 → 0 | 600.5 → 352.6 | 511.4 → 244.6 | 13493 → 13759 |
| PNG | 1 | 1 → 0 | 12.8 → 12.6 | 12.8 → 11.1 | 528 → 515 |
| PNG | 10 | 10 → 0 | 56.9 → 48.3 | 56.8 → 32.8 | 4704 → 4929 |
| PNG | 100 | 100 → 0 | 430.1 → 255.6 | 425.8 → 234.1 | 47866 → 49026 |

Con 100 imágenes, el pico adicional de PSS bajó un 30 % para JPEG, un 41 % para PPM y un 41 % para PNG. En las 27 corridas del motor anterior quedó abierto un archivo por imagen. En las 27 del corregido el conteo se mantuvo estable. Los tiempos de 100 imágenes variaron menos del 3 % en ambos sentidos, sin una mejora sistemática de velocidad. Estos porcentajes corresponden al incremento sobre la base de cada navegador, no al consumo total de Chromium.

## Método

El [runner](run.cjs) reutiliza la preparación de imágenes, el procesamiento y el muestreo de memoria del [estudio de Live Preview](../live-preview/run.cjs). Cada observación arranca un Chromium nuevo, procesa una imagen de calentamiento y mide un lote con Invert. Se usa mountain.jpg a 1280 × 720, con la misma codificación de entrada y salida. Cada lote contiene copias de la imagen con nombres distintos. Se alterna el orden de las dos versiones en cada par.

- Los archivos abiertos extra son la diferencia de entradas activas en `FS.streams` antes y después del lote. Se excluye el calentamiento.
- La memoria es la suma del PSS de los procesos de Chromium en Linux, relativa al valor posterior al calentamiento. Se muestrea durante el procesamiento con pausas de 40 ms y al terminar. Puede haber picos entre muestras. La última lectura incluye los resultados y no mide la memoria que queda después de cerrar la pestaña.
- El tiempo incluye entrada, motor, guardado en OPFS y descarte del resultado anterior. Se verifican la cantidad de salidas, los tamaños positivos y la igualdad de bytes totales entre versiones. No se compara el contenido byte a byte.
- Las pruebas de exportación de ZIP y carpeta parten de resultados ya generados. Quedan fuera del intervalo medido, al igual que los gestos del editor y el renderizado de vistas previas.

## Reproducción

Desde la raíz del repositorio, con el frontend de `7e2b298`, ambas revisiones disponibles en Git, dependencias de frontend instaladas, Node 22, Playwright 1.66.1 y Chromium 158.0.8127.0. Usar NODE_PATH si Playwright está instalado en otra carpeta y CHROMIUM_PATH para seleccionar el ejecutable. Guardar los resultados nuevos en una carpeta separada.

```sh
out=$(mktemp -d)
cp benchmarks/wasm-file-handles/summary.py "$out/"
node benchmarks/wasm-file-handles/run.cjs > "$out/results.jsonl"
python3 "$out/summary.py"
```
