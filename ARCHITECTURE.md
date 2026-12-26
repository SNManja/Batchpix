# Batchpix · Arquitectura de la aplicación React

Esta guía describe la aplicación React y el motor de Batchpix. El [README](README.md) cubre el motor, la demo pública y la instalación. [toFix.md](toFix.md) registra las tareas de la migración a React.

**Las imágenes se procesan en el navegador.** El navegador ejecuta el motor C++ compilado a WebAssembly y conserva los archivos en memoria. Fastify gestiona cuentas, sesiones y presets. Al compartir un preset se publica la secuencia de filtros. Cada usuario la aplica a sus propias imágenes.

## Mapa del sistema

```mermaid
flowchart TB
    subgraph Browser["Navegador"]
        UI["React 19 + TypeScript"]
        Hook["useEngineController"]
        Bridge["Bridge de Emscripten"]
        Engine["Motor C++ en WASM"]
        FS[("MEMFS")]
        Files["File del selector"] -->|Original| Preview["useImagePreview"]
        FS -->|Ejemplo o resultado seleccionado| Preview
        Preview -->|URL temporal| UI
        UI <-->|Acciones y estado| Hook
        UI <-->|Filtros y formatos de salida| Bridge
        Hook <-->|JSON y callbacks| Bridge
        Bridge <-->|Ejecución del lote| Engine
        Hook <-->|MemfsAccessor| FS
        Bridge -->|Escribe pipeline.json| FS
        Engine <-->|Lee entradas y escribe resultados| FS
    end
    subgraph Server["Servidor"]
        API["Fastify"] <-->|Knex| DB[("PostgreSQL")]
    end
    UI <-->|HTTP y cookies| API
    API <-->|Intercambio de código por tokens| Google["Google OAuth"]
```

## Motor y puntos de entrada

El motor está en `engine/`. El código de los filtros, la ejecución del pipeline y el registro se comparten entre la CLI y WebAssembly. Los comandos se ejecutan desde la raíz del repositorio.

| Comando | Fuentes y destino |
|---|---|
| `make build` | El [CMake de la raíz](CMakeLists.txt) delega en [engine/CMakeLists.txt](engine/CMakeLists.txt). La biblioteca reúne `engine/src/` salvo `main.cpp`, que aporta el punto de entrada de `build/imgengine`. |
| `make test` | Catch2 se mantiene en `external/catch2`. El ejecutable `build/imgengine_tests` lee los casos de `engine/tests/` y las imágenes de `pics/`. Cada [prueba de identidad](engine/tests/README.md) escribe en su propia carpeta bajo `build/test_output/`. |
| `make wasm` | Las [reglas de Emscripten](engine/wasm/build.mk) compilan el núcleo con [wasm_bridge.cpp](engine/wasm/wasm_bridge.cpp) y precargan `assets/exportedPics` y `assets/presets`. Los artefactos quedan en `build/web/`. |
| `make wasm-validator` | Compila [validator_bridge.cpp](engine/wasm/validator_bridge.cpp) y el registro para Node en `backend/src/wasm/`. |
| `make dist` | Recompila los dos módulos WASM y empaqueta la aplicación React completa en `backend/dist/`. |

React carga su propia copia compilada en `frontend/wasm/`. Puede iniciar sin un compilador. En `main`, [CI](.github/workflows/compile-test-deploy.yml) recompila WASM, copia los tres archivos a `frontend/wasm/` y genera ambas versiones de React. Después de superar las pruebas y la compilación, [Pages](.github/workflows/pages.yml) publica solo `frontend/dist-demo/`.

## Frontend

[main.tsx](frontend/src/main.tsx) espera a que [initEngine](frontend/src/engineInitializers/initEngine.ts) cargue el módulo de Emscripten antes de montar React. El inicializador busca la fábrica `createEngine` y resuelve los archivos del motor en `wasm/` desde la URL base de Vite. En producción, el plugin `batchpix-wasm` de [Vite](frontend/vite.config.ts) incluye los tres archivos en `frontend/dist/wasm/`. Los hilos reciben la URL de `wasm/engine.js` mediante `mainScriptUrlOrBlob`. Si la aplicación no llega a montar, conviene revisar la carga de `engine.js`, `engine.wasm` y `engine.data`.

