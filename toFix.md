# Batchpix · Pendientes del frontend React

Revisión inicial de `new-frontend` en `484eb76`. Las rutas de React parten de `frontend-new/image-processing-engine/src/`. Las referencias al frontend clásico parten de `frontend/`.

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

- [x] **05 · Vaciar los archivos de MEMFS con Clear.** Se eliminan las entradas y salidas, se conservan los directorios y presets y se liberan las URL. La selección se reinicia cuando la limpieza termina correctamente.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada, sobre `new-frontend` base `0462886`. Se ejecutó Clear dos veces seguidas y se comprobó que no quedaran imágenes en MEMFS ni miniaturas en la interfaz. Los ocho presets se conservaron. Después de procesar A, limpiar y cargar B, solo B figuraba en `/pics` y en el ZIP.

- [x] **06 · Evitar resultados de ejecuciones anteriores.** El controlador limpia las salidas e invalida las vistas previas después de validar la estructura del pipeline y comprobar que el motor está disponible. Clear, Upload, Download y Process quedan bloqueados durante la carga de archivos, la generación del ZIP y el procesamiento hasta que se actualizan las vistas previas. Si el motor falla después de iniciar una ejecución válida, las salidas anteriores ya se eliminaron.
  - **Verificado.** En la misma prueba, la primera ejecución generó `a_one.jpg`, tres histogramas y un JSON de estadísticas. Un pipeline vacío conservó la salida. Tras la segunda ejecución, `/output/stats` estaba vacío y el ZIP solo contenía `a_two.png`. Se observó el bloqueo de los cuatro botones durante el procesamiento.

- [x] **07 · Respetar el nombre de salida.** `useEngineController.ts` conserva las opciones del JSON ejecutado. Al refrescar, `MemfsAccessor.ts` recalcula la ruta siguiendo las reglas de C++. Si el sufijo falta o está vacío, no agrega ninguno.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada, sobre `new-frontend` base `1c6c25b`. Se procesó `foto.v1.jpg` con `invert` en cuatro ejecuciones consecutivas. La vista previa se decodificó y coincidió byte por byte con su archivo del ZIP en cada caso. Se obtuvo `foto.v1_soft.png` al editar el JSON tras iniciar, `foto.v1_processed.jpg` con `auto`, `foto.v1.jpg` sin opciones y `foto.v1.png` con sufijo vacío. El cambio de nombres quedó en `0462886`. La limpieza entre ejecuciones se verificó en el punto 06.

- [x] **08 · Evitar imágenes duplicadas por nombre.** Se conserva la primera imagen con cada nombre y se omiten las siguientes antes de escribir en MEMFS. El aviso flotante de 18 identifica el archivo omitido o resume la cantidad de duplicados.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada sobre la base `1c4d5eb`. Se cargaron imágenes distintas con el mismo nombre juntas y en cargas sucesivas. Se comprobaron los bytes originales en MEMFS, una única miniatura por nombre, el aviso en singular y plural, su desaparición y la posibilidad de volver a usar el nombre después de Clear.

- [x] **09 · Eliminar una imagen individual.** La cruz quita la imagen del lote en memoria y libera sus URL y archivos exclusivos. Si estaba seleccionada, se muestra la siguiente o, si era la última, la anterior. Se bloquea durante carga, procesamiento y descarga.
  - **Verificado.** Chromium con Playwright y WASM real sobre la base `d544539`. Tras procesar tres imágenes con sufijo, conversión a PNG e histogramas RGB, se quitó la del medio. MEMFS y el ZIP conservaron las otras dos con sus estadísticas. Se comprobó la revocación de ambas URL, el bloqueo durante el procesamiento, la selección, el foco por teclado, el ancho móvil, el aviso ante un fallo simulado y el reintento. También se probaron salidas y estadísticas compartidas, una entrada nueva cuyo nombre coincidía con una salida previa y el lote vacío.

## Funciones del frontend clásico pendientes de migración

- [ ] **10 · Ayuda de filtros.** Conectar el botón Help de `PipelinePanel.tsx` a un modal que consulte `get_filter_registry_json` y muestre categorías, descripciones, tipos, valores predeterminados y restricciones. Referencia en `ui/init/helpWindowSetup.js`.
  - **Prueba.** Contrastar los filtros con el registro WASM y verificar en `blur` el tamaño y los cuatro modos de borde. Cerrar con Escape sin perder el JSON.

