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
- [ ] Integrar la validación de Publish en el cliente y el servidor. Rechazar parámetros desconocidos antes de guardar.