| Componente | Responsabilidad |
|---|---|
| [App](frontend/src/App.tsx) | Mantiene el usuario, el estado de autenticación, la imagen seleccionada, el modal activo y la referencia al editor. |
| [useEngineController](frontend/src/hooks/useEngineController.ts) | Coordina el lote, el estado del motor y los callbacks. Mantiene una referencia a la lista actual de imágenes para las operaciones asíncronas. |
| [MemfsAccessor](frontend/src/memfs/MemfsAccessor.ts) | Encapsula el acceso a `engine.FS`, ofrece lectura bajo demanda de ejemplos y resultados y arma el ZIP con JSZip. |
| [useImagePreview](frontend/src/hooks/useImagePreview.ts) | Resuelve la fuente seleccionada, convierte PPM y administra la URL temporal de cada vista. |
| [ImagePanel](frontend/src/components/Images/ImagePanel.tsx) | Gestiona la selección de archivos, la descarga y la comparación del original con el resultado. |
| [PipelinePanel](frontend/src/components/Pipeline/PipelinePanel.tsx) | Alterna entre User friendly y Advanced, valida el documento al procesar y abre Help y Publish. |
| [ModalsHost](frontend/src/components/Modals/ModalsHost.tsx) | Abre la referencia de filtros, la biblioteca de presets, la publicación o la confirmación de limpieza. El alta de nombre de usuario se controla desde App. |
| [Clientes HTTP](frontend/src/api/) | Construyen las solicitudes de autenticación, perfil, presets y estado de los servicios. |

[config.ts](frontend/src/config.ts) distingue dos modos. La demo (`npm run demo`, compilada en `frontend/dist-demo/`) procesa imágenes y carga presets locales sin consultar la API. La aplicación completa añade autenticación, presets remotos y publicación. Solo en este modo se consulta el estado de Fastify y PostgreSQL al iniciar.

### Del registro C++ a los controles de React

La [guía del registro](engine/src/registry/REGISTRY.md) detalla el rol de cada clase, la lectura de parámetros, la validación y los pasos para agregar filtros.

[initFilterRegistry](engine/src/registry/init_filter_registry.cpp) registra cada función junto con su nombre, categoría, descripción y parámetros. El [bridge](engine/wasm/wasm_bridge.cpp) exporta `get_filter_registry_json()`. El adaptador [filterRegistry.ts](frontend/src/filterRegistry.ts) llama a `ccall`, convierte los parámetros en listas, ordena los filtros por nombre y guarda el resultado en un `WeakMap` por instancia del motor. Si la carga falla, el editor abre Advanced y permite reintentar el cambio de modo. El catálogo actual contiene 15 filtros, 5 categorías y 52 parámetros.

[HelpModal](frontend/src/components/Modals/HelpModal/HelpModal.tsx) permite buscar por nombre y filtrar por categoría. Muestra los tipos, valores iniciales, modos de restricción, rangos, pasos y opciones que proporciona el registro. Escape cierra la ayuda y devuelve el foco al control anterior. **Copy JSON** usa `createFilterStep`, igual que **+ Add filter**, y copia un objeto `{ filter, params }`. La biblioteca de presets copia un documento con el array `pipeline` completo.

### Un documento para dos modos

[usePipelineEditor](frontend/src/hooks/usePipelineEditor.ts) conserva el texto JSON. Al iniciar, un registro disponible activa **User friendly**. Un texto en blanco representa una lista vacía en esta vista. Elegir un formato de salida desde ese estado crea un documento con `pipeline: []` y permite convertir sin agregar filtros.

1. **Advanced → User friendly.** El hook comprueba el array `pipeline`, el nombre de cada filtro y la forma de `params` si existe. Si falla, conserva el texto en Advanced y muestra un aviso. Un filtro desconocido sigue visible y se puede editar desde Advanced.
2. **Edición visual.** [FriendlyEditor](frontend/src/components/Pipeline/FriendlyEditor/FriendlyEditor.tsx) recibe los pasos y el catálogo. Cuando falta un parámetro conocido, muestra su valor de registro. Al editar, reemplaza el dato correspondiente y serializa el documento con dos espacios de sangría. Conserva los campos adicionales del paso y del documento, incluidos `statistics`, `output_suffix` y `output_extension`.
3. **User friendly → Advanced.** [PipelineEditor](frontend/src/components/Pipeline/PipelineEditor.tsx) monta CodeMirror con el texto vigente. Alternar conserva el texto original hasta una edición visual o un cambio automático a `auto` por conflicto de nombres. El historial de deshacer de CodeMirror se reinicia al desmontar el componente.
4. **Presets.** `editorRef.getValue()` devuelve el documento actual. `setValue()` reemplaza el documento y vuelve a comprobar si se puede representar visualmente. El cambio de revisión vuelve a montar las tarjetas para que un preset nuevo tenga su propio estado de interfaz.

