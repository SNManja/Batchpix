# Benchmarks

Esta carpeta reúne benchmarks automatizados de Batchpix y los informes que se generan a partir de sus mediciones. Los resultados se recolectan con scripts y ejecuciones controladas del navegador; no son cifras cargadas a mano. Cada estudio documenta su método, entorno, límites y datos para que se pueda revisar o repetir.

- [Archivos abiertos y memoria antes y después de corregir la fuga de WASM](wasm-file-handles/README.md)
- [Manejo de memoria en el procesamiento por lotes](memory-management-improvements/README.md)
- [Live preview y latencia de edición](live-preview/README.md) · [Informe](live-preview/batchpix-live-preview.pdf)
- [Velocidad de exportación ZIP](streaming-zip-export/README.md)
- [Memoria de exportación con ZIP y carpeta](export-memory/README.md) · [Informe de cinco páginas](export-memory/batchpix-export-memory.pdf)
- [Thread scaling in Batchpix Web and native C++](threads/README.md) · [Paper in English](threads/batchpix-thread-scaling.pdf)
- [Transformaciones RGB y autovectorización del motor nativo](point-transforms/README.md)
- [SIMD128 en Chromium y escala de grises en GCC](simd/README.md)
- [Perfil por imagen, etapa y filtro en CLI y WebAssembly](profile/README.md)
- [Linealización de entrada con LUT en la CLI y Chromium](input-lut/README.md)
