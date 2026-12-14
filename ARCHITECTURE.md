# Batchpix · Arquitectura de la aplicación React

Esta guía describe la rama `new-frontend`. El [README](README.md) cubre el motor, la demo pública y la instalación. [toFix.md](toFix.md) registra las tareas de la migración a React.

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
        UI <-->|Acciones y estado| Hook
        UI <-->|Metadatos de filtros| Bridge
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
| `make test` | Catch2 se mantiene en `external/catch2`. El ejecutable `build/imgengine_tests` lee los casos de `engine/tests/` y las imágenes de `pics/`. Escribe en `build/test_output/`, separado de los resultados históricos versionados. |
| `make wasm` | Las [reglas de Emscripten](engine/wasm/build.mk) compilan el núcleo con [wasm_bridge.cpp](engine/wasm/wasm_bridge.cpp) y precargan `assets/exportedPics` y `assets/presets`. Los artefactos quedan en `build/web/`. |
| `make dist` | Empaqueta esos mismos artefactos y la interfaz clásica de `frontend/` en `backend/dist/`. |

React carga su propia copia compilada en `frontend-new/image-processing-engine/wasm/`. Puede iniciar sin la interfaz clásica y sin un compilador. GitHub Pages conserva su flujo independiente sobre la revisión histórica fijada en [pages.yml](.github/workflows/pages.yml).

## Frontend

[main.tsx](frontend-new/image-processing-engine/src/main.tsx) espera a que [initEngine](frontend-new/image-processing-engine/src/engineInitializers/initEngine.ts) cargue el módulo de Emscripten antes de montar React. El inicializador busca la fábrica `createEngine` y resuelve los archivos del motor bajo `/wasm/`. Si la aplicación no llega a montar, conviene revisar la carga de `engine.js`, `engine.wasm` y `engine.data`.

| Componente | Responsabilidad |
|---|---|
| [App](frontend-new/image-processing-engine/src/App.tsx) | Mantiene el usuario, el estado de autenticación, la imagen seleccionada, el modal activo y la referencia al editor. |
| [useEngineController](frontend-new/image-processing-engine/src/hooks/useEngineController.ts) | Coordina el lote, el estado del motor y los callbacks. Mantiene una referencia a la lista actual de imágenes para las operaciones asíncronas. |
| [MemfsAccessor](frontend-new/image-processing-engine/src/memfs/MemfsAccessor.ts) | Encapsula el acceso a `engine.FS`, crea URL de objetos para las vistas previas y arma el ZIP con JSZip. |
| [ImagePanel](frontend-new/image-processing-engine/src/components/Images/ImagePanel.tsx) | Gestiona la selección de archivos, la descarga y la comparación del original con el resultado. |
| [PipelinePanel](frontend-new/image-processing-engine/src/components/Pipeline/PipelinePanel.tsx) | Alterna entre User friendly y Advanced, valida el documento al procesar y abre Help y Publish. |
| [ModalsHost](frontend-new/image-processing-engine/src/components/Modals/ModalsHost.tsx) | Abre la referencia de filtros, la biblioteca de presets, la publicación o la confirmación de limpieza. El alta de nombre de usuario se controla desde App. |
| [Clientes HTTP](frontend-new/image-processing-engine/src/api/) | Construyen las solicitudes de autenticación, perfil, presets y estado de los servicios. |

### Del registro C++ a los controles de React

[initFilterRegistry](engine/src/registry/init_filter_registry.cpp) registra cada función junto con su nombre, categoría, descripción y parámetros. El [bridge](engine/wasm/wasm_bridge.cpp) exporta `get_filter_registry_json()`. El adaptador [filterRegistry.ts](frontend-new/image-processing-engine/src/filterRegistry.ts) llama a `ccall`, convierte los parámetros en listas, ordena los filtros por nombre y guarda el resultado en un `WeakMap` por instancia del motor. Si la carga falla, el editor abre Advanced y permite reintentar el cambio de modo. El catálogo actual contiene 15 filtros, 5 categorías y 52 parámetros.

