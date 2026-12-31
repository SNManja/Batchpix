# Pendientes del motor

## [PRIORIDAD MÁXIMA] Decidir el futuro de Alpha Blending

- [ ] Comparar la mezcla RGB actual con una interpolación premultiplicada y con la composición de la procesada sobre la original. Probar Flip y Bloom sobre recortes con siluetas distintas, en particular los extremos de opacidad 0 y 1.
- [ ] Decidir si conservar los pesos RGB independientes, separarlos en otro filtro o reemplazar el filtro antes de v1. Hoy se conserva el alpha procesado y el RGB invisible de la original puede reaparecer.
- [ ] Si se agrega composición, guardar también la opacidad original solo en las pipelines que la usen.

## Transparencia por filtro

Ver [implementación y controles](../docs/filters/README.md#transparency), [pruebas de filtros](tests/filters/alpha_test.cpp) y [lectura y escritura](tests/io/alpha_test.cpp).

- [x] Flip en ambos ejes y doble Flip con las entradas originales transparentes.
- [x] Stride 2 y 3, bordes y equivalencia de desenfoques separables y completos.
- [x] Ponderación por opacidad en desenfoques, Median y Pixelate. Los nueve controles del registro se desactivan por defecto.
- [x] Compensación de vecinos invisibles en kernels con signo, difusión de error y Halftone. Sobel, Scharr y LoG admiten bordes de transparencia.
- [x] Extensión opcional de la silueta en Bloom y Chromatic Aberration.
- [x] Analysis incluye cuatro modos de color y un canal Alpha independiente con métricas de cobertura. El modo predeterminado es `weighted`, incluso si el JSON omite `alpha_mode`.
- [x] La pipeline solo copia el RGB original cuando lo necesita un descriptor que requiere las dimensiones originales.

### Revisiones recomendadas

- [ ] Evaluar Bloom y Chromatic Aberration sobre fondos blanco, negro y de color. Revisar la cobertura del resplandor y las franjas en bordes semitransparentes.
- [ ] Comparar el borde constante negro opaco con una posible opción de exterior transparente, especialmente al activar blurAlpha.
- [ ] Revisar en recortes finos la mediana ponderada, los puntos de Halftone y la atenuación de error entre píxeles de baja opacidad.
- [ ] Medir memoria y tiempo con RGBA de 24 MP en WASM, especialmente Sobel con alpha, Median y Halftone. Verificar lotes mixtos en ZIP y carpeta.
- [ ] Considerar Threshold y dithering sobre la opacidad como filtros independientes si se necesita transparencia binaria.

## [PRIORIDAD ALTA] Medir y facilitar la autovectorización SIMD en WASM

Objetivo: mantener una sola implementación C++ legible por filtro. Medir cuánto puede vectorizar LLVM automáticamente y qué cambios de código se justifican por su impacto en Batchpix.

- [ ] **Separar los tiempos.** Instrumentar [processSingleImage](src/pipeline/process_single_image.cpp) y sus llamadas para distinguir lectura, decodificación, filtros individuales, estadísticas, codificación y escritura. Medir también el tiempo total desde el navegador. El [estudio de Live Preview](../benchmarks/live-preview/README.md) agrupa los códecs y los filtros en la misma medición WASM.
- [ ] **Comparar cuatro variantes** con los mismos datos y `-O3` del [build de Emscripten](wasm/build.mk).
  - A. Motor actual sin SIMD.
  - B. Mismo código con `-msimd128`.
  - C. SIMD automático con bucles que faciliten el inlining y el acceso contiguo. Probar en [applyPointTransform](src/filters/operations/point_transform.cpp) una plantilla frente al `std::function` por píxel. Medir también el refactor sin SIMD para aislar su efecto.
  - D. Intrinsics manuales solo como referencia experimental en filtros representativos.
- [ ] **Verificar el código generado.** Revisar los informes de LLVM (`-Rpass=loop-vectorize`, `-Rpass-missed=loop-vectorize`, `-Rpass-analysis=loop-vectorize`) y las instrucciones del WASM. En una prueba aislada con SIMD, Invert conservó tres restas escalares y un bucle contiguo de floats generó `f32x4.sub`. Falta identificar la causa y medir el impacto.
- [ ] **Medir y decidir.** Probar con un hilo y con el paralelismo actual, imágenes de 720p a 4K y anchos impares. Incluir Invert, ajuste lineal, una convolución y una cadena de filtros. Registrar versión, equipo, navegador, calentamiento, medianas, dispersión, memoria máxima y diferencias de píxeles antes de codificar. Documentar los resultados en `benchmarks/` y priorizar la variante automática más simple que dé mejoras reproducibles.

## [HECHO] Orientación de fotos JPEG y PNG

- [x] Normalizar la orientación EXIF en la lectura, antes de aplicar filtros o calcular estadísticas.
  - Verificado sobre la revisión local de `main` basada en `f86feaa`. La [prueba nativa](tests/io/orientation_test.cpp) cubre un giro de 90°, la relectura del PNG y tres casos de metadatos inválidos. Pasaron las 42 pruebas nativas. La [prueba en Chromium](../frontend/tests/browser/orientation.cjs) cubre las ocho orientaciones de ambos formatos.

## [HECHO] Procesar el lote con una sola imagen en MEMFS

El objetivo es que la memoria de trabajo del motor dependa de la imagen activa y sus buffers. El [frontend, punto 40](../toFix.md) conserva los originales y decide dónde guardar cada resultado.

- [x] Construir una [Pipeline](src/pipeline/pipeline.cpp) con el documento completo. Validar los filtros al construirla y comprobar colisiones de imágenes y estadísticas antes de modificar salidas.
- [x] Exponer `createPipeline` y `processImage` en [wasm_bridge.cpp](wasm/wasm_bridge.cpp). Reutilizar `processSingleImage` en CLI y WASM, incluida la conversión sin filtros.
- [x] Recorrer la selección en [BatchScheduler](../frontend/src/engine/BatchScheduler.ts). Esperar cada escritura en OPFS y liberar los archivos temporales antes de cargar la siguiente imagen. Liberar la pipeline al terminar, cancelar o fallar.
- [x] [Medir memoria durante procesamiento, vistas y exportación con JSZip](../benchmarks/memory-management-improvements/README.md). La medición del nuevo exportador pertenece al [frontend](../toFix.md).

**Verificación.** Las pruebas de [procesamiento individual](tests/batch/validation_test.cpp) comparan imágenes y estadísticas con la CLI. La [prueba de Chromium](../frontend/tests/browser/scheduler.cjs) comprueba la cancelación, las colisiones y una sola entrada activa en cada llamada a WASM. El lote de diez archivos terminó con los directorios de trabajo vacíos.

## [HECHO] Antes urgente - Unificar los valores predeterminados del registro y los filtros

Cada parámetro debe tener una sola definición de su valor predeterminado. Omitirlo en el JSON debe producir el mismo resultado que pasar explícitamente el valor publicado por el registro.

Las definiciones tipadas de [parameters/](src/registry/parameters/) y la estructura convolutionConfig son las fuentes de los defaults. Ver la [guía del registro](src/registry/REGISTRY.md).

- [x] Comparar [initFilterRegistry() y makeConvolutionalParams()](src/registry/init_filter_registry.cpp) con las lecturas de parámetros en [los filtros](src/filters/), mediante `ctx.read()` y el constructor de `convolutionConfig`.
- [x] Reemplazar los valores duplicados por definiciones tipadas compartidas. Conservar el comportamiento de las pipelines guardadas que omiten parámetros y respetar los valores explícitos.
- [x] Ampliar [las pruebas de regresión](tests/registry/registry_validation_test.cpp) para comparar los resultados con parámetros omitidos y explícitos. Usar imágenes y modos que permitan detectar diferencias.

## [HECHO] Soportar arrays de tamaño fijo en el registro

- [x] Incorporar `std::array<T, N>` a `RestrictionTraits` y `FilterParameter`. Validar la longitud y reutilizar la validación escalar de cada elemento. Informar el índice que falla.
- [x] Migrar `alphaBlending.alpha` de texto a un array RGB de tres números entre 0 y 1. Compartir el valor predeterminado `[1, 1, 1]` con `alphaBlending()`.
- [x] Exportar el array nativo, su longitud y las restricciones por elemento para que Friendly genere los controles sin depender del nombre `alpha`.
- [x] Verificar que `PipelineValidator::validatePipeline()` acepte los ocho presets incluidos y rechace cadenas, longitudes incorrectas y componentes fuera de rango.

## Integración del validador

- [x] Validar una vez por lote en CLI y Process antes de limpiar resultados. Los tamaños pares de blur se rechazan según la restricción del registro.
- [x] Usar las reglas del registro en Pipeline para validar filtros una vez por lote. Las llamadas directas a filtros usan las mismas reglas al leer parámetros. Los controles de dimensiones siguen en ejecución.
- [x] Conectar Publish al [validador WASM de Node](wasm/validator_bridge.cpp) desde Fastify. Rechazar parámetros desconocidos antes de guardar. Comprobar que un error no inserta filas en PostgreSQL.
- [ ] Evaluar la validación anticipada de Publish en el cliente. La validación del servidor sigue siendo obligatoria.

## Limitaciones detectadas y próximos pasos del validador

Hoy `PipelineValidator` recibe el array de pasos. Un resultado válido significa que los filtros y parámetros declarados cumplen el registro. La validación del documento completo y la compatibilidad con las imágenes tienen alcances distintos.

### [HECHO] Tamaño de los kernels y límite de blur

- [x] [Kernel::size()](include/filters/operations/kernel.hpp) devuelve la dimensión real de la matriz. El [constructor](src/filters/operations/kernel.cpp) exige una matriz cuadrada, no vacía y de lado impar. Se eliminó el tamaño duplicado en Kernel y SplitKernel.
- [x] [blurSize](src/registry/parameters/) limita el lado a impares de 1 a 255 antes de reservar memoria. El límite controla el coste del filtro y es independiente de la representación interna. [Pruebas](tests/convolution/kernel_test.cpp) cubren el caso de 257, matrices inválidas y bordes reflejados en imágenes de un píxel.

### Tres responsabilidades para evaluar

1. **PipelineValidator (pasos, actual).** Reutilizar las reglas del registro para CLI, Process y Publish. Falta comprobar claves del paso fuera de `params`. Por ejemplo, `{"filter":"blur","param":{"size":4}}` pasa incluso en modo estricto y usa el default de 3. Considerar advertencia en Process y error en Publish, preservando metadatos admitidos. Dentro de `params`, una clave desconocida ya es aviso en Process y error en Publish.
2. **DocumentValidator (documento completo, pendiente).** Incorporar las comprobaciones de estructura y opciones de salida en una API compartida que delegue los pasos al validador actual. Reutilizar `outputFormats` y el [esquema de estadísticas](schemas/analysis.schema.json). Casos comprobados:
   - Un array vacío pasa la validación de pasos. El motor rechaza el documento sin conversión explícita y acepta `output_extension: "png"`. Publish recibe solo pasos y necesita al menos uno.
   - Con filtros, `output_extension: "webp"` conserva la extensión original silenciosamente. Definir el diagnóstico para extensiones desconocidas y validar tipo y contenido de `output_suffix`.
   - La construcción de Pipeline ya valida la estructura, los nombres y los booleanos de estadísticas antes de procesar. Ver las [pruebas de análisis](tests/analysis/analysis_test.cpp).
3. **Compatibilidad de dimensiones entre pasos (implementada).** El validador rechaza Alpha Blending después de un stride mayor que 1 antes de conocer las imágenes. Las llamadas directas siguen verificando las dimensiones reales. Al incorporar transformaciones que restauren el tamaño original, revisar el seguimiento de dimensiones.

### Editor (pendiente)

- [ ] Evaluar validación local en tiempo real en Friendly y Advanced mediante un bridge del WASM del navegador. Esperar una pausa al editar, distinguir avisos y errores y mostrar la ubicación sin enviar solicitudes al servidor.
