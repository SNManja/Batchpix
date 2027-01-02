# Linealización de entrada con una tabla de 256 valores

La [prueba](compare.cjs) compara dos motores con la misma configuración de compilación y profiling. La referencia llama a `stbi_loadf` en el recorrido normal y a `stbi__ldr_to_hdr` al medir la conversión. La variante nueva sustituye la potencia por la consulta de una tabla de 1 KiB después de la decodificación de STB. Conserva la división por 255 para alpha. La ruta de WebP ya tenía otra tabla y sirve como control.

## Medianas en milisegundos

Intel Core i7-4790K, GCC 15.2, Emscripten 4.0.23 y Chromium 158 headless. Se usaron seis hilos de filas y los valores predeterminados de SIMD (activo en nativo, inactivo en WASM).

| Motor | Entrada y salida | Linealización anterior | Linealización LUT | Total anterior | Total LUT | Reducción total |
|---|---|---:|---:|---:|---:|---:|
| CLI | PPM | 79,15 | 10,88 | 206,63 | 140,29 | 32,1 % |
| CLI | PNG | 75,31 | 10,69 | 461,90 | 383,24 | 17,0 % |
| CLI | JPEG | 72,11 | 10,53 | 264,38 | 204,56 | 22,6 % |
| CLI | WebP | integrada | integrada | 365,83 | 364,12 | 0,5 % |
| Chromium | PPM | 91,12 | 5,19 | 240,67 | 152,87 | 36,5 % |
| Chromium | PNG | 85,90 | 4,61 | 510,76 | 451,67 | 11,6 % |
| Chromium | JPEG | 93,04 | 4,99 | 423,56 | 341,74 | 19,3 % |
| Chromium | WebP | integrada | integrada | 815,72 | 789,16 | 3,3 % |

[Datos por ronda y huellas](results.json). Para cada formato y motor, la nueva versión ganó los seis pares en PPM, PNG y JPEG. WebP quedó tres a tres en cada motor. Su variación no se atribuye a la LUT. El ensayo usa una sola foto y resolución, por lo que no estima el beneficio en imágenes pequeñas ni en otros equipos.

## Método y reproducción

1. Antes del cambio, compilá el motor con profiling (`make build` y `make wasm`). Guardá `build/imgengine` y los tres archivos `build/web/engine.{js,wasm,data}` en `build/lut/before/`.
2. Recompilá ambos motores después del cambio. Usá el mismo compilador y las mismas opciones.
3. Configurá Chromium y Playwright Core como en el [estudio de SIMD](../simd/README.md). Ejecutá `node benchmarks/input-lut/compare.cjs > build/lut/results.json` desde la raíz.

El binario anterior genera los cuatro archivos a partir de la misma foto a 1920 × 1080. Los dos motores reciben los mismos bytes. La cadena incluye balance de blancos, ajuste lineal, saturación y sepia. Se alterna el orden anterior/nuevo con un par de calentamiento descartado y seis pares medidos. La CLI inicia un proceso por archivo, así que incluye la inicialización de la tabla. Chromium mantiene un módulo por variante y mide desde la llamada a processImage hasta el callback. Los totales corresponden al modo normal. Las etapas se miden en ejecuciones aparte con profiling. La prueba comprueba la huella de la salida en cada ejecución contra la primera del mismo formato y motor. El [test de equivalencia](../../engine/tests/io/linearization_test.cpp) comprueba además los Float32 de los 256 niveles en gris, gris con alpha, RGB y RGBA contra STB.