[HelpModal](frontend-new/image-processing-engine/src/components/Modals/HelpModal/HelpModal.tsx) permite buscar por nombre y filtrar por categoría. Muestra los tipos, valores iniciales, modos de restricción, rangos, pasos y opciones que proporciona el registro. Escape cierra la ayuda y devuelve el foco al control anterior. **Copy JSON** usa `createFilterStep`, igual que **+ Add filter**, y copia un objeto `{ filter, params }`. La biblioteca de presets copia un documento con el array `pipeline` completo.

### Un documento para dos modos

[usePipelineEditor](frontend-new/image-processing-engine/src/hooks/usePipelineEditor.ts) conserva el texto JSON. Al iniciar, un registro disponible activa **User friendly**. Un texto en blanco representa una lista vacía en esta vista. Se puede armar un lote de filtros desde cero, pero Process requiere al menos un paso.

1. **Advanced → User friendly.** El hook comprueba el array `pipeline`, el nombre de cada filtro y la forma de `params` si existe. Si falla, conserva el texto en Advanced y muestra un aviso. Un filtro desconocido sigue visible y se puede editar desde Advanced.
2. **Edición visual.** [FriendlyEditor](frontend-new/image-processing-engine/src/components/Pipeline/FriendlyEditor/FriendlyEditor.tsx) recibe los pasos y el catálogo. Cuando falta un parámetro conocido, muestra su valor de registro. Al editar, reemplaza el dato correspondiente y serializa el documento con dos espacios de sangría. Conserva los campos adicionales del paso y del documento, incluidos `statistics`, `output_suffix` y `output_extension`.
3. **User friendly → Advanced.** [PipelineEditor](frontend-new/image-processing-engine/src/components/Pipeline/PipelineEditor.tsx) monta CodeMirror con el texto vigente. Alternar sin editar conserva el formato. El historial de deshacer de CodeMirror se reinicia al desmontar el componente.
4. **Presets.** `editorRef.getValue()` devuelve el documento actual. `setValue()` reemplaza el documento y vuelve a comprobar si se puede representar visualmente. El cambio de revisión vuelve a montar las tarjetas para que un preset nuevo tenga su propio estado de interfaz.

### Parámetros y tarjetas

[ParameterControl](frontend-new/image-processing-engine/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx) decide el control según los metadatos y el valor recibido. Los tooltips de [ParameterLabel](frontend-new/image-processing-engine/src/components/Pipeline/FriendlyEditor/ParameterLabel.tsx) se muestran fuera de la lista desplazable mediante un portal.

| Parámetro | Comportamiento |
|---|---|
| Entero o decimal | [Knob SVG](frontend-new/image-processing-engine/src/components/Pipeline/FriendlyEditor/Knob.tsx) y entrada numérica. El dial tiene recorrido acotado cuando hay dos extremos y giro continuo en los demás casos. Aplica límites y pasos declarados, incluidos los impares de `blur.size`. |
| Booleano | Interruptor compartido con el resto de la interfaz. |
| Texto con `allowedValues` | Selector con las opciones del registro. |
| `alphaBlending.alpha` | El registro codifica el valor inicial como texto. `createFilterStep` lo convierte en un array RGB para el motor. Los tres canales tienen controles independientes entre 0 y 1. |

El arrastre del dial captura el puntero. Shift reduce la sensibilidad y las flechas permiten ajustes por teclado. Doble clic o Home restauran el valor inicial. El botón de restablecimiento de la tarjeta aplica los valores del registro a los parámetros conocidos y conserva los adicionales.

[useCardReorder](frontend-new/image-processing-engine/src/components/Pipeline/FriendlyEditor/useCardReorder.ts) separa el arrastre del asa de los gestos de los diales. Calcula la posición de inserción mientras desplaza la lista cerca de sus bordes. Al soltar, mueve el paso y su identificador local en el mismo orden. Escape cancela el gesto y las flechas reordenan con el asa enfocada. Duplicar inserta una copia independiente a continuación. Los identificadores mantienen el foco y la expansión de tarjetas repetidas y quedan fuera del JSON.

