# Perfil por imagen

El motor procesa el archivo una sola vez por solicitud. El perfil es opcional y usa un reloj monotónico en el hilo que coordina la imagen. Los tiempos incluyen las esperas a los trabajadores. No se suman tiempos de CPU de varios hilos.

## CLI

Prepará `pipeline.json`, `pics/` y `output/` como en un lote normal. El procesamiento escribe las imágenes y estadísticas habituales. Para guardar el perfil en un archivo separado, ejecutá desde el directorio de trabajo del lote lo siguiente.

```sh
./build/imgengine --profile > profile.json
./build/imgengine --threads 1 --profile > profile-single.json
```

El JSON del lote tiene `setupMs` (lectura y validación de la configuración, listado y preparación del lote), `images` y `totalMs`. El total incluye armar los registros por imagen y excluye imprimir el JSON final. Los avisos siguen en stderr. Si el lote falla, verificá el código de salida antes de leer el informe.

## WASM

La interfaz sigue usando `processImage`. Después de preparar el pipeline y el archivo en MEMFS, una herramienta puede solicitar el mismo registro por imagen que la CLI.

```js
engine.processImageProfiled(job.pipeline, fileName, (error, profileJson) => {
    if (error) {
        console.error(error);
        return;
    }
    const profile = JSON.parse(profileJson);
    console.table(profile.stagesMs);
    console.table(profile.filters);
});
```

El callback recibe una cadena vacía en el segundo argumento si hay un error. El registro excluye la creación del pipeline, la transferencia inicial a MEMFS, la serialización del informe, la interfaz y la descarga del resultado. Para comparar el tiempo percibido desde JavaScript, medí también el intervalo entre la llamada y el callback.

## Contrato

Cada registro tiene `input`, `output`, `width`, `height` de entrada después de orientar la imagen, `totalMs`, `stagesMs` y `filters`. La suma de las etapas coincide con el total salvo redondeo. Los tiempos de `filters[]` ya están incluidos en `stagesMs.filters`. Cada paso conserva su índice original desde cero, identificador y milisegundos. Se omiten los desactivados. La suma de pasos puede ser menor que el total de filtros porque el motor también gestiona los buffers entre pasos.

| Campo de stagesMs | Trabajo incluido |
|---|---|
| read | Apertura, lectura y desplazamientos del archivo de entrada |
| decode | Procesamiento del códec, descontando la lectura y la conversión separada |
| readDecode | Lectura y decodificación de JPEG, BMP y TGA juntas, por la cantidad de llamadas pequeñas a stdio |
| linearize | Conversión de bytes a Float32 y gamma de entrada de STB |
| orientation | Consulta de los metadatos de orientación, incluida su lectura |
| unpack | Construcción de la imagen, reordenamiento por orientación, RGB y alpha. En WebP incluye la consulta de la tabla de gamma, por lo que linearize queda en cero |
| filters | Ejecución del pipeline y administración de destinos |
| analysis | Cálculo de estadísticas e histogramas solicitados |
| exportAnalysis | Generación y escritura del JSON de análisis y gráficos nativos |
| raster | Reserva del raster, preparación del color y composición sobre fondo si corresponde |
| gamma | Conversión perceptual de salida |
| quantize | Conversión a bytes, empaquetado y conversión a gris si corresponde |
| encode | Trabajo del codificador sin sus operaciones de escritura |
| write | Apertura, escritura y cierre de la salida, incluida la cabecera de PPM o PGM |
| encodeWrite | Codificación y escrituras intercaladas de JPEG, BMP y TGA. La apertura y cierre de la salida permanecen en write |
| other | Despacho, resolución de nombres y trabajo restante |

Los relojes y las llamadas de E/S tienen costo. STB llega a emitir un byte por llamada al escribir JPEG. Los campos agrupados evitan medir cada byte. Los tiempos de una etapa agrupada se registran una sola vez. El perfil mide las llamadas a stdio y MEMFS, sin garantizar persistencia física. El lector instrumentado usa funciones internas de la versión incluida de STB para separar sus etapas. El motor usa una [tabla de entrada](../input-lut/README.md) desde la optimización posterior a este estudio. Al actualizar la dependencia, verificá que siga coincidiendo con `stbi__loadf_main`. La salida instrumentada separa el bucle habitual en bloques de hasta 4096 píxeles para medir preparación, gamma y cuantización sin consultar el reloj por píxel. Los tiempos son diagnósticos. Para medir una mejora global, compará también ejecuciones normales.

## Reproducir en Chromium

Con el módulo reconstruido, Playwright Core y Chromium como en el [estudio de SIMD](../simd/README.md), ejecutá lo siguiente desde la raíz.

```sh
WASM_DIR=build/web node benchmarks/profile/browser.cjs > build/profile-browser.json
```

El ensayo usa la misma foto a 1920 × 1080 y la misma cadena de cuatro filtros del estudio de SIMD. El motor genera una entrada por formato. Cada caso conserva el formato de entrada al exportar. Se alterna el orden de una ejecución normal y otra instrumentada por ronda, se descarta un par de calentamiento y se guardan cinco pares. Cada par debe producir exactamente los mismos bytes. El archivo JSON contiene los tiempos de pared de ambos modos y el detalle del modo instrumentado.

### Mediciones de referencia

[Datos de Chromium 158](browser.json) en un i7-4790K, Emscripten 4.0.23 sin SIMD128. Medianas en milisegundos de cinco pares por formato. Las dos primeras columnas miden el tiempo desde JavaScript. Las restantes son etapas seleccionadas del perfil interno.

| Formato | Normal | Perfil | Linealización | Filtros | Gamma de salida | Codificación |
|---|---:|---:|---:|---:|---:|---:|
| PPM | 222,3 | 211,2 | 83,55 | 22,89 | 68,94 | 0,02 |
| PNG | 518,9 | 502,1 | 85,36 | 22,94 | 69,76 | 257,56 |
| JPEG | 391,7 | 387,9 | 83,93 | 22,92 | 69,93 | 112,91 |
| WebP | 708,1 | 696,5 | incluida en unpack | 22,32 | 72,17 | 512,42 |

En JPEG, la última columna incluye las llamadas de escritura del codificador. En PPM la mayor parte del trabajo de salida después de cuantizar corresponde a escritura. Las medianas se calculan por separado y pueden no sumar el total. Las diferencias entre tiempo normal e instrumentado incluyen ruido y cambios de acceso a memoria. No constituyen evidencia de una aceleración por instrumentar. Los 24 pares, incluidos los calentamientos, coincidieron byte a byte.