### Formato de salida y conversión sin filtros

La lista `outputFormats` de [cli_helpers.h](engine/include/cli_helpers.h) contiene `png`, `jpg`, `jpeg` y `ppm`. El bridge la expone con `get_output_formats_json()`. [getOutputFormats](frontend/src/imageFormats.ts) guarda el resultado en un `WeakMap` por instancia de WASM. El selector, la validación de React y `MemfsAccessor.processedNameFor()` consultan esa misma lista.

**Output format** edita `output_extension` en el JSON. Friendly ofrece **Auto**, **.png**, **.jpg** y **.ppm**. Si el documento usa `jpeg`, también muestra esa extensión para conservarla. El sufijo opcional `output_suffix` se inserta entre el nombre base y la extensión.

| Documento | Resultado de Process |
|---|---|
| Falta `pipeline` o su valor no es un array | Se rechaza el documento. |
| `pipeline: []` con formato explícito admitido | El motor lee y vuelve a codificar cada imagen. El bucle de filtros ejecuta cero pasos. |
| `pipeline: []` con `auto`, sin formato o con un valor desconocido | Se solicita un filtro o un formato válido. |
| Uno o más filtros | Se usa el formato indicado si está admitido. En otro caso, cada imagen conserva su extensión. |

La conversión usa la misma lectura RGB en coma flotante y la misma escritura que los filtros. Una recodificación puede cambiar los píxeles y el motor descarta el canal alfa.

### Prevención de colisiones

- **Al cambiar el lote.** [useEngineController](frontend/src/hooks/useEngineController.ts) calcula `potentialNameConflict` a partir de los nombres originales sin la última extensión. Si coinciden, Friendly bloquea el selector en **Auto** y explica el motivo con un candado y un mensaje accesible. Si había un formato fijo, actualiza el JSON y muestra un aviso. Al resolver el conflicto vuelve a habilitar el selector y conserva **Auto**.
- **Al procesar.** Advanced permite editar el JSON libremente. Si hay nombres base repetidos, el controlador compara las rutas de salida del documento que se va a ejecutar. Si coinciden, identifica las dos entradas y el destino en un aviso y conserva los resultados anteriores.
- **En C++ (CLI y WASM).** [batchPipelineViaJson](engine/src/cli/pipeline_via_JSON.cpp) valida las rutas de todo el lote con `validateOutputNames` antes de limpiar estadísticas o procesar imágenes. La comprobación y la escritura comparten `buildOutputFileName`. La CLI devuelve un código de error y el bridge comunica la excepción a React.

### Parámetros y tarjetas

[ParameterControl](frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx) decide el control según los metadatos y el valor recibido. Los tooltips de [ParameterLabel](frontend/src/components/Pipeline/FriendlyEditor/ParameterLabel.tsx) se muestran fuera de la lista desplazable mediante un portal.

| Parámetro | Comportamiento |
|---|---|
| Entero o decimal | [Knob SVG](frontend/src/components/Pipeline/FriendlyEditor/Knob.tsx) y entrada numérica. El dial tiene recorrido acotado cuando hay dos extremos y giro continuo en los demás casos. Aplica límites y pasos declarados, incluidos los impares de `blur.size`. |
| Booleano | Interruptor compartido con el resto de la interfaz. |
| Texto con `allowedValues` | Selector con las opciones del registro. |
| `alphaBlending.alpha` | El registro publica un array nativo de tres floats. Friendly genera los controles RGB a partir de las etiquetas y las cotas por elemento (0 a 1). |

El arrastre del dial captura el puntero. Shift reduce la sensibilidad y las flechas permiten ajustes por teclado. Doble clic o Home restauran el valor inicial. El botón de restablecimiento de la tarjeta aplica los valores del registro a los parámetros conocidos y conserva los adicionales.

[useCardReorder](frontend/src/components/Pipeline/FriendlyEditor/useCardReorder.ts) separa el arrastre del asa de los gestos de los diales. Calcula la posición de inserción mientras desplaza la lista cerca de sus bordes. Al soltar, mueve el paso y su identificador local en el mismo orden. Escape cancela el gesto y las flechas reordenan con el asa enfocada. Duplicar inserta una copia independiente a continuación. Los identificadores mantienen el foco y la expansión de tarjetas repetidas y quedan fuera del JSON.