### Restricciones y recompilación

Los controles consumen los límites declarados, incluidos los sugeridos en modo `flex`. El ejecutor busca la función por nombre y le entrega el paso JSON. La validación general de restricciones en ejecución sigue pendiente.

En [Bayer](engine/src/filters/dithering.cpp), `levels` debe ser un entero de 1 a 8. El registro y el filtro comparten las [constantes](engine/include/filter.h). El filtro comprueba el valor antes de reservar memoria, incluso si procede de Advanced. La matriz final ocupa `4 × 4^levels` bytes de datos. En nivel 8 son 256 KiB y en nivel 14 sería 1 GiB, además de las matrices recursivas. El registro propone 4 para pasos nuevos y el motor conserva 2 al omitir el parámetro.

Al cambiar C++ en `new-frontend`, ejecutar `make wasm` con Emscripten activado (probado con 4.0.23). Copiar juntos `engine.js`, `engine.wasm` y `engine.data` de `build/web/` a `frontend-new/image-processing-engine/wasm/`. Recargar la aplicación para crear una nueva instancia. Comprobar el mismo límite en Help, en el dial y con un pipeline escrito a mano.

### Avisos temporales

`App` crea una sola cola con [useToast](frontend-new/image-processing-engine/src/hooks/useToast.ts) y monta [ToastStack](frontend-new/image-processing-engine/src/components/ui/Toast.tsx) fuera de los paneles. Las acciones reciben `showToast({ type, title, message })`. Los tipos `success`, `info`, `warning` y `error` usan los colores de la aplicación. Por ejemplo, `useEngineController` resume los duplicados de cada carga en un aviso y comunica los errores de lectura.

La cola muestra hasta tres mensajes en orden de llegada. Cada uno tiene un ID propio. [Toast.css](frontend-new/image-processing-engine/src/components/ui/Toast.css) controla los cinco segundos de visibilidad y pausa la animación con el puntero encima o el foco dentro. El cierre manual o el fin de la animación libera el lugar para el siguiente. La región `aria-live="polite"` permite anunciar las novedades sin tomar el foco.

Usar avisos para confirmar acciones breves cuando el resultado no sea evidente. Esperar la resolución de la operación antes de confirmar éxito. Conservar junto al campo o panel los errores que requieren corrección y mantener las confirmaciones destructivas en un diálogo.

### Identidad gráfica de los presets

[PresetCard](frontend-new/image-processing-engine/src/components/Modals/PresetsModal/PresetCard.tsx) pasa el ID del preset y una clase de estilo a [PresetMark](frontend-new/image-processing-engine/src/components/Modals/PresetsModal/PresetMark.tsx). La tarjeta define el tamaño y el redondeo. El componente genera un SVG decorativo de 56 × 56 unidades sin consultar la API, cargar el pipeline ni ejecutar WASM.

El generador combina el ID con una clave distinta por atributo para calcular la familia de curvas, el tono, la orientación, la rotación entre trazos y el número de lados. Dibuja 14 elipses, ondas o polígonos con una variación gradual de color. El mismo ID conserva el dibujo al cambiar de nombre, ordenar la lista o volver a abrirla. Dos presets pueden tener dibujos parecidos. La aplicación usa el ID para distinguirlos y el nombre para identificarlos ante el usuario.

### Del editor a la imagen procesada

