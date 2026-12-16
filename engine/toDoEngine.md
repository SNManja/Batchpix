# Pendientes del motor

## [HECHO] Antes urgente - Unificar los valores predeterminados del registro y los filtros

Cada parámetro debe tener una sola definición de su valor predeterminado. Omitirlo en el JSON debe producir el mismo resultado que pasar explícitamente el valor publicado por el registro.

Las definiciones tipadas de [parameters.cpp](src/registry/parameters.cpp) y la estructura convolutionConfig son las fuentes de los defaults. Ver la [guía del registro](src/registry/REGISTRY.md).

- [x] Comparar [initFilterRegistry() y makeConvolutionalParams()](src/registry/init_filter_registry.cpp) con las lecturas de parámetros en [los filtros](src/filters/), mediante `ctx.read()` y el constructor de `convolutionConfig`.
- [x] Reemplazar los valores duplicados por definiciones tipadas compartidas. Conservar el comportamiento de las pipelines guardadas que omiten parámetros y respetar los valores explícitos.
- [x] Ampliar [las pruebas de regresión](tests/registry_validation_test.cpp) para comparar los resultados con parámetros omitidos y explícitos. Usar imágenes y modos que permitan detectar diferencias.

## [HECHO] Soportar arrays de tamaño fijo en el registro

- [x] Incorporar `std::array<T, N>` a `RestrictionTraits` y `FilterParameter`. Validar la longitud y reutilizar la validación escalar de cada elemento. Informar el índice que falla.
- [x] Migrar `alphaBlending.alpha` de texto a un array RGB de tres números entre 0 y 1. Compartir el valor predeterminado `[1, 1, 1]` con `alphaBlending()`.
- [x] Exportar el array nativo, su longitud y las restricciones por elemento para que Friendly genere los controles sin depender del nombre `alpha`.
- [x] Verificar que `PipelineValidator::validatePipeline()` acepte los ocho presets incluidos y rechace cadenas, longitudes incorrectas y componentes fuera de rango.

## Integración del validador

- [x] Validar una vez por lote en CLI y Process antes de limpiar resultados. Los tamaños pares de blur se rechazan según la restricción del registro.
- [x] Usar las reglas del registro en ValidatedPipeline para validar filtros una vez por lote. Las llamadas directas a filtros usan las mismas reglas al leer parámetros. Los controles de dimensiones siguen en ejecución.
- [x] Conectar Publish al [validador WASM de Node](wasm/validator_bridge.cpp) desde Fastify. Rechazar parámetros desconocidos antes de guardar. Comprobar que un error no inserta filas en PostgreSQL.
- [ ] Evaluar la validación anticipada de Publish en el cliente. La validación del servidor sigue siendo obligatoria.

## Limitaciones detectadas y próximos pasos del validador

Hoy `PipelineValidator` recibe el array de pasos. Un resultado válido significa que los filtros y parámetros declarados cumplen el registro. La validación del documento completo y la compatibilidad con las imágenes tienen alcances distintos.

### [ALTA] Corregir la representación de blur.size

- [ ] El registro acepta 257 porque es impar y positivo. [Kernel::size](include/filter.h) es `unsigned char` y [kernel()](src/filters/convolutional_filters.cpp) almacena ese valor como 1 en las plataformas actuales. El filtro reserva la matriz con el tamaño solicitado antes de esa conversión. Se comprobó la aceptación de 257 y se revisó el código sin ejecutar ese kernel.
- [ ] Si se conserva el tipo actual, fijar en [parameters.cpp](src/registry/parameters.cpp) un máximo estricto derivado de `std::numeric_limits<unsigned char>::max()` (255). Comprobar 1, 3, 255, 256, 257 y un entero muy grande sin reservar matrices inválidas. Si se necesitan tamaños mayores, revisar representación, productos y coste de memoria antes de ampliar la cota.

### Tres responsabilidades para evaluar

1. **PipelineValidator (pasos, actual).** Reutilizar las reglas del registro para CLI, Process y Publish. Falta comprobar claves del paso fuera de `params`. Por ejemplo, `{"filter":"blur","param":{"size":4}}` pasa incluso en modo estricto y usa el default de 3. Considerar advertencia en Process y error en Publish, preservando metadatos admitidos. Dentro de `params`, una clave desconocida ya es aviso en Process y error en Publish.
2. **DocumentValidator (documento completo, pendiente).** Incorporar las comprobaciones de estructura y opciones de salida en una API compartida que delegue los pasos al validador actual. Reutilizar `outputFormats` y `getHistogramRegistry()`. Casos comprobados:
   - Un array vacío pasa la validación de pasos. El motor rechaza el documento sin conversión explícita y acepta `output_extension: "png"`. Publish recibe solo pasos y necesita al menos uno.
   - Con filtros, `output_extension: "webp"` conserva la extensión original silenciosamente. Definir el diagnóstico para extensiones desconocidas y validar tipo y contenido de `output_suffix`.
   - `statistics.histograms.greyscale: "true"` pasa la validación de pasos y falla en `calcStatistics()` después de procesar. Comprobar estructura, nombres y booleanos antes de ejecutar.
3. **Validación dependiente del lote (opcional, fuera de alcance).** Dejar al usuario la elección de imágenes. El mismo blur con stride 2 seguido de alphaBlending falla con 8 × 8 y funciona con 1 × 1. Mantener las comprobaciones de ejecución y las de colisiones de salida existentes. Solo si se retoma, evaluar simular dimensiones con metadatos de cada filtro. No condicionar Publish a imágenes concretas.

### Editor (pendiente)

- [ ] Evaluar validación local en tiempo real en Friendly y Advanced mediante un bridge del WASM del navegador. Esperar una pausa al editar, distinguir avisos y errores y mostrar la ubicación sin enviar solicitudes al servidor.