### Restricciones y recompilación

Los controles consumen los límites declarados, incluidos los sugeridos en modo `flex`. El registro proporciona las funciones, los defaults y las restricciones que usa el validador de filtros. CLI y Process comprueban los pasos una vez por lote. Un filtro desconocido, un tipo incorrecto o una restricción estricta incumplida bloquean la ejecución. Las claves desconocidas de params y las cotas Flex generan advertencias. Publish aplica las mismas reglas en el servidor y rechaza claves desconocidas dentro de `params`.

En [Bayer](engine/src/filters/dithering.cpp), `levels` debe ser un entero de 1 a 8. La regla de [parameters.cpp](engine/src/registry/parameters.cpp) usa las [constantes](engine/include/filter.h) y se comprueba antes de reservar memoria, incluso si el paso procede de Advanced. La matriz final ocupa `4 × 4^levels` bytes de datos. En nivel 8 son 256 KiB y en nivel 14 sería 1 GiB, además de las matrices recursivas. El default de Bayer es 2. El centro predeterminado de threshold en modo magnitude es aproximadamente 0,72974.

[PipelineValidator](engine/src/validation/pipeline_validator.cpp) valida los pasos sin procesar imágenes. Las cotas flotantes se comparan en double antes del redondeo a float. En las convoluciones, el registro exige un stride entero positivo.

[ValidatedPipeline](engine/src/cli/pipeline_via_JSON.cpp) conserva los pasos inmutables y resuelve las funciones del registro una vez por lote. Para cada imagen, `processSingleImage()` llama a `ValidatedPipeline::apply()`. Solo esta clase puede crear un contexto validado. En ese contexto, `ctx.read()` recupera valores y defaults sin repetir las reglas de stride, tamaño de blur, niveles de Bayer, profundidad de dithering, modo de threshold ni canales de alpha. Una llamada directa a un filtro C++ usa las mismas reglas del registro al leer cada valor explícito. Las dimensiones y los buffers se comprueban durante el procesamiento.

Al cambiar el catálogo o las reglas, ejecutar `make wasm-validator` y reiniciar Fastify. Para el navegador, ejecutar `make wasm` con Emscripten activado (probado con 4.0.23). Copiar juntos `engine.js`, `engine.wasm` y `engine.data` de `build/web/` a `frontend/wasm/`. Recargar la aplicación para crear una nueva instancia. Comprobar el mismo límite en Help, en el dial y con un pipeline escrito a mano.

### Avisos temporales

`App` crea una sola cola con [useToast](frontend/src/hooks/useToast.ts) y monta [ToastStack](frontend/src/components/ui/Toast.tsx) fuera de los paneles. Las acciones reciben `showToast({ type, title, message })`. Los tipos `success`, `info`, `warning` y `error` usan los colores de la aplicación. Por ejemplo, `useEngineController` resume los duplicados de cada carga en un aviso y comunica los errores de lectura.

La cola muestra hasta tres mensajes en orden de llegada. Cada uno tiene un ID propio. [Toast.css](frontend/src/components/ui/Toast.css) controla los cinco segundos de visibilidad y pausa la animación con el puntero encima o el foco dentro. El cierre manual o el fin de la animación libera el lugar para el siguiente. La región `aria-live="polite"` permite anunciar las novedades sin tomar el foco.

Usar avisos para confirmar acciones breves cuando el resultado no sea evidente. Esperar la resolución de la operación antes de confirmar éxito. Conservar junto al campo o panel los errores que requieren corrección y mantener las confirmaciones destructivas en un diálogo.

### Identidad gráfica de los presets

[PresetCard](frontend/src/components/Modals/PresetsModal/PresetCard.tsx) pasa el ID del preset y una clase de estilo a [PresetMark](frontend/src/components/Modals/PresetsModal/PresetMark.tsx). La tarjeta define el tamaño y el redondeo. El componente genera un SVG decorativo de 56 × 56 unidades sin consultar la API, cargar el pipeline ni ejecutar WASM.

