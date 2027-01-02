# Batchpix · Pendientes del frontend React

Revisión inicial de `new-frontend` en `484eb76`. Las rutas de React parten de `frontend/src/`. Las referencias al frontend clásico parten de [frontend/ en la rama legacy-frontend](https://github.com/SNManja/Batchpix/tree/legacy-frontend/frontend).

Marcar cada casilla solo después de implementar el cambio y pasar la prueba indicada. Al cerrarla, anotar debajo qué se probó, el resultado y la revisión o commit si existe. Revisar el código o compilar sin probar el comportamiento no alcanza. Los casos pendientes se basan en la lectura del código.

## [PRIORIDAD ALTA] Parámetros relativos al tamaño de la imagen

- [x] **Permitir elegir entre píxeles y porcentaje del lado menor.** Empezar por Pixelate, tamaño de celda de Bayer, Halftone, Blur y aberración cromática. Evaluar también el paso de las líneas del CRT. Mantener los píxeles como opción predeterminada para las recetas existentes.
  - **Avance sobre `c11133f` en `feature/relative-lengths`.** Pixelate, Bayer y Halftone admiten cinco referencias porcentuales. Se verificaron conversiones y límites, cambios de resolución por stride, un lote mixto en CLI, Friendly, JSON, vista previa WASM y validación de Publish. Ver [reglas de conversión](engine/src/registry/REGISTRY.md#image-relative-lengths).
  - **Presets sobre `cb6f623` con cambios locales.** Se agregó pitch relativo a CRT. Arcade CRT, Game Boy Original, Virtual Red y Newspaper print conservaron el resultado de referencia a 768 × 576 y coincidieron con sus equivalentes absolutos a 512 × 360 y 1152 × 1536. Se comprobó el procesamiento de los cuatro presets empaquetados en Chromium.
  - **Revisión de los 26 filtros sobre `31a1fef` con cambios locales.** Se agregó Length a tamaños de kernel, sigma, desplazamiento cromático y stride. Pasaron 85 pruebas nativas y 17 de navegador. En CLI, un lote de 200 × 128 y 256 × 400 con Gaussian Blur, stride y aberración cromática dio resultados idénticos byte a byte a las recetas equivalentes en píxeles.
  - Resolver el porcentaje por imagen con las dimensiones de entrada del paso, incluso después de un cambio de resolución. Documentar redondeo, límites y tamaños impares. Mantener alineados Pixelate y Bayer cuando se elija el mismo porcentaje.
  - Probar la misma escena a distintas resoluciones, en vertical y horizontal y en un lote mixto. Verificar que se conserve la escala visual y que Friendly, JSON, CLI y WASM respeten las unidades elegidas.

## [PRIORIDAD ALTA] Regresión visual del motor y los presets

- [x] **Automatizar la comparación con imágenes de referencia (golden images).** Cubrir todos los presets integrados y casos aislados de los filtros con fotos, degradados, bordes finos, texto, ruido y transparencia. Fijar las semillas y versionar las recetas, las entradas y las salidas aprobadas junto con la revisión del motor.
  - **Entradas preparadas.** [Galería](engine/tests/golden/index.html) con 15 fotografías WebP sin pérdida y 10 patrones PNG reproducibles. La CLI procesó las 25 con Invert. Se verificó la igualdad de píxeles entre las fotografías WebP y sus equivalentes PNG.
  - **Verificado sobre `0f82105` con la [suite visual](engine/tests/golden/README.md).** Las 44 referencias PNG se revisaron visualmente. Los 16 presets y 28 filtros pasaron en CLI y WASM (88 comparaciones), con igualdad exacta de dimensiones y RGBA. Las 92 pruebas nativas pasaron también.
  - **Control negativo.** `make golden-probe` cambió gamma de 1,6 a 0,7 solo en memoria. Los dos motores detectaron 32.512 píxeles distintos de 32.768, con error máximo RGBA [76, 76, 76, 0]. La corrida posterior pasó. Se verificaron ambos reportes en Chromium.
  - Revisar el mapa de diferencias y el cambio de receta antes de ejecutar `make golden-update`. Conservar las pruebas específicas de capacidades que ningún preset use.

## [PRIORIDAD MEDIA] Documentación en Filter reference

- [ ] **Organizar la referencia en tres pestañas.** Conservar el catálogo y sus acciones en Filters. Documentar en Pipeline la estructura de la receta, los pasos, los campos opcionales, la salida y las estadísticas con ejemplos copiables. Explicar en Publish qué campos se envían, cuáles se conservan y cuáles quedan fuera del preset publicado.
  - Reutilizar el registro y los schemas disponibles. Probar los ejemplos en Friendly y JSON y contrastar el ejemplo de publicación con la solicitud real y el preset recuperado.

## Threshold automático y adaptativo

- [ ] **Separar la señal evaluada del cálculo del umbral.** Mantener luminosidad y magnitud respecto de un centro configurable. Conservar el umbral fijo y evaluar tres estrategias adicionales en el mismo filtro.
  - **Otsu** calcula un umbral global por imagen a partir del histograma. Definir el comportamiento con imágenes uniformes y píxeles transparentes.
  - **Adaptive Mean** usa la media de una ventana local menos un desplazamiento ajustable. **Adaptive Gaussian** pondera esa ventana con una gaussiana y permite elegir sigma. Evaluar tamaños en píxeles y relativos a la resolución.
  - Comparar Document scan sobre texto tenue y papel con iluminación desigual, además de lotes con distintas exposiciones. Probar magnitud con respuestas de LoG, rango invertido, transparencia y cada estrategia de dithering. Verificar que el modo fijo conserve los resultados actuales.
  - Medir tiempo y memoria en CLI y WASM. Evaluar sumas deslizantes para la media y reutilizar la convolución separable para la gaussiana.

## Intensidad por capa

- [ ] **Evaluar la intensidad por capa como reemplazo de Alpha Blending.** Probar un control de 0 a 100 % que mezcle la entrada de cada paso con su salida en RGB lineal con alfa premultiplicado. A 0 % omitir el filtro y a 100 % mantener la ejecución actual sin copias ni pasadas adicionales. Definir qué hacer si cambia el tamaño, por ejemplo con `stride > 1`, y cómo convivir con los controles `amount` existentes.
  - Comparar con las versiones previas de Soft glow (35 % de Gaussian Blur) y Motion blur and sharpen (82 % de Motion Blur). Probar también Flip y Bloom sobre recortes transparentes. Documentar que una intensidad única por paso no recupera el original tras varios filtros ni permite pesos RGB independientes.
  - Medir en WASM y CLI el tiempo por imagen, imágenes por segundo en lote y pico de memoria frente al motor actual. Comparar 0, 50 y 100 %, con y sin transparencia, en imágenes de 2 y 24 MP y cadenas de uno y varios filtros. Contrastar una pasada adicional con integrar la mezcla en la escritura del resultado. Incluir un filtro barato como Invert y uno costoso como Gaussian Blur.

## [PRIORIDAD MÁXIMA] Procesamiento de lotes con memoria acotada

- [x] **40 · Conservar Original / Processed y fullscreen al procesar una imagen por vez.** Coordinar con el [pendiente del motor](engine/toDoEngine.md). El usuario elige el destino de los resultados y puede seguir comparándolos en la misma interfaz.
  - **Verificado en Chromium con WASM.** La selección conserva referencias a los originales. [BatchScheduler](frontend/src/engine/BatchScheduler.ts) procesa una entrada por vez y guarda las salidas en OPFS. Se probaron las dos vistas, el modo ampliado, el progreso, la cancelación, el reprocesamiento y el ZIP. La prueba de cuota simulada conservó el lote anterior.
  - **Exportación ZIP.** El usuario elige el archivo de destino y puede cancelar la escritura.

Pendientes de exportación

- [x] Verificar la [orientación de fotos JPEG](engine/toDoEngine.md#orientación-de-fotos-jpeg) en Upload y Local folder.
  - Verificado en Chromium sobre la revisión local basada en `f86feaa`. [La prueba](frontend/tests/browser/orientation.cjs) compara dimensiones y esquinas de 16 conversiones a PNG sin filtros y verifica dos salidas verticales con Invert en directorios aislados.

- [ ] Evaluar alternativas para navegadores sin `showSaveFilePicker`.
- [x] Medir la RAM del exportador por streaming.
  - **Verificado sobre `9663751` y `bba31bf`.** El [estudio de memoria de exportación](benchmarks/export-memory/README.md) reúne 36 exportaciones ZIP y 18 a carpeta en Chromium con JPEG y PPM, de 20 a 200 archivos. Se verificó cada archivo extraído byte a byte. Para 200 JPEG (ZIP de 941 MiB) la mediana del pico adicional bajó de 4727,3 a 169,2 MiB de PSS. En 20 PPM, Blob consumió menos. Ver también [memoria del procesamiento](benchmarks/memory-management-improvements/README.md) y [velocidad de exportación](benchmarks/streaming-zip-export/README.md).

## Cambios chicos verificados

Pruebas locales en Chromium con Playwright sobre `new-frontend`, base `484eb76`, antes del commit. Se usó el WASM del proyecto y se simularon las respuestas HTTP de presets y sesión. La compilación de producción y ESLint sobre los archivos TypeScript modificados pasaron.

- [x] **01 · Ordenar presets de A a Z.** `api/presets.ts` y `PresetModal.tsx` comparten `PresetSort`. A–Z pide `sort=name&order=ASC`.
  - **Verificado.** En My presets y Community, desde la segunda página, A–Z volvió a la primera. Se comprobó la consulta y el primer resultado de los tres órdenes, con y sin búsqueda.

- [x] **02 · Validar la estructura antes de procesar.** `pipelineValidation.ts` centraliza los errores que muestra el editor y usa el botón Process para bloquear entradas inválidas.
  - **Verificado.** Texto vacío, JSON roto, `null`, `[]`, `{}`, `{"pipeline":{}}` y `{"pipeline":[]}` mostraron un error y mantuvieron el motor en reposo. Al corregir a `{"pipeline":[{"filter":"invert"}]}`, desapareció el aviso y el WASM completó el lote de ejemplo. Emscripten avisó que se agotaron los hilos disponibles en el pool durante la prueba.

- [x] **03 · Conservar el JSON al cambiar de modo.** El hook conserva el texto del documento al desmontar CodeMirror. El historial de deshacer se trata en 31.
  - **Verificado.** Se conservó el texto al volver a Advanced y se mostró el preset aplicado en modo visual. La prueba histórica de deshacer corresponde al editor anterior.

- [x] **04 · Corregir la paginación vacía.** `PresetModal.tsx` muestra el pie solo cuando el total es positivo.
  - **Verificado.** En ambas pestañas, una búsqueda sin coincidencias mostró el mensaje de lista vacía sin paginación. Los controles volvieron al quitar la búsqueda.

## Integridad de los lotes y las vistas previas

- [x] **05 · Vaciar los archivos de MEMFS con Clear.** Se eliminan las entradas y salidas, se conservan los directorios y presets y se liberan las URL. La selección se reinicia cuando la limpieza termina correctamente.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada, sobre `new-frontend` base `0462886`. Se ejecutó Clear dos veces seguidas y se comprobó que no quedaran imágenes en MEMFS ni miniaturas en la interfaz. Los ocho presets se conservaron. Después de procesar A, limpiar y cargar B, solo B figuraba en `/pics` y en el ZIP.

- [x] **06 · Evitar resultados de ejecuciones anteriores.** El controlador limpia las salidas e invalida las vistas previas cuando el motor confirma que el lote pasó las validaciones. Clear, Upload, Download y Process quedan bloqueados durante la carga de archivos, la generación del ZIP y el procesamiento hasta que se actualizan las vistas previas. Si el motor falla después de iniciar una ejecución válida, las salidas anteriores ya se eliminaron.
  - **Verificado.** En la misma prueba, la primera ejecución generó `a_one.jpg`, tres histogramas y un JSON de estadísticas. Un pipeline vacío conservó la salida. Tras la segunda ejecución, `/output/stats` estaba vacío y el ZIP solo contenía `a_two.png`. Se observó el bloqueo de los cuatro botones durante el procesamiento.

- [x] **07 · Respetar el nombre de salida.** `useEngineController.ts` conserva las opciones del JSON ejecutado. Al refrescar, `MemfsAccessor.ts` recalcula la ruta siguiendo las reglas de C++. Si el sufijo falta o está vacío, no agrega ninguno.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada, sobre `new-frontend` base `1c6c25b`. Se procesó `foto.v1.jpg` con `invert` en cuatro ejecuciones consecutivas. La vista previa se decodificó y coincidió byte por byte con su archivo del ZIP en cada caso. Se obtuvo `foto.v1_soft.png` al editar el JSON tras iniciar, `foto.v1_processed.jpg` con `auto`, `foto.v1.jpg` sin opciones y `foto.v1.png` con sufijo vacío. El cambio de nombres quedó en `0462886`. La limpieza entre ejecuciones se verificó en el punto 06.

- [x] **08 · Evitar imágenes duplicadas por nombre.** Se conserva la primera imagen con cada nombre y se omiten las siguientes antes de escribir en MEMFS. El aviso flotante de 18 identifica el archivo omitido o resume la cantidad de duplicados.
  - **Verificado.** Chromium con Playwright, WASM real y API simulada sobre la base `1c4d5eb`. Se cargaron imágenes distintas con el mismo nombre juntas y en cargas sucesivas. Se comprobaron los bytes originales en MEMFS, una única miniatura por nombre, el aviso en singular y plural, su desaparición y la posibilidad de volver a usar el nombre después de Clear.

- [x] **09 · Eliminar una imagen individual.** La cruz quita la imagen del lote en memoria y libera sus URL y archivos exclusivos. Si estaba seleccionada, se muestra la siguiente o, si era la última, la anterior. Se bloquea durante carga, procesamiento y descarga.
  - **Verificado.** Chromium con Playwright y WASM real sobre la base `d544539`. Tras procesar tres imágenes con sufijo, conversión a PNG e histogramas RGB, se quitó la del medio. MEMFS y el ZIP conservaron las otras dos con sus estadísticas. Se comprobó la revocación de ambas URL, el bloqueo durante el procesamiento, la selección, el foco por teclado, el ancho móvil, el aviso ante un fallo simulado y el reintento. También se probaron salidas y estadísticas compartidas, una entrada nueva cuyo nombre coincidía con una salida previa y el lote vacío.

## Migración de funciones del frontend clásico

- [x] **Config en Friendly.** Siempre queda abierta una de las dos secciones, Pipeline o Config. Config permite elegir los histogramas que se exportan junto con las estadísticas.
  - **Verificado en Chromium con WASM local.** [config.cjs](frontend/tests/browser/config.cjs) comprobó el cambio de sección en escritorio y móvil y los datos de Greyscale y Red en el JSON del ZIP.

- [x] **Visualización de histogramas y estadísticas en Friendly.** Analysis lee el JSON de la imagen procesada seleccionada. La web genera los gráficos bajo demanda y exporta únicamente datos de análisis en JSON.
  - **Verificado en Chromium con WASM local.** [analysis.cjs](frontend/tests/browser/analysis.cjs) alternó dos imágenes, contrastó sus medias y un intervalo del histograma con el ZIP, probó móvil y comprobó la limpieza al reprocesar. [opfs.cjs](frontend/tests/browser/opfs.cjs) comparó ZIP y carpeta. [localFolder.cjs](frontend/tests/browser/localFolder.cjs) recuperó los datos de una copia numerada tras recargar.

- [x] **10 · Ayuda de filtros.** El botón **?** abre la referencia del registro WASM con búsqueda, categorías, tipos, valores iniciales y restricciones. **Copy JSON** copia un único paso con `filter` y `params`.
  - **Verificado en `f92c55b`.** Chromium con WASM real y portapapeles simulado. Se comprobaron 15 filtros, 52 parámetros, los cuatro bordes de `blur`, el array RGB de `alphaBlending`, la búsqueda sin resultados y el cierre con Escape conservando el JSON. Se revisó el ancho móvil.

- [ ] **11 · Referencia del esquema JSON.** Añadir una pestaña al modal de 10 con la estructura del pipeline, opciones de salida, estadísticas y un ejemplo válido. Ver `index.html` del frontend clásico.
  - **Prueba.** Alternar ambas pestañas y procesar el ejemplo en el editor.

- [x] **12 · Presets incorporados.** Built-in lee ocho documentos completos de MEMFS y permite copiarlos o aplicarlos en la demo y la aplicación completa (`2a0e552`).
  - **Verificado en `27c57df`.** En Chromium con la API desconectada se listaron los ocho presets, se copió el JSON de uno y se aplicaron sus pasos en Friendly. Con la API simulada se comprobó la navegación entre Community, My presets y Built-in. El fallo de salud al desconectar la API se registra en 39.

- [x] **14 · Vista previa y validación de PPM P6.** Se validan las cargas antes de escribir en MEMFS. El visor muestra originales y resultados mediante un PNG temporal sin modificar los archivos del lote.
  - **Verificado en `27c57df`.** Chromium y WASM real en la demo compilada. Se comprobó la vista de un original de 16 bits, el límite de 2048 píxeles para una vista de 4096, el primer píxel de `gato.ppm`, la carga de un `.PPM` junto a un archivo truncado con aviso, la inversión de un P6, ambas conversiones PNG ↔ PPM, el contenido del ZIP, Clear y el borrado individual.

## Problemas adicionales a revisar

- [x] **Flip en imágenes de dimensiones impares.** [mirrorFilter](engine/src/filters/transform/flip.cpp) conserva la columna o fila central. [Pruebas](engine/tests/transform/mirror_test.cpp) para ambos sentidos, dimensiones 1, 3 y 4 y doble inversión.

- [x] **15 · Procesar extensiones en mayúsculas y mixtas.** Solo se normaliza la extensión antes de detectar duplicados y guardar en MEMFS.
  - **Verificado.** En la prueba de 08, `foto.v1.JPG`, `retrato.JpEg` y `mapa.PNG` se procesaron con `invert`. Chromium mostró las tres vistas previas y el ZIP contenía únicamente `foto.v1.jpg`, `retrato.jpeg` y `mapa.png`. La carga de otra `foto.v1.jpg` se omitió sin sobrescribir la original.

- [x] **16 · Agotamiento del pool de hilos de WASM.** El motor reserva un hilo para `processImage` y limita el trabajo por filas a cuatro con el pool de cinco. Ver [parallelForRows](engine/include/execution/parallel_for_rows.hpp) y [build.mk](engine/wasm/build.mk).
  - **Verificado en `e5d9e5f`.** Chromium con el WASM distribuido, 16 procesadores lógicos simulados y una ampliación temporal de [scheduler.cjs](frontend/tests/browser/scheduler.cjs). Con `bridge.png`, blur de tamaño 3 e invert, los lotes de 1, 4, 10 y 10 imágenes completaron 1, 4, 10 y 10 llamadas respectivamente en 305, 381, 492 y 492 ms desde la edición hasta volver a reposo. Se mantuvieron cinco workers sin advertencias de agotamiento ni bloqueos.

- [x] **17 · Corregir los errores de ESLint en `memfs/MemfsAccessor.ts`.** Las operaciones de MEMFS usan tipos explícitos.
  - **Verificado en `27c57df`.** Pasaron ESLint sobre el archivo y la compilación de producción. En Chromium con WASM real se probó Clear, carga, procesamiento y descarga de un ZIP.

- [x] **18 · Hacer más visible el aviso de imágenes duplicadas.** Se implementó una pila de hasta tres avisos en la esquina inferior derecha. Cada carga indica el archivo omitido o el total de duplicados. Se conservan el contador y el estado del panel.
  - **Verificado.** En Chromium con Playwright sobre la base `26d175a`, se repitieron archivos en cargas sucesivas. Se comprobó el resumen de varios duplicados, la espera del cuarto aviso, el cierre individual, la pausa al pasar el mouse y el cierre automático. Se revisaron capturas a 1280 × 720 y 390 × 844.
  - **Revisión en `e5d9e5f`.** El usuario confirmó el aviso visual. El anuncio con lector de pantalla sigue sin comprobarse.

## Avisos temporales en acciones del usuario

- [x] **19 · Copiar y aplicar presets.** La tarjeta confirma el nombre del preset al copiar o aplicar el pipeline y distingue los fallos de carga, portapapeles y editor. Los presets incorporados de 12 usan el mismo flujo.
  - **Verificado.** Chromium con Playwright y API simulada sobre la base `a2e75e2`. Se comprobó el JSON del portapapeles, el filtro aplicado en CodeMirror y los avisos apilados sobre el modal. Un HTTP 500 y una escritura rechazada mostraron errores sin confirmar éxito. Se probó Apply en My presets a 390 × 844 sin desbordamiento horizontal.
- [x] **20 · Publicar presets.** [PublishModal](frontend/src/components/Modals/PublishModal/PublishModal.tsx) espera la respuesta y muestra los errores en el formulario.
  - **Verificado en `e5d9e5f`.** Chromium en modo completo con sesión y API simuladas. Un HTTP 400 mostró el error y conservó el nombre del preset. Al reintentar, el mensaje de éxito apareció únicamente después de liberar la respuesta HTTP 201.
- [x] **21 · Descargas y carga de formatos incompatibles.** El controlador usa avisos para los fallos de descarga y los archivos omitidos.
  - **Verificado en `27c57df`.** En Chromium se intentó descargar con la carpeta de salida vacía y apareció **Download failed**. Al cargar un GIF y un PNG juntos, se avisó del GIF omitido y se pudo procesar y descargar el PNG.

## Gestión de presets publicados

- [x] **Me gusta y Liked.** Cada cuenta puede dar y quitar un voto por preset publicado. Liked reúne los presets votados por el usuario.
- [x] **Popularidad y filtro por tiempo.** Community abre en Most liked con los últimos siete días. El selector permite elegir 24 horas, 7 días, 30 días, un año o todo el historial. Cuenta los votos vigentes según la fecha del voto.
  - **Verificado en `4056cdf` y `2f7a0e7`.** Chromium, Fastify y PostgreSQL 16 con sesiones de prueba. Se comprobaron los contadores, el orden estable, la paginación, el límite por cuenta y la eliminación de votos.
- [ ] Verificar con una cuenta real de Google el inicio de sesión, la publicación y la recuperación del preset en Liked.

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
- [x] **26 · Validar el tipo de pipeline al publicar.** `POST /api/publishPreset` exige un array de pasos serializado como texto JSON. Los arrays directos y las pipelines inválidas devuelven HTTP 400. Se comprobó que una clave desconocida dentro de `params` no inserta filas en PostgreSQL.

## Editor visual y registro de filtros

- [x] **27 · Sincronizar User friendly y Advanced.** El editor visual abre por defecto cuando el registro está disponible. Permite agregar y eliminar pasos y aplicar presets. Al alternar conserva el documento con sus opciones y campos desconocidos.
  - **Verificado.** Base en `97edef0` y arranque visual probado sobre `a18a703` con cambios locales. Chromium con WASM real y API de presets simulada. Se comprobó el inicio vacío, la edición de los 15 filtros, la conservación del JSON inválido en Advanced, la aplicación de un preset y el procesamiento de una imagen.
- [x] **28 · Generar controles desde el registro.** Diales SVG, entrada numérica, switches, selectores, canales RGB y tooltips.
  - **Verificado en `0ec3e3c`.** Arrastre, Shift, flechas, doble clic, Home, pasos impares de `blur.size` y límites de los canales RGB. Se verificó el JSON al volver a Advanced.
- [x] **29 · Evitar reservas excesivas en Bayer.** La regla del registro limita `levels` a enteros entre 1 y 8. El WASM de React se recompiló con Emscripten 4.0.23.
  - **Verificado en `a18a703`.** En Chromium, el control mostró mínimo 1 y máximo 8. El pipeline `blur → bayerDithering → alphaBlending` procesó 1 y 8, rechazó 0, 9, 14 y 4.5, y volvió a procesar con 4 sin recargar.
- [x] **30 · Reordenar, duplicar y restablecer tarjetas.** El asa permite arrastrar y mover con flechas. Duplicar crea un paso independiente. Restablecer conserva los parámetros desconocidos.
  - **Verificado sobre `a18a703` con cambios locales.** Se probaron tarjetas repetidas, expansión, cancelación con Escape, orden en Advanced, preservación de metadatos, desplazamiento automático con 15 filtros y aplicación posterior de un preset. El procesamiento final terminó con las advertencias de 16.
- [x] **31 · Conservar el historial al alternar Friendly y JSON.** Ambos editores comparten el historial de la receta durante la sesión.
  - **Verificado sobre `1bfa536` con cambios locales.** En Chromium, [history.cjs](frontend/tests/browser/history.cjs) comprobó deshacer y rehacer escritura tras dos cambios de modo, con y sin una edición visual intermedia. Se recuperaron el formato y el JSON incompleto sin actualizaciones tardías.
- [x] **32 · Centralizar la validación del motor.** Friendly genera los controles desde el registro. El editor comprueba la estructura del JSON. Al pulsar Process, [runBatch](frontend/src/engine/BatchScheduler.ts) llama a `createPipeline` en WASM para validar los pasos y los nombres de salida antes de cargar la primera imagen. La CLI y el servidor de Publish usan el mismo validador del registro.
  - **Verificado en `e5d9e5f`.** La CLI recompilada y el WASM distribuido aceptaron los ocho presets incluidos y blur con tamaño omitido, 1 y 255. Ambos rechazaron 4 y 257 con el mismo error. En Chromium, [scheduler.cjs](frontend/tests/browser/scheduler.cjs) registró una validación y cero llamadas a `processImage` para tamaño 4.
  - **Mejora aparte.** [La propuesta del motor](engine/toDoEngine.md#integración-del-validador) se refiere a comprobar los parámetros antes de enviar un preset a Publish. El formulario ya comprueba la estructura básica y el tamaño. El servidor valida los parámetros.
- [ ] **33 · Evaluar la optimización de Bayer.** El prototipo externo con dos tablas y XOR coincidió con los 87.380 umbrales de los niveles 1 a 8. La implementación distribuida todavía construye la matriz recursiva.
  - **Prueba pendiente.** Comparar píxeles de salida, consumo máximo y tiempo en el CLI y el navegador antes de decidir si conviene incorporar el cambio.

- [x] **34 · Revisar tamaños de blur en pipelines guardadas.** El antiguo preset Old school computer usaba `size: 11` y `stride: 10`. Para conservar el redondeo histórico de 10 a 11, guardar 11 explícitamente. CLI, Process y Publish aceptan solo tamaños impares de 1 a 255.
  - **Pruebas.** Se compararon 9 y 11 con stride 10, con y sin separación. En CLI cada configuración mantuvo la salida anterior byte por byte. En Chromium se verificaron también el límite de 255, el cambio entre Friendly y Advanced y el rechazo de 10 y 257. En la imagen roja de prueba, alternar la separación dio 254 o 255 en el canal rojo.

## Formatos de salida y conversión por lotes

- [x] **Centralizar los formatos de imagen en un `ImageFormatRegistry`.** El [registro](engine/src/io/format_registry.cpp) define seis formatos y nueve extensiones. La CLI y React usan los mismos descriptores. [Despacho de códecs](ARCHITECTURE.md#registro-y-selección-de-códecs).
  - **Verificado sobre `871f729` con cambios locales.** Pasaron 89 pruebas nativas y las pruebas Node, incluida la exclusión de entradas de solo lectura del selector de salida. Chromium comprobó los cuatro grupos, la conversión sin filtros, la igualdad de los cuatro alias JPEG a calidad 42, el bloqueo en Auto por colisión y las vistas previas. En CLI, cambiar la calidad en Auto modificó solo el JPEG y se rechazó la colisión al convertir a JPG.

- [x] **Incorporar WebP al registro.** El [códec](engine/src/io/codecs/webp.cpp) admite imágenes estáticas RGB y RGBA. Los descriptores definen los campos de modo y calidad que usan el pipeline y Friendly. JPEG y WebP mantienen parámetros independientes.
  - **Verificado sobre `871f729` con cambios locales.** Pasaron 92 pruebas nativas, incluidas la orientación EXIF, la validación de los parámetros y la conservación de los 256 niveles, el alfa y los colores ocultos en modo sin pérdida. En Chromium se verificaron los modos, el control de calidad, la lectura de los archivos exportados y la transparencia de PNG → WebP → PNG. En CLI, el PNG obtenido desde una foto JPEG mediante WebP sin pérdida coincidió byte a byte con la conversión directa.

- [x] **36 · Elegir el formato de salida desde Friendly.** El selector usa los formatos expuestos por WASM y conserva los campos del documento. Al detectar nombres base repetidos, Friendly bloquea el selector en Auto. Advanced, la CLI y WASM rechazan las rutas de imagen duplicadas antes de procesar.
  - **Verificado en `afa5509` y `b9bbafc`.** Con `foto.jpg` y `foto.png`, Auto conservó ambas salidas. La CLI rechazó conversiones a PNG, JPG, JPEG y PPM. React y WASM conservaron las salidas anteriores al rechazar una conversión. En Chromium se probaron los cuatro modos de Friendly, el sufijo, la extensión `jpeg` desde Advanced, el regreso a Auto con aviso al agregar una imagen, el candado con mouse y teclado y el desbloqueo al quitarla. Ver también 07 y 14.

- [x] **37 · Convertir sin filtros.** El array `pipeline` sigue siendo obligatorio. Se acepta vacío si `output_extension` es `png`, `jpg`, `jpeg` o `ppm`.
  - **Verificado en `bad0204`.** La CLI produjo archivos idénticos al ajuste lineal neutro para las cuatro extensiones y rechazó Auto, formatos inválidos y colisiones sin filtros. En la demo se comprobó el JSON de Friendly en Advanced y el ZIP con `mountain.png` y `gato.png`.

- [x] **38 · Permitir estadísticas con el mismo nombre base y distintas extensiones en Auto.** El JSON usa el nombre completo de salida, incluida la extensión.
  - **Verificado en Chromium con WASM local.** [opfs.cjs](frontend/tests/browser/opfs.cjs) procesó `bridge.jpg` y `bridge.png` con Invert y sufijo `_out`. Ambos JSON e histogramas coincidieron en ZIP y carpeta. Al quitar el JPEG se conservaron el PNG y sus estadísticas. [scheduler.cjs](frontend/tests/browser/scheduler.cjs) también procesó juntos `0.png` y `0.ppm`.

## Conectividad de la aplicación completa

- **39 · Solo versión completa, fuera del flujo de la demo.** En modo demo (incluido GitHub Pages), [App.tsx](frontend/src/App.tsx) omite las consultas de salud. En Chromium con `e5d9e5f` no hubo solicitudes a `/api/health` ni a `/api/db-health` durante el arranque y procesamiento. Para trabajar sin backend se usa `npm run demo`.
  - **Caso residual.** Si la API falla al iniciar la versión completa, las consultas de diagnóstico aún pueden generar un rechazo sin manejar. En `27c57df` la biblioteca local seguía funcionando. Si se mantienen estas consultas, comprobar errores de red y HTTP en ambos endpoints.

## Propuestas para evaluar

### Procesamiento y edición

- [x] **Zoom en el visor de imagen ampliada (fullscreen).** Controles +/−, rueda, desplazamiento, ajuste a pantalla y escala 1:1 para Original y Processed. Restablecer el zoom al cambiar de imagen. En móvil, desplazar la imagen ampliada sin navegar entre fotos.
  - **Verificado en Chromium.** Zoom, rueda, arrastre, ajuste, escala 1:1 y cierre con Escape. Pasaron las cuatro pruebas existentes de transparencia y navegación móvil.
- [x] **Zoom táctil con gesto de pellizco dentro del visor.** Ampliar y reducir alrededor del punto medio de los dedos. Permitir el desplazamiento con un dedo mientras la imagen está ampliada y conservar la navegación por swipe al ajustar a pantalla.
  - **Verificado en Chromium con emulación táctil.** Dos contactos amplían y reducen la imagen, el arrastre conserva la foto seleccionada y Fit recupera la navegación. Pasaron las tres pruebas de mobileWorkspace. Falta comprobar en dispositivos físicos.

- **Compatibilidad con video.** Evaluar cómo aplicar el pipeline a los fotogramas de un video. Comparar formatos y códecs compatibles con el navegador, conservación del audio y sincronización, consumo de memoria y tiempo de exportación.
- **Recorte y rotación.** Comparar la edición visual sobre la imagen con pasos configurables del pipeline. Explorar recortes en píxeles o proporciones, giros de 90° o libres y el tratamiento de bordes. Definir cómo aplicar ajustes individuales o compartidos a imágenes de distintos tamaños y orientaciones.

### Otras propuestas del editor

- [ ] **Prioridad baja · Revisar y refactorizar los UIHint.** Mantener por ahora la estructura simple de [ParameterUI](engine/include/registry/filter_parameter.hpp). Si crecen las opciones específicas de cada control, evaluar separar `pairWith` y `gradient` por representación, por ejemplo con `std::variant`. Verificar que se conserve el JSON del catálogo, el comportamiento de Friendly y la compatibilidad con presets existentes.

- **Asistente conversacional para crear pipelines.** Evaluar un chat que traduzca una estética pedida en lenguaje natural («quiero una foto cálida de los años 90») en una pipeline editable y permita refinarla («un poco menos de contraste»). Usar el registro de filtros y sus parámetros para orientar al modelo, validar el JSON con el motor y mostrar la propuesta antes de aplicarla en Friendly. Mantener el procesamiento de las imágenes en el navegador.
  - **Prototipo y evaluación.** Comparar modelos locales y por API en cuanto a privacidad, costo, latencia, memoria, validez de las pipelines y fidelidad al estilo pedido. Identificar qué estéticas requieren ampliar el catálogo.

- [x] **Prefijo y sufijo en Friendly.** Config muestra un ejemplo del nombre de salida. [config.cjs](frontend/tests/browser/config.cjs) verificó en Chromium con WASM local la sincronización en ambos sentidos entre Friendly y JSON. Al cambiar el prefijo a `new_` y el sufijo a `_final` en JSON, la conversión de `photo.ppm` generó `new_photo_final.png` en el ZIP.

- **Activar o desactivar pasos.** Definir cómo conservar un filtro omitido al cambiar de modo y qué pasos incluye un preset publicado.
- **Agregar desde Help.** Insertar un paso con sus valores predeterminados sin modificar el resto del documento ni el portapapeles.

**Nota de diseño · Compatibilidad del navegador.** Mantener las comprobaciones actuales en [compatibility.ts](frontend/src/compatibility.ts). Si al sumar más capacidades se repiten las reglas o los mensajes, podría convenir un registro declarativo que agrupe la comprobación, la criticidad y el mensaje de cada capacidad. Por ahora queda como referencia.