- [ ] **11 · Referencia del esquema JSON.** Añadir una pestaña al modal de 10 con la estructura del pipeline, opciones de salida, estadísticas y un ejemplo válido. Ver `index.html` del frontend clásico.
  - **Prueba.** Alternar ambas pestañas y procesar el ejemplo en el editor.

- [ ] **12 · Presets incorporados.** Añadir Built-in a `PresetModal`, leer `/presets/*.json` desde MEMFS y permitir aplicar o copiar sin pedir un ID al backend. Ver `ui/init/presetsSetup.js`.
  - **Prueba.** Con la API desconectada, listar los archivos disponibles, aplicar uno y copiar su JSON. Verificar que Mine y Community sigan funcionando con la API.

- [ ] **13 · Vista ampliada.** Abrir el original o el resultado desde `components/Images/ImageSlot.tsx` en un modal accesible. Referencia en `ui/init/imageDisplaySetup.js`.
  - **Prueba.** Abrir ambas imágenes con clic y teclado, comprobar proporciones y cerrar con Escape conservando la selección.

- [ ] **14 · Vista previa y validación de PPM P6.** La carga, el procesamiento y la descarga ya funcionan. Queda mostrar los píxeles P6 en el navegador y rechazar entradas inválidas con un mensaje visible. Conservar los bytes originales para el motor y el ZIP. Referencia en `file-processing/image-classes/PPMImage.js`.
  - **Avance verificado sobre `01199f1`.** El selector y MEMFS comparten la lista de formatos. En Chromium con WASM real se comprobaron los PPM de ejemplo, la carga de un archivo `.PPM`, los avisos de original y salida, el borrado individual y Clear. Se validaron los píxeles de un P6 invertido dentro del ZIP, la vista PNG al convertir desde PPM y el aviso al convertir de PNG a PPM.
  - **Prueba pendiente.** Cargar y visualizar un P6, procesarlo, descargarlo y probar conversión PNG ↔ PPM. Rechazar un archivo inválido con un mensaje visible.

## Problemas adicionales a revisar

- [x] **15 · Procesar extensiones en mayúsculas y mixtas.** Solo se normaliza la extensión antes de detectar duplicados y guardar en MEMFS.
  - **Verificado.** En la prueba de 08, `foto.v1.JPG`, `retrato.JpEg` y `mapa.PNG` se procesaron con `invert`. Chromium mostró las tres vistas previas y el ZIP contenía únicamente `foto.v1.jpg`, `retrato.jpeg` y `mapa.png`. La carga de otra `foto.v1.jpg` se omitió sin sobrescribir la original.

- [ ] **16 · Investigar el agotamiento del pool de hilos de WASM.** Emscripten emitió advertencias en Chromium aunque las ejecuciones terminaron. El Makefile configura `PTHREAD_POOL_SIZE=5`. Comparar esa configuración con la cantidad de hilos solicitados por el motor y confirmar qué configuración usa el binario distribuido.
  - **Prueba.** Repetir ejecuciones con una imagen y con lotes de distintos tamaños. Registrar advertencias, duración, finalización y cantidad de salidas antes y después de cualquier ajuste. Comprobar si se producen bloqueos.

- [ ] **17 · Corregir los 6 errores restantes de ESLint en `memfs/MemfsAccessor.ts`.** Tipar las operaciones de MEMFS que usan `any` y quitar las variables de captura sin uso manteniendo el manejo de errores.
  - **Prueba.** Desde `frontend-new/image-processing-engine`, ejecutar `npx eslint src/memfs/MemfsAccessor.ts` y `npm run build`. Verificar carga, procesamiento, descarga y Clear con WASM real.

- [ ] **18 · Hacer más visible el aviso de imágenes duplicadas.** Se implementó una pila de hasta tres avisos en la esquina inferior derecha. Cada carga indica el archivo omitido o el total de duplicados. Se conservan el contador y el estado del panel.
  - **Verificado.** En Chromium con Playwright sobre la base `26d175a`, se repitieron archivos en cargas sucesivas. Se comprobó el resumen de varios duplicados, la espera del cuarto aviso, el cierre individual, la pausa al pasar el mouse y el cierre automático. Se revisaron capturas a 1280 × 720 y 390 × 844.
  - **Pendiente.** Aprobación visual y comprobación del anuncio con lector de pantalla.