El generador combina el ID con una clave distinta por atributo para calcular la familia de curvas, el tono, la orientación, la rotación entre trazos y el número de lados. Dibuja 14 elipses, ondas o polígonos con una variación gradual de color. El mismo ID conserva el dibujo al cambiar de nombre, ordenar la lista o volver a abrirla. Dos presets pueden tener dibujos parecidos. La aplicación usa el ID para distinguirlos y el nombre para identificarlos ante el usuario.

### Del editor a la imagen procesada

1. Al iniciar, `MemfsAccessor` enumera los ejemplos precargados en `/pics`. Al cargar archivos, conserva cada `File` aceptado en el catálogo y copia sus bytes a `/pics` para el motor.
2. El editor y el botón Process comparten [pipelineError](frontend/src/components/Pipeline/pipelineValidation.ts). Validan la estructura y la combinación de pasos y formato descrita arriba. El motor resuelve los filtros durante la ejecución.
3. React guarda las opciones pendientes, pasa a `processing` y llama a `run_pipeline`. El [bridge C++](engine/wasm/wasm_bridge.cpp) escribe `/pipeline.json` y lanza [batchPipelineViaJson](engine/src/cli/pipeline_via_JSON.cpp) en otro hilo.
4. El motor valida los pasos antes de abrir la carpeta de imágenes y después comprueba los nombres de salida. Si hay errores, `onEngineError` devuelve el controlador a `idle` y muestra los problemas sin borrar los resultados anteriores.
5. El bridge espera a que `window.onEngineReady(warnings)` muestre los avisos, confirme las opciones y limpie las salidas anteriores. El motor procesa las imágenes y guarda resultados y estadísticas en `/output`.
6. Al recibir `window.onEngineFinished()`, React comprueba las salidas en MEMFS, actualiza las vistas y vuelve a `idle`. Un error posterior a la confirmación pasa a `error` y puede dejar resultados parciales.

### Vistas previas bajo demanda (etapa 1)

[ImageItem](frontend/src/types.ts) identifica cada entrada por su nombre con la extensión normalizada. Su campo `original` contiene una fuente de vista previa. El campo `processedName` indica qué resultado se espera después de validar el lote. El campo `processed` se completa solo cuando se comprueba que existe esa salida. Esta distinción permite indicar si falta un resultado o falló su lectura.

| Fuente | Qué conserva el catálogo | Qué hace el visor al seleccionarla |
|---|---|---|
| Original del usuario | El `File` del selector | Usa ese archivo directamente para PNG y JPEG. |
| Ejemplo precargado | Nombre y función `getFile()` | Lee el archivo correspondiente de `/pics`. |
| Resultado disponible | Nombre y función `getFile()` | Lee el archivo correspondiente de `/output`. |

[ImageViewer](frontend/src/components/Images/ImageViewer.tsx) llama a `useImagePreview` para cada lado de la comparación. Cada llamada conserva la URL de su propia fuente. La vista ampliada reutiliza la misma URL. Al cambiar de selección o desmontar el visor, React revoca la URL y descarta las conversiones pendientes que terminen tarde. Una nueva ejecución crea fuentes nuevas aunque se repitan los nombres de salida. Esto evita reutilizar una vista anterior al reprocesar.

**Alcance de memoria.** Con la selección estable hay hasta dos URL de vista previa activas. El motor todavía necesita todo el lote en MEMFS y JSZip arma la descarga completa. OPFS y el procesamiento individual quedan para etapas posteriores. Revocar una URL libera la referencia del visor y deja disponible el archivo para el motor y la descarga.

**Borrado.** `MemfsAccessor.deleteImage` elimina la entrada de `/pics`. Conserva las salidas y los histogramas si otra entrada comparte el nombre de salida. Para el JSON de estadísticas compara nombres sin extensión. El motor valida las colisiones de nombres de imágenes. Con `auto`, `foto.jpg` y `foto.png` todavía pueden sobrescribir el mismo `foto_stats.json` (punto 38 de [toFix.md](toFix.md)).

### Archivos PPM y vistas previas

El selector de archivos y `MemfsAccessor` comparten las extensiones de [imageFormats.ts](frontend/src/imageFormats.ts). Los PPM incluidos en el motor y los que se cargan desde el dispositivo tienen una entrada en la lista. El motor lee los bytes P6 desde MEMFS y el ZIP conserva el formato de salida solicitado.

