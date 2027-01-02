# Transformaciones RGB y autovectorización

Desde la raíz del repositorio, con CMake, Python 3 y GCC disponibles, ejecutá lo siguiente.

```sh
make benchmark
make benchmark BENCH_ARGS="1919 1079 4 9"
build/imgengine_benchmark 1920 1080 1 9 > build/filters.csv
make vector-report
```

Los cuatro argumentos indican ancho, alto, límite de hilos y repeticiones. El valor predeterminado es 1920 × 1080 con un hilo y nueve repeticiones. El [ejecutable](../../engine/benchmarks/filters.cpp) se compila a demanda. Para comparar revisiones, guardá el CSV de cada binario y usá el mismo equipo, compilador, argumentos y carga del sistema.

La entrada RGB se genera con MT19937 y semilla 42. Cada filtro recibe la misma fuente en memoria y reutiliza el destino después de una pasada de calentamiento. Se mide la llamada al filtro, incluida la creación de hilos cuando corresponde. Se excluyen generación, códecs, archivos y cálculo de la huella. El CSV informa mediana en milisegundos, megapíxeles por segundo y una huella de los bits RGB de la última salida antes de cuantizarla. La huella ayuda a detectar cambios. Los [tests de equivalencia](../../engine/tests/filters/point_transform_test.cpp) comparan directamente cada canal con la fórmula escalar en imágenes pequeñas.

El benchmark mide nueve filtros. Los cinco agregados en la segunda etapa son Gamma (1,4), White Balance (temperatura 0,25 y tinte −0,1), Sepia y Duotone (intensidad 0,7), y Threshold (umbral 0,45 sin tramado). En Threshold se incluye la preparación de los parámetros en cada llamada. El pipeline puede reutilizar esa preparación.

## Diagnóstico

`make vector-report` recompila los ocho archivos de implementación usando los comandos de CMake y los diagnósticos de GCC. Guarda los detalles en `build/vector-report/*.txt` y muestra las decisiones del bucle de píxeles. Una línea `basic block part vectorized` puede corresponder a canales de un solo píxel. Buscá `loop vectorized` para confirmar la vectorización del bucle. Un mismo archivo puede contener varios filtros y rutas de ejecución.

En la revisión `283c02c`, GCC informó que el bucle de coordenadas con `std::function` tenía múltiples salidas y no pudo vectorizarlo. La plantilla mantiene visible la función en el sitio de llamada. Para los cuatro filtros medidos, `applyPixelTransform` recorre los píxeles contiguos de cada bloque de filas. El ajuste lineal usa `std::clamp` para que GCC pueda vectorizar también el recorte. GCC generó bucles con vectores de 16 bytes en las tres unidades.

## Prueba aislada de WebAssembly

Con el entorno de Emscripten activo, este ejemplo genera un objeto de diagnóstico en la carpeta de compilación. Repetí con `grayscale` o `saturation` para los otros filtros.

```sh
em++ -c engine/src/filters/color/basic_adjustments.cpp -std=c++17 -O3 \
  -Iengine/include -Iengine/third_party -pthread -DBATCHPIX_WASM_POOL_SIZE=7 \
  -fwasm-exceptions -msimd128 -Rpass=loop-vectorize -Rpass-missed=loop-vectorize \
  -Rpass-analysis=loop-vectorize -o build/basic_adjustments.o
```

LLVM eligió vectorizar ajuste lineal y saturación con ancho 4, y escala de grises con ancho 2. Para inversión estimó que la vectorización no compensaba su costo. La compilación web habitual sigue sin `-msimd128`. Falta medir el efecto en navegador.

## Primera medición nativa (cuatro filtros)

Intel Core i7-4790K, GCC 15.2, C++17, `-O3 -ffp-contract=off`, 1920 × 1080, un hilo. La tabla muestra la mediana de tres rondas de nueve repeticiones, rotando el orden de los binarios. Los [datos por ronda](results.csv) incluyen las huellas RGB. Coincidieron para las tres variantes, también en una comprobación adicional de 1919 × 1079 con cuatro hilos.

| Filtro | Original (ms) | Refactor sin autovectorización (ms) | Refactor normal (ms) | Mejora total |
|---|---:|---:|---:|---:|
| Inversión | 11,01 | 3,84 | 3,57 | 3,08× |
| Ajuste lineal | 22,62 | 6,66 | 4,06 | 5,57× |
| Escala de grises | 13,28 | 3,73 | 6,47 | 2,05× |
| Saturación | 16,21 | 6,81 | 6,75 | 2,40× |

