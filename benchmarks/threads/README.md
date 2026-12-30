# ¿Cuánto acelera el procesamiento por filas?

Con desenfoque gaussiano de 7 × 7 y una imagen de 960 × 1280, pasar de 1 a 8 hilos redujo la mediana del filtro de **93,06 a 40,61 ms (2,29×)**. El proceso completo pasó de **181,95 a 130,58 ms (28,2 % menos)**. Los 8 hilos ganaron en las 11 rondas de ese caso. La mitad central de los tiempos totales con 8 hilos quedó entre 128,90 y 135,20 ms.

| Imagen y filtro | Filtro 1 hilo (ms) | 2 | 4 | 8 | Total 1 → 8 (ms) | Reducción total | Rondas con menor tiempo total en 8 |
|---|---:|---:|---:|---:|---:|---:|---:|
| miles · invertir | 3,56 | 3,91 | 3,32 | 3,43 | 25,81 → 25,73 | 0,3 % | 4/11 |
| miles · gaussiano | 20,88 | 13,71 | 11,86 | 10,75 | 41,71 → 32,09 | 23,1 % | 11/11 |
| gato · invertir | 16,34 | 14,17 | 13,68 | 12,99 | 106,40 → 101,62 | 4,5 % | 10/11 |
| gato · gaussiano | 93,06 | 54,83 | 47,58 | 40,61 | 181,95 → 130,58 | 28,2 % | 11/11 |

En la inversión de color de miles, el filtro ocupaba apenas el 14 % del tiempo inicial. La diferencia total es pequeña e inconsistente. En el gaussiano de gato, el filtro ocupaba el 51 %. Dos hilos ya ahorraron un 20,4 % del tiempo total. Pasar de cuatro a ocho aportó otros 8,63 ms de ahorro frente a cuatro.

## Reproducción

Desde la raíz del repositorio con los submódulos instalados y Python 3.8 o posterior, ejecutar

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target imgengine -j 4
python3 benchmarks/threads/run.py --rounds 11 --out threads-results.json
```

El script usa directorios temporales y deja intactos los archivos de trabajo. Compara 1, 2, 4 y automático hasta el límite del equipo, sin duplicar configuraciones. Cada caso tiene un calentamiento por configuración y 11 rondas en orden aleatorio con semilla fija. Cada ejecución abre un proceso con una sola imagen PPM, miles (640 × 421) o gato (960 × 1280). El gaussiano usa sigma 1. Se verifica el SHA-256 de cada salida contra el calentamiento secuencial. Las 176 mediciones coincidieron con sus referencias.

El tiempo del filtro incluye las copias y asignaciones de Pipeline::apply y la creación y espera de hilos. El total se mide desde Python e incluye arranque, lectura, conversión, escritura y cierre. Se informa el cociente de medianas T₁/Tₙ y el ahorro 100 × (1 − Tₙ/T₁). Los cuartiles usan interpolación inclusiva.

[Datos originales](results.json) obtenidos en WSL2, Intel Core i7-4790K, 8 procesadores lógicos, GCC 13.3 y Release (-O3). Son mediciones locales con cachés calientes. No estiman el rendimiento de WebAssembly, del navegador ni de un lote con otros formatos. El control afecta a los filtros que dividen filas y mantiene el procesamiento secuencial entre imágenes.

## Pruebas ampliadas y el 50 % histórico

El [README de enero de 2026](https://github.com/SNManja/Batchpix/blob/d2fa632/README.md) mencionaba hasta un 50 % más de velocidad en pipelines con mucha convolución. A igual trabajo, 1,5× equivale a reducir el tiempo un 33,3 %. Reducir el tiempo un 50 % requiere 2×. No encontramos mediciones originales que permitan reconstruir ese cálculo.

Se añadieron un gaussiano de 31 × 31 con sigma 5, el gaussiano de 7 × 7 seguido de Sobel con escala 0,25 y un filtro de mediana de 3 × 3. Se usaron el mismo binario y protocolo. Las [264 muestras adicionales](extended.json) pasaron la comparación de salida. Las columnas de hilos muestran la mediana del tiempo completo en ms.

| Imagen y operación | 1 hilo | 2 hilos | 4 hilos | 8 hilos | Ahorro 1 → 8 | Rondas con ahorro superior al 50 % |
|---|---:|---:|---:|---:|---:|---:|
| miles · gaussiano 31 | 105,67 | 73,06 | 59,02 | 56,00 | 47,0 % | 4/11 |
| miles · gaussiano + Sobel | 66,32 | 52,87 | 45,99 | 46,73 | 29,5 % | 0/11 |
| miles · mediana | 73,47 | 55,89 | 42,63 | 42,92 | 41,6 % | 2/11 |
| gato · gaussiano 31 | 484,67 | 326,70 | 250,88 | 247,11 | 49,0 % | 6/11 |
| gato · gaussiano + Sobel | 278,35 | 202,50 | 187,47 | 180,24 | 35,2 % | 0/11 |
| gato · mediana | 388,73 | 263,64 | 196,35 | 170,97 | 56,0 % | 11/11 |

En gato, el gaussiano grande tuvo bastante dispersión con 8 hilos (P25–P75 de 207,30 a 287,78 ms). La diferencia entre 4 y 8 hilos fue de solo 3,77 ms entre medianas. El resultado más consistente por encima del 50 % fue la mediana 3 × 3, que pasó de 299,86 a 82,68 ms en la etapa de filtrado y aceleró el proceso completo 2,27×. Es el mejor de los diez casos, no un promedio general.

Para repetir la ampliación desde la raíz, ejecutar

```sh
python3 benchmarks/threads/run.py --extended --rounds 11 --out extended.json
```