1. El usuario carga imágenes. `MemfsAccessor` escribe los bytes en `/pics` y crea vistas previas para PNG y JPEG. Al iniciar también lee los ejemplos que ya están en MEMFS.
2. El editor y el botón Process comparten [pipelineError](frontend-new/image-processing-engine/src/components/Pipeline/pipelineValidation.ts). Verifican que el JSON sea un objeto con un array `pipeline` no vacío. El motor resuelve los filtros durante la ejecución.
3. El controlador pasa a `processing` y llama a `run_pipeline` directamente o mediante `cwrap`. El [bridge C++](engine/wasm/wasm_bridge.cpp) escribe `/pipeline.json` y lanza [batchPipelineViaJson](engine/src/cli/pipeline_via_JSON.cpp) en otro hilo. Que vuelva la llamada inicial solo indica que se despachó el trabajo.
4. El motor lee las imágenes y el JSON, escribe en `/output` y guarda las estadísticas solicitadas en `/output/stats`. El bridge usa `MAIN_THREAD_EM_ASM` para invocar `window.onEngineFinished()` o `window.onEngineError(message)` en el hilo principal.
5. Al recibir el aviso de éxito, React comprueba las salidas en MEMFS, actualiza las vistas y vuelve a `idle`. El callback no transporta píxeles. Ante un error, el controlador guarda el mensaje y pasa a `error`.

**Ciclo de vida.** El estado de React, las URL de objetos y los archivos de MEMFS son recursos distintos. Revocar una URL libera la referencia del navegador, pero el archivo sigue en MEMFS. Las imágenes nuevas parten con `processedPath` en `null`. Al ejecutar un pipeline, el controlador asigna a sus entradas las rutas calculadas a partir del sufijo y la extensión. Al quitar una imagen, `MemfsAccessor.deleteImage` elimina el original en memoria y revoca sus URL. Las salidas y los histogramas se conservan si otra entrada comparte la misma ruta de salida. Para el JSON de estadísticas se compara la ruta sin extensión, como hace el motor. Si dos entradas generan la misma ruta, el motor solo guarda un archivo en ella.

### Archivos PPM y vistas previas

El selector de archivos y `MemfsAccessor` comparten las extensiones de [imageFormats.ts](frontend-new/image-processing-engine/src/imageFormats.ts). Los PPM incluidos en el motor y los que se cargan desde el dispositivo tienen una entrada en la lista. El motor lee los bytes P6 desde MEMFS y el ZIP conserva el formato de salida solicitado.

Para PPM, `previewURL` devuelve `null` sin crear un Blob. Al terminar el lote, `hasProcessedFile` indica si existe el archivo de salida, independientemente de la URL de vista previa. [ImageViewer](frontend-new/image-processing-engine/src/components/Images/ImageViewer.tsx) comprueba el formato de cada lado por separado. [ImageSlot](frontend-new/image-processing-engine/src/components/Images/ImageSlot.tsx) explica que el original PPM se procesa y, si la salida PPM existe, indica que se puede descargar. Con `"output_extension": "png"` se ve el resultado aunque el original sea PPM. La vista directa de P6 y la validación de archivos inválidos siguen pendientes en [el punto 14](toFix.md).

## Backend

[server.js](backend/src/server.js) configura Fastify, las cookies, los límites de solicitudes, los encabezados de aislamiento del navegador y el directorio de archivos estáticos. El [plugin de base de datos](backend/src/plugins/db.js) crea la conexión Knex, ejecuta las migraciones si están habilitadas y expone la conexión como `request.server.db`.

Las [rutas](backend/src/routes/) asignan cada método y URL a un [controlador](backend/src/controllers/). Los controladores leen la solicitud y construyen la respuesta. Para listar presets consultan directamente los [repositorios](backend/src/repos/). Para publicar o vincular identidades pasan por los [servicios](backend/src/services/), que coordinan las reglas de negocio y la persistencia.

### Sesión y perfil

El botón de acceso navega a `/api/auth/google/start`. Fastify guarda el estado y el verificador PKCE en cookies temporales y redirige el navegador a Google. Al volver al callback, el servidor comprueba el estado, intercambia el código y verifica el ID token. [resolveLoginUser](backend/src/services/auth.services.js) identifica a un usuario habitual por proveedor y `sub` de Google. Si cambia su correo, mantiene el ID local sin actualizar automáticamente el correo almacenado. Para un alta exige `email_verified === true`, normaliza el correo y crea usuario e identidad en una transacción. Si el correo ya pertenece a otra identidad, devuelve 403 sin iniciar sesión. En caso de conflicto concurrente se vuelve a consultar la identidad persistida por proveedor y `sub`.