## Avisos temporales en acciones del usuario

- [x] **19 · Copiar y aplicar presets.** La tarjeta confirma el nombre del preset al copiar o aplicar el pipeline y distingue los fallos de carga, portapapeles y editor. Reutilizar este flujo en los presets incorporados de 12.
  - **Verificado.** Chromium con Playwright y API simulada sobre la base `a2e75e2`. Se comprobó el JSON del portapapeles, el filtro aplicado en CodeMirror y los avisos apilados sobre el modal. Un HTTP 500 y una escritura rechazada mostraron errores sin confirmar éxito. Se probó Apply en My presets a 390 × 844 sin desbordamiento horizontal.
- [ ] **20 · Publicar presets.** Confirmar la publicación tras la respuesta del servidor. Conservar los errores de validación en el formulario.
  - **Prueba.** Simular una publicación correcta y otra rechazada. Mostrar el éxito solo en la primera.
- [ ] **21 · Descargas y carga de formatos incompatibles.** Sustituir el alert de error del ZIP por un aviso y resumir los archivos de formato no admitido que hoy solo aparecen en consola.
  - **Prueba.** Simular un fallo de ZIP y una carga mixta. Confirmar que la interfaz sigue disponible y las imágenes válidas se conservan.

## Gestión de presets publicados

- [x] **22 · Permitir que cada usuario elimine sus propios presets.** My presets pide confirmación antes de eliminar el preset de ambas listas. La API valida la sesión y comprueba la autoría en la misma sentencia de borrado.
  - **Verificado sobre la base `5d4c1a2`.** Fastify con PostgreSQL 16 temporal y dos cuentas. Se probaron UUID inválido, sesiones inválidas, intento ajeno, borrado del propietario y borrado repetido. Se comprobó que el preset desaparece de ambas listas y deja de recuperarse por ID.
  - **Interfaz.** Chromium con API simulada. Se probaron cancelar, Escape, bloqueo durante la solicitud, fallo de red, avisos, última tarjeta de una página y biblioteca vacía. Se conservaron la búsqueda, el orden y el JSON del editor.

## Sesiones y vinculación de cuentas

- [x] **23 · Quitar datos sensibles de los logs de autenticación.** Se eliminaron las impresiones de sesión y perfil del login, logout, `/api/me` y React. Se desactivó el registro automático de solicitudes de Fastify para `/api/auth/`, que incluía el código y el estado del callback en la URL.
  - **Verificado.** Sobre la base `e1df08b`, `node --test test/auth-logging.test.js` desde `backend` con Fastify y datos simulados de Google y PostgreSQL. Comprobados login, lectura de perfil, logout, ausencia de los valores de prueba en logs y continuidad de los logs de otras rutas. La corrección no borra registros históricos.
- [x] **24 · Evitar asociar identidades nuevas por coincidencia de correo.** El proveedor y el identificador estable determinan la cuenta. Las altas exigen correo verificado. Un correo ya registrado con otra identidad devuelve 403. No se ofrece vinculación manual de cuentas.
  - **Verificado.** Fastify con PostgreSQL 16 aislado y Google simulado, base `e1df08b`. Identidad conocida con correo cambiado, alta nueva, correo sin verificar, dos identidades distintas con igual correo y altas concurrentes. La coincidencia de correo no emitió cookie ni creó sesión.
- [x] **25 · Centralizar autenticación de rutas privadas.** El preHandler `requireAuth` obtiene `request.user.id` desde la sesión. El borrado de 22 comprueba además la propiedad del preset.
  - **Verificado.** Las cuatro rutas privadas rechazaron cookies ausentes, malformadas, desconocidas, expiradas y revocadas. Con sesión válida, el perfil, el cambio de nombre y la publicación usaron el usuario autenticado. Se comprobó el aislamiento de My presets y el acceso público a Community y al pipeline.
- [ ] **26 · Validar el tipo de pipeline al publicar.** En las pruebas de 25, un array enviado directamente a `POST /api/publishPreset` produjo un 500. React lo serializa como texto JSON y ese formato pasó la prueba. Definir el contrato y devolver 400 ante formatos no admitidos.