- `bench-before` usa el motor de `283c02c` con el mismo programa de medición.
- `bench-novec` recompila solo `basic_adjustments.cpp`, `grayscale.cpp` y `saturation.cpp` con `-fno-tree-vectorize` y enlaza sus objetos antes de la biblioteca estática del motor.
- `imgengine_benchmark` usa la configuración normal del motor refactorizado.

El mayor beneficio provino de simplificar el recorrido. En este equipo la autovectorización aportó una mejora adicional clara al ajuste lineal, pero ralentizó la escala de grises. La diferencia en saturación es demasiado pequeña para sacar conclusiones. Conviene repetir en otras CPU antes de fijar opciones por filtro. Estas mediciones excluyen el resto del pipeline.

## Segunda medición nativa (cinco filtros adicionales)

Comparamos el motor de `6c89596` con el recorrido contiguo de `applyPixelTransform` usando el mismo programa de nueve filtros. Se mantuvieron el equipo, compilador, resolución y configuración de un hilo de la primera medición. Alternamos el orden de los binarios en cuatro rondas de nueve repeticiones y calculamos la mediana de las cuatro medianas. Las [mediciones por ronda](migration.csv) muestran los cinco filtros evaluados. Las huellas coincidieron en los nueve filtros.

| Filtro | Anterior (ms) | Recorrido RGB (ms) | Decisión |
|---|---:|---:|---|
| Gamma | 59,43 | 50,33 | Migrado, 1,18× |
| White Balance | 6,34 | 4,11 | Migrado, 1,54× |
| Sepia | 24,06 | 17,17 | Migrado, 1,40× |
| Duotone | 19,74 | 13,61 | Migrado, 1,45× |
| Threshold sin tramado | 7,28 | 14,40 | Se conserva el recorrido anterior |

GCC 15.2 vectorizó el bucle RGB de White Balance. En Gamma el informe señala la llamada a `powf`, y en Sepia y Duotone indica que el flujo de control impide vectorizar el bucle. Los tiempos incluyen todas las mejoras del recorrido, con o sin vectorización.

La variante experimental de Threshold, identificada como `discarded`, aplicaba `q.quantize(q.encode(p), 0.f).color` píxel a píxel con `applyPixelTransform` cuando el tramado estaba desactivado. Separar los modos absoluto y magnitud antes del bucle tampoco recuperó el rendimiento. El benchmark actual sigue midiendo Threshold con `dithering::compose`. Los modos de tramado conservaron su implementación durante todo el experimento.

## Comparar SIMD ON y OFF

Desde la raíz del proyecto, corré los siguientes comandos con GCC o Clang, CMake y Python 3 disponibles.

```sh
make benchmark-compare
make benchmark-compare BENCH_ARGS="1919 1079 3 5"
make benchmark SIMD=OFF
make benchmark SIMD=ON
python3 -B engine/benchmarks/test_compare.py
```

La comparación nativa compila dos veces el mismo motor. GCC recibe `-ftree-vectorize` o `-fno-tree-vectorize`. Clang recibe `-fvectorize -fslp-vectorize` o sus formas negativas. Las dos variantes conservan `-O3 -ffp-contract=off` y la arquitectura objetivo. El nombre `scalar` identifica la variante sin autovectorización del motor. El compilador puede usar instrucciones vectoriales para otros fines y las bibliotecas externas conservan sus opciones.

La herramienta ejecuta los nueve filtros en orden OFF, ON, ON, OFF. Cada pasada calienta cada filtro una vez y toma la mediana de las repeticiones pedidas. El informe muestra la mediana de las dos mediciones de cada modo. Un `speedup` mayor que 1 significa que ON tardó menos. Repetí la comparación con el equipo en reposo antes de interpretar diferencias pequeñas.

Después de medir, el [comparador](../../engine/benchmarks/compare.py) solicita a cada binario una ejecución adicional con `--rgb`. Compara los bytes de cada canal Float32 en bloques de hasta 1 MiB. También verifica las huellas de las cuatro pasadas cronometradas. Una diferencia produce un código de salida distinto de cero. El reporte indica la primera coordenada y el canal cuando los flujos difieren. Los archivos `build/benchmarks/comparison.csv` y `comparison.json` se reemplazan en cada comparación completada. Usá `SIMD_ROOT=build/experimento` para separar tanto las compilaciones como los resultados.

Para inspeccionar las decisiones de GCC, ejecutá `make vector-report SIMD=OFF` y `make vector-report SIMD=ON`. Con la vectorización desactivada pueden quedar informes vacíos. Las pruebas [Golden](../../engine/tests/golden/README.md#testing-both-vectorization-modes) verifican también el resultado final del módulo web con y sin SIMD128.