Fastify crea una sesión de 30 días, envía su identificador en la cookie HttpOnly `session_id` y redirige a `PUBLIC_BASE_URL`. React consulta `GET /api/me` y solicita un nombre de usuario si falta. El servidor comprueba expiración y revocación al recuperar la sesión. Cerrar sesión revoca el registro y elimina la cookie.

[El plugin de autenticación](backend/src/plugins/auth.js) registra `requireAuth` como preHandler para el perfil, la edición del nombre, los presets personales, la publicación y el borrado. Valida el formato de la cookie, la expiración y la revocación. Las rutas privadas reciben `request.user.id` desde la sesión o responden 401. Cada operación debe verificar además la propiedad del recurso cuando corresponda. Community y la lectura de pipelines siguen siendo públicas.

Desde `backend`, `npm test` comprueba los logs con proveedores simulados. Para incluir las pruebas de sesiones, concurrencia y autoría, definir `BATCHPIX_TEST_DATABASE_URL` con una base aislada de PostgreSQL 16. Las pruebas crean y eliminan un esquema temporal y simulan Google.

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

- **Buscar.** [PresetModal](frontend-new/image-processing-engine/src/components/Modals/PresetsModal/PresetModal.tsx) espera 400 ms tras editar la búsqueda y cancela solicitudes anteriores. La API recibe `q`, `sort`, `order`, `page` y `limit`. Devuelve metadatos en `items` y paginación en `pagination`. A–Z usa `sort=name&order=ASC`.
- **Aplicar o copiar.** [PresetCard](frontend-new/image-processing-engine/src/components/Modals/PresetsModal/PresetCard.tsx) pide los pasos al primer uso y conserva el JSON mientras la tarjeta está montada. La API devuelve un objeto con la clave `pipeline`. Aplicar reemplaza el texto del editor mediante `editorRef`. El usuario decide cuándo procesar. `App` pasa `showToast` por `ModalsHost` y `PresetModal` hasta la tarjeta. La confirmación identifica el preset después de escribir en el portapapeles o enviar el texto al editor. La pila mantiene su posición en la esquina inferior derecha al abrir o cerrar Presets y se muestra por encima del modal.
- **Publicar.** [PublishModal](frontend-new/image-processing-engine/src/components/Modals/PublishModal/PublishModal.tsx) extrae el array de pasos. El [cliente](frontend-new/image-processing-engine/src/api/presets.ts) lo serializa como texto JSON en el campo `pipeline` junto con `name` y `description`. El servidor obtiene el autor de la sesión. Las opciones de salida y las estadísticas del documento original quedan fuera del preset.
- **Eliminar.** My presets abre [DeletePresetDialog](frontend-new/image-processing-engine/src/components/Modals/PresetsModal/DeletePresetDialog.tsx). Al confirmar, el cliente envía solo el ID del preset. El repositorio condiciona la eliminación por `id` y `creator_id` en una sola sentencia. Ambas listas consultan la misma tabla. Tras la respuesta, la biblioteca vuelve a consultar la página conservando búsqueda y orden, y retrocede si la página dejó de existir. El editor conserva su copia del pipeline.

## Entorno local

Desde la raíz, con las dependencias del frontend instaladas, `npm run dev` inicia PostgreSQL 16 y Fastify mediante [Docker Compose](backend/docker-compose.yml) y luego arranca [Vite](frontend-new/image-processing-engine/vite.config.ts). El navegador accede a Vite en el puerto 5173. Vite reenvía `/api` al puerto 5500 y configura los encabezados COOP y COEP para los hilos de WASM. PostgreSQL escucha en el puerto 5432.

Compose carga los valores de desarrollo y permite sobrescribirlos con `backend/.env`. Ver [env-example](backend/env-example) para configurar Google OAuth. Sin credenciales, el acceso con Google devuelve 503. Para detener el entorno, interrumpí Vite y ejecutá `npm run dev:down`. El volumen de PostgreSQL se conserva.
