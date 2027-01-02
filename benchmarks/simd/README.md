# SIMD128 en Chromium y escala de grises en GCC

## Reproducción

Desde la raíz del repositorio, con Emscripten 4.0.23 activo, CMake, Node.js y Chromium disponibles, ejecutá los siguientes comandos. El script usa Playwright Core con un ejecutable local de Chromium.

```sh
make -f benchmarks/simd/build.mk wasm SIMD=OFF
make -f benchmarks/simd/build.mk wasm SIMD=ON
npm install --prefix build/simd-study --no-save playwright-core@1.66.1
export NODE_PATH="$PWD/build/simd-study/node_modules"
export CHROME="$(command -v chromium)"
node benchmarks/simd/browser.cjs > build/simd-study/browser.csv
```

Las compilaciones de prueba activan el temporizador de [processImage](../../engine/wasm/wasm_bridge.cpp) con el mismo pool de siete workers que la aplicación. Cada módulo corre en una página independiente de Chromium headless. El servidor local solo escucha en 127.0.0.1. Los módulos de prueba permanecen en `build/simd-study/`.

- La entrada es [gato.ppm](../../pics/gato.ppm), escalada al tamaño indicado por el [generador del estudio de hilos](../threads/matrix.cjs). La salida también es PPM.
- Cada combinación de tamaño, filtro e hilos tiene una ejecución de calentamiento por modo y seis mediciones por modo. Se alterna qué modo corre primero. Se puede cambiar `ROUNDS` por otro entero positivo par.
- Se prueban nueve filtros a 1920 × 1080. También se evalúan escala de grises y una cadena de balance de blancos, ajuste lineal, saturación y sepia a 720p, 1080p y 4K. Los parámetros están en [browser.cjs](browser.cjs).
- Los tiempos en milisegundos corresponden a las medianas. El primer valor de cada muestra en el JSON mide `Pipeline::apply`, incluidas las asignaciones de destino. El segundo mide `processSingleImage`, incluida la lectura y escritura en el sistema de archivos de WASM. Se excluyen arranque, creación del pipeline, interfaz y verificación.
- El script verifica la huella SHA-256 del PPM completo en cada ejecución, incluyendo calentamientos y ambos niveles de paralelismo. Esta comparación cubre la salida de 8 bits. Para comparar los buffers nativos Float32 se usa [benchmark-compare](../point-transforms/README.md#comparar-simd-on-y-off).
- En el CSV, un cociente OFF/ON mayor a uno favorece SIMD128. La mejora en el filtro se puede diluir al sumar el resto del trabajo. Diferencias pequeñas en este equipo requieren más muestras para interpretarlas.

## Diagnóstico nativo

Con GCC 15.2, CMake con generador Unix Makefiles, Python 3 y objdump disponibles, ejecutá lo siguiente sin otras compilaciones activas.

```sh
make benchmark-build SIMD=ON
python3 benchmarks/simd/grayscale.py
```

El script reutiliza la línea de compilación de CMake para `grayscale.cpp`. Enlaza cada objeto antes del mismo archivo estático del motor. Conserva `-O3 -ffp-contract=off`, el orden de evaluación y los coeficientes de doble precisión. Genera el ensamblador de cada variante y `grayscale.csv` en `build/simd-study/`. Mide con un hilo, 1920 × 1080, la entrada sintética del benchmark nativo y nueve repeticiones por ronda. Rota el orden de las cuatro variantes y compara las huellas RGB antes de cuantizar.

## Resultados

Equipo Intel Core i7-4790K, Chromium 158.0.8127.0 headless, Emscripten 4.0.23 y GCC 15.2. Se registraron [336 muestras de navegador](browser.json) y se verificaron los [28 pares de medianas](browser.csv). Todos los archivos PPM coincidieron entre modos e hilos para el mismo tamaño y pipeline.

| Cadena con seis hilos | Filtros OFF | Filtros ON | Total OFF | Total ON |
|---|---:|---:|---:|---:|
| 720p | 12,96 | 12,10 | 109,09 | 105,64 |
| 1080p | 22,41 | 21,79 | 218,25 | 220,36 |
| 4K | 80,77 | 74,46 | 880,46 | 883,79 |

En 1080p con un hilo, el ajuste lineal pasó de 10,27 a 7,12 ms. Con seis hilos quedó en 5,17 y 5,21 ms. Para la cadena con seis hilos el tiempo total se movió en ambas direcciones. No hay una ventaja consistente que justifique exigir SIMD128 en el navegador. Conviene separar los costos de lectura, conversión de gamma y escritura en una medición posterior. El resultado solo cubre esta CPU, este navegador y una foto en PPM.

### Escala de grises

| Opción de GCC para grayscale.cpp | Mediana nativa (ms) |
|---|---:|
| Ambas optimizaciones | 7,27 |
| Sin vectorizar bucles | 4,79 |
| Sin SLP | 6,97 |
| Sin ambas | 4,26 |

Las [16 huellas de salida](grayscale.csv) coincidieron. En el bucle principal de `both.asm`, cada iteración lee 48 bytes y escribe 48 bytes, equivalentes a cuatro píxeles RGB Float32. GCC reorganiza los canales y ejecuta 18 instrucciones `mulpd` y 12 `addpd` de dos elementos. Son 36 multiplicaciones y 24 sumas para producir cuatro grises replicados en los tres canales. El recorrido escalar usa tres multiplicaciones y dos sumas por píxel, es decir, 12 y 8 para esos mismos cuatro píxeles. Los coeficientes de `weightedGrey` son de doble precisión en ambas rutas.

La regresión se concentra en la vectorización del bucle. Desactivar solo SLP, que agrupa operaciones independientes de un bloque, mantuvo el cálculo redundante. La prueba no aísla el costo de cada instrucción. En Chromium con seis hilos a 1080p, el mismo filtro tardó 5,46 ms con OFF y 5,49 ms con ON. Evitamos extrapolar la decisión de GCC al módulo web.