[ppmDecoder.ts](frontend/src/ppmDecoder.ts) valida las entradas P6 antes de escribirlas en MEMFS. Al seleccionar un original o resultado PPM, `ppmPreview` usa Canvas para generar un PNG temporal de hasta 2048 píxeles en el lado mayor. El visor y la liberación de URL siguen el mismo flujo que para PNG y JPEG. El ZIP toma los archivos de salida directamente de MEMFS.

### Verificación de las vistas previas

La [prueba de navegador](frontend/tests/browser/previews.cjs) usa Chromium y el WASM de la demo. Con `npm run demo` activo en el puerto 5173, ejecutar desde la raíz en otra terminal con Playwright instalado y su Chromium disponible.

```sh
node --test frontend/tests/browser/previews.cjs
```

Se puede indicar otra URL local mediante `BATCHPIX_URL` y un ejecutable de Chromium mediante `CHROMIUM_PATH`. La prueba cuenta las URL de vista previa, comprueba la comparación y la vista ampliada, retrasa una conversión PPM, reprocesa el lote, inspecciona el ZIP y procesa 100 PNG. El conteo comprueba el ciclo de vida de las URL. Para medir la RAM total se necesita un perfil de memoria separado.

## Backend

[server.js](backend/src/server.js) configura Fastify, las cookies, los límites de solicitudes, los encabezados de aislamiento del navegador y el directorio de archivos estáticos. El [plugin de base de datos](backend/src/plugins/db.js) crea la conexión Knex, ejecuta las migraciones si están habilitadas y expone la conexión como `request.server.db`.

Las [rutas](backend/src/routes/) asignan cada método y URL a un [controlador](backend/src/controllers/). Los controladores leen la solicitud y construyen la respuesta. Para listar presets consultan directamente los [repositorios](backend/src/repos/). Para publicar o vincular identidades pasan por los [servicios](backend/src/services/), que coordinan las reglas de negocio y la persistencia.

### Sesión y perfil

El botón de acceso navega a `/api/auth/google/start`. Fastify guarda el estado y el verificador PKCE en cookies temporales y redirige el navegador a Google. Al volver al callback, el servidor comprueba el estado, intercambia el código y verifica el ID token. [resolveLoginUser](backend/src/services/auth.services.js) identifica a un usuario habitual por proveedor y `sub` de Google. Si cambia su correo, mantiene el ID local sin actualizar automáticamente el correo almacenado. Para un alta exige `email_verified === true`, normaliza el correo y crea usuario e identidad en una transacción. Si el correo ya pertenece a otra identidad, devuelve 403 sin iniciar sesión. En caso de conflicto concurrente se vuelve a consultar la identidad persistida por proveedor y `sub`.

Fastify crea una sesión de 30 días, envía su identificador en la cookie HttpOnly `session_id` y redirige a `PUBLIC_BASE_URL`. React consulta `GET /api/me` y solicita un nombre de usuario si falta. El servidor comprueba expiración y revocación al recuperar la sesión. Cerrar sesión revoca el registro y elimina la cookie.

[El plugin de autenticación](backend/src/plugins/auth.js) registra `requireAuth` como preHandler para el perfil, la edición del nombre, los presets personales, la publicación y el borrado. Valida el formato de la cookie, la expiración y la revocación. Las rutas privadas reciben `request.user.id` desde la sesión o responden 401. Cada operación debe verificar además la propiedad del recurso cuando corresponda. Community y la lectura de pipelines siguen siendo públicas.

El CI ejecuta `npm test --prefix frontend` para PPM y `npm test --prefix backend` para logs, Publish con el validador recompilado y autenticación con un servicio temporal de PostgreSQL 16. Para incluir las pruebas de sesiones, concurrencia y autoría, definir `BATCHPIX_TEST_DATABASE_URL` con una base aislada de PostgreSQL 16. Las pruebas crean y eliminan un esquema temporal y simulan Google.

### API y datos

| Método y ruta | Uso |
|---|---|
| `GET /api/health` · `GET /api/db-health` | Comprobar la API y la conexión a PostgreSQL. |
| `GET /api/auth/google/start` · `GET /api/auth/google/callback` | Iniciar y completar el acceso con Google. |
| `POST /api/auth/logout` | Cerrar sesión. |
| `GET /api/me` · `PATCH /api/me/updateUsername` | Consultar el perfil y establecer el nombre una sola vez. |
| `GET /api/communityPresets` · `GET /api/userPresets` | Listar los presets de la comunidad o los del usuario autenticado. |
| `GET /api/pipeline/:id` | Recuperar los pasos de un preset por ID. |
| `POST /api/publishPreset` | Publicar con sesión válida y nombre de usuario. Devuelve el ID creado. |
| `DELETE /api/presets/:id` | Valida el UUID y elimina el preset si el autor coincide con la sesión. Devuelve 204 al borrar, 400 por ID inválido, 401 sin sesión y 404 si no existe o es ajeno. |

