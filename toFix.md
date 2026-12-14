# Batchpix · Pendientes del frontend React

Revisión de código de `new-frontend` en `484eb76`. Las rutas de React parten de `frontend-new/image-processing-engine/src/`. Las referencias al frontend clásico parten de `frontend/`.

Marcar cada casilla solo después de implementar el cambio y pasar la prueba indicada. Al cerrarla, anotar debajo qué se probó, el resultado y la revisión o commit si existe. Revisar el código o compilar sin probar el comportamiento no alcanza. Los casos pendientes se basan en la lectura del código.

## Cambios chicos verificados

Pruebas locales en Chromium con Playwright sobre `new-frontend`, base `484eb76`, antes del commit. Se usó el WASM del proyecto y se simularon las respuestas HTTP de presets y sesión. La compilación de producción y ESLint sobre los archivos TypeScript modificados pasaron.

- [x] **01 · Ordenar presets de A a Z.** `api/presets.ts` y `PresetModal.tsx` comparten `PresetSort`. A–Z pide `sort=name&order=ASC`.
  - **Verificado.** En My presets y Community, desde la segunda página, A–Z volvió a la primera. Se comprobó la consulta y el primer resultado de los tres órdenes, con y sin búsqueda.

- [x] **02 · Validar la estructura antes de procesar.** `pipelineValidation.ts` centraliza los errores que muestra el editor y usa el botón Process para bloquear entradas inválidas.
  - **Verificado.** Texto vacío, JSON roto, `null`, `[]`, `{}`, `{"pipeline":{}}` y `{"pipeline":[]}` mostraron un error y mantuvieron el motor en reposo. Al corregir a `{"pipeline":[{"filter":"invert"}]}`, desapareció el aviso y el WASM completó el lote de ejemplo. Emscripten avisó que se agotaron los hilos disponibles en el pool durante la prueba.

- [x] **03 · Conservar el JSON al cambiar de modo.** El editor sigue montado mientras está oculto en el modo visual.
  - **Verificado.** Se conservó el texto al volver a Advanced. El editor aceptó foco y deshacer. Un preset aplicado con el editor oculto apareció al volver a mostrarlo.

- [x] **04 · Corregir la paginación vacía.** `PresetModal.tsx` muestra el pie solo cuando el total es positivo.
  - **Verificado.** En ambas pestañas, una búsqueda sin coincidencias mostró el mensaje de lista vacía sin paginación. Los controles volvieron al quitar la búsqueda.

## Integridad de los lotes y las vistas previas

- [ ] **05 · Vaciar los archivos de MEMFS con Clear.** En `memfs/MemfsAccessor.ts` y `hooks/useEngineController.ts`, eliminar archivos de `/pics`, `/output` y `/output/stats`. Conservar directorios y presets. Liberar las URL y reiniciar la selección de `App.tsx`. Hoy se vacía el estado de React y se revocan URL, pero quedan archivos.
  - **Prueba.** Procesar A, limpiar y comprobar MEMFS. Cargar B y verificar que solo B se procese y se descargue. Repetir Clear en vacío.

- [ ] **06 · Evitar resultados de ejecuciones anteriores.** Reutilizar la limpieza de 05 solo sobre las salidas, después de validar el pipeline y antes de iniciar un nuevo lote. Invalidar las vistas previas anteriores. Evitar cambios en los archivos y descargas mientras el motor escribe.
  - **Prueba.** Ejecutar dos pipelines con sufijos distintos y estadísticas solo en el primero. Comprobar que el ZIP final no mezcle archivos y que un JSON inválido no borre resultados válidos.

- [x] **07 · Respetar el nombre de salida.** `useEngineController.ts` conserva las opciones del JSON ejecutado. Al refrescar, `MemfsAccessor.ts` recalcula la ruta siguiendo las reglas de C++. Si el sufijo falta o está vacío, no agrega ninguno.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada, sobre `new-frontend` base `1c6c25b`. Se procesó `foto.v1.jpg` con `invert` en cuatro ejecuciones consecutivas. La vista previa se decodificó y coincidió byte por byte con su archivo del ZIP en cada caso. Se obtuvo `foto.v1_soft.png` al editar el JSON tras iniciar, `foto.v1_processed.jpg` con `auto`, `foto.v1.jpg` sin opciones y `foto.v1.png` con sufijo vacío. La limpieza de salidas anteriores sigue pendiente en 06.

- [ ] **08 · Evitar imágenes duplicadas por nombre.** En `uploadFiles` y `handleUploadFiles`, detectar colisiones antes de escribir en MEMFS. Propuesta pendiente de aprobación: omitir duplicados con aviso. La ruta es también el ID de React.
  - **Prueba.** Cargar dos archivos distintos llamados `foto.jpg` juntos y por separado. Comprobar que el resultado coincida con la imagen visible y que no se repitan claves.

- [ ] **09 · Eliminar una imagen individual.** Agregar una acción en `components/Images/ImagePanel.tsx` y eliminar la entrada, su salida y sus URL. Actualizar la selección si correspondía.
  - **Prueba.** Quitar la imagen seleccionada de un lote de tres. Verificar las otras dos en la interfaz, MEMFS y el ZIP.

## Funciones del frontend clásico pendientes de migración

- [ ] **10 · Ayuda de filtros.** Conectar el botón Help de `PipelinePanel.tsx` a un modal que consulte `get_filter_registry_json` y muestre categorías, descripciones, tipos, valores predeterminados y restricciones. Referencia en `ui/init/helpWindowSetup.js`.
  - **Prueba.** Contrastar los filtros con el registro WASM y verificar en `blur` el tamaño y los cuatro modos de borde. Cerrar con Escape sin perder el JSON.

- [ ] **11 · Referencia del esquema JSON.** Añadir una pestaña al modal de 10 con la estructura del pipeline, opciones de salida, estadísticas y un ejemplo válido. Ver `index.html` del frontend clásico.
  - **Prueba.** Alternar ambas pestañas y procesar el ejemplo en el editor.

- [ ] **12 · Presets incorporados.** Añadir Built-in a `PresetModal`, leer `/presets/*.json` desde MEMFS y permitir aplicar o copiar sin pedir un ID al backend. Ver `ui/init/presetsSetup.js`.
  - **Prueba.** Con la API desconectada, listar los archivos disponibles, aplicar uno y copiar su JSON. Verificar que Mine y Community sigan funcionando con la API.

- [ ] **13 · Vista ampliada.** Abrir el original o el resultado desde `components/Images/ImageSlot.tsx` en un modal accesible. Referencia en `ui/init/imageDisplaySetup.js`.
  - **Prueba.** Abrir ambas imágenes con clic y teclado, comprobar proporciones y cerrar con Escape conservando la selección.

- [ ] **14 · Soporte PPM P6.** Alinear el selector de archivos con `allowedExtensions()` y convertir P6 a una vista que el navegador pueda mostrar. Conservar los bytes originales para el motor y el ZIP. Referencia en `file-processing/image-classes/PPMImage.js`.
  - **Prueba.** Cargar y visualizar un P6, procesarlo, descargarlo y probar conversión PNG ↔ PPM. Rechazar un archivo inválido con un mensaje visible.