El [esquema SQL](backend/src/db/sql/) vincula cada fila de `user_identities` y `sessions` con `users.id`. Cada preset tiene un autor en `presets.creator_id`, pasos en una columna JSONB y un [hash único](backend/src/utils/presetHash.js) calculado sobre el nombre y el pipeline. **My presets** filtra por autor. Los presets publicados también aparecen en **Community**.

### Cómo viaja un preset

- **Built-in.** [readBuiltIns](frontend/src/memfs/builtInPresets.ts) lee los ocho documentos de `/presets/*.json` en MEMFS y los ordena por nombre. En ambos modos la biblioteca abre esta pestaña, busca localmente y usa `localJson` para copiar o aplicar el documento completo, incluidas las opciones de salida.
- **Buscar en Community y My presets.** [PresetModal](frontend/src/components/Modals/PresetsModal/PresetModal.tsx) espera 400 ms tras editar la búsqueda y cancela solicitudes anteriores. La API recibe `q`, `sort`, `order`, `page` y `limit`. Devuelve metadatos en `items` y paginación en `pagination`. A–Z usa `sort=name&order=ASC`.
- **Aplicar o copiar un preset remoto.** [PresetCard](frontend/src/components/Modals/PresetsModal/PresetCard.tsx) pide los pasos al primer uso y conserva el JSON mientras la tarjeta está montada. La API devuelve un objeto con la clave `pipeline`. Aplicar reemplaza el texto del editor mediante `editorRef`. El usuario decide cuándo procesar. `App` pasa `showToast` por `ModalsHost` y `PresetModal` hasta la tarjeta. La confirmación identifica el preset después de escribir en el portapapeles o enviar el texto al editor. La pila mantiene su posición en la esquina inferior derecha al abrir o cerrar Presets y se muestra por encima del modal.
- **Publicar.** [PublishModal](frontend/src/components/Modals/PublishModal/PublishModal.tsx) extrae el array de pasos. El [cliente](frontend/src/api/presets.ts) lo serializa como texto JSON en el campo `pipeline` junto con `name` y `description`. El servidor obtiene el autor de la sesión. Las opciones de salida y las estadísticas del documento original quedan fuera del preset.
- **Validación en el servidor.** El [plugin de Fastify](backend/src/plugins/pipeline-validator.js) instancia el WASM de Node al registrar las rutas de presets. [validateAndCreatePreset](backend/src/services/presets.services.js) admite texto JSON de hasta 50 KiB. El bridge exige un array no vacío y limita la profundidad de anidamiento a 32. `PipelineValidator` rechaza claves desconocidas dentro de `params`. Los errores devuelven HTTP 400 antes de insertar. Las advertencias Flex se incluyen en la respuesta 201. No se ejecutan filtros sobre imágenes.
- **Eliminar.** My presets abre [DeletePresetDialog](frontend/src/components/Modals/PresetsModal/DeletePresetDialog.tsx). Al confirmar, el cliente envía solo el ID del preset. El repositorio condiciona la eliminación por `id` y `creator_id` en una sola sentencia. Ambas listas consultan la misma tabla. Tras la respuesta, la biblioteca vuelve a consultar la página conservando búsqueda y orden, y retrocede si la página dejó de existir. El editor conserva su copia del pipeline.

## Entorno local

Desde la raíz, con las dependencias del frontend instaladas, `npm run dev` inicia PostgreSQL 16 y Fastify mediante [Docker Compose](backend/docker-compose.yml) y luego arranca [Vite](frontend/vite.config.ts). El navegador accede a Vite en el puerto 5173. Vite reenvía `/api` al puerto 5500 y configura los encabezados COOP y COEP para los hilos de WASM. PostgreSQL escucha en el puerto 5432.

Compose carga los valores de desarrollo y permite sobrescribirlos con `backend/.env`. Ver [env-example](backend/env-example) para configurar Google OAuth. Sin credenciales, el acceso con Google devuelve 503. Para detener el entorno, interrumpí Vite y ejecutá `npm run dev:down`. El volumen de PostgreSQL se conserva.
