# Batchpix · Arquitectura de la aplicación React

Esta guía describe la aplicación React y el motor de Batchpix. El [README](README.md) cubre el motor, la demo pública y la instalación. [toFix.md](toFix.md) registra las tareas de la migración a React.

**Las imágenes se procesan en el navegador.** El navegador ejecuta el motor C++ compilado a WebAssembly y combina MEMFS con almacenamiento privado local (OPFS) o una carpeta elegida por el usuario. Fastify gestiona cuentas, sesiones y presets. Al compartir un preset se publica la secuencia de filtros. Cada usuario la aplica a sus propias imágenes.

## Mapa del sistema

```mermaid
flowchart TB
    subgraph Browser["Navegador"]
        UI["App"]
        Hook["useEngineController"]
        Bridge["wasm_bridge.cpp"]
        Engine["processSingleImage"]
        FS[("MEMFS")]
        Upload["Archivos seleccionados"] -->|uploadFiles| Hook
        Local["Carpeta local"] -->|readFolder| Hook
        Hook -->|Lista de imágenes| Scheduler["BatchScheduler.ts"]
        Files["Original de la imagen"] --> Preview["useImagePreview"]
        FS -->|Resultados del lote subido| Storage["OutputStorage"]
        Storage --> OPFS[("OPFS")]
        OPFS -->|Resultado seleccionado| Preview
        FS -->|Resultados del lote en carpeta| FolderResults["FolderResults"]
        FolderResults -->|Escribe archivos| Disk["Carpeta de salida"]
        FolderResults -->|Referencia al resultado| Preview
        Preview -->|URL temporal| Viewer["ImageViewer"] --> UI
        UI <-->|Acciones y estado| Hook
        UI <-->|Filtros y formatos de salida| Bridge
        Scheduler <-->|Pipeline e imagen activa| Bridge
        Bridge <-->|Una imagen por llamada| Engine
        Scheduler <-->|MemfsAccessor| FS
        Hook -->|Download| Zip["useExport"]
        Storage -->|Rutas y referencias| Zip
        OPFS -->|Lectura por bloques| Zip
        Hook -->|Selección y progreso| Scheduler
        Engine -->|Aplica filtros| Pipeline["Pipeline"]
        Engine <-->|Lee entradas y escribe resultados| FS
    end
    Zip -->|zipExporter| Archive["Archivo ZIP"]
    Zip -->|folderExporter| Folder["Carpeta elegida"]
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
| `make build` | El [CMake de la raíz](CMakeLists.txt) delega en [engine/CMakeLists.txt](engine/CMakeLists.txt). La biblioteca reúne `engine/src/`. Los archivos de `engine/cli/` aportan la interfaz de `build/imgengine`. |
| `make test` | Catch2 se mantiene en `external/catch2`. El ejecutable `build/imgengine_tests` lee los casos de `engine/tests/` y las imágenes de `pics/`. Cada [prueba de identidad](engine/tests/README.md) escribe en su propia carpeta bajo `build/test_output/`. |
| `make wasm` | Las [reglas de Emscripten](engine/wasm/build.mk) compilan el núcleo con [wasm_bridge.cpp](engine/wasm/wasm_bridge.cpp) y precargan `assets/presets`. Los artefactos quedan en `build/web/`. |
| `make wasm-validator` | Compila [validator_bridge.cpp](engine/wasm/validator_bridge.cpp) y el registro para Node en `backend/src/wasm/`. |
| `make dist` | Recompila los dos módulos WASM y empaqueta la aplicación React completa en `backend/dist/`. |

React carga su propia copia compilada en `frontend/wasm/`. Puede iniciar sin un compilador. En `main`, [CI](.github/workflows/compile-test-deploy.yml) recompila WASM, copia los tres archivos a `frontend/wasm/` y genera ambas versiones de React. Después de superar las pruebas y la compilación, [Pages](.github/workflows/pages.yml) publica solo `frontend/dist-demo/`.

### Organización del motor

Las declaraciones públicas están en `engine/include/` y las implementaciones en `engine/src/`. Los templates se definen junto a sus headers. Las bibliotecas externas JSON y STB viven en [third_party](engine/third_party/).

| Responsabilidad | Dónde empezar |
|---|---|
| Representar y acceder a píxeles | [core](engine/include/core/) define imágenes, canales y operaciones de borde. [io](engine/src/io/) lee y escribe los archivos. |
| Distribuir trabajo | [parallelForRows](engine/include/execution/parallel_for_rows.hpp) divide filas para las operaciones que admiten paralelismo. |
| Implementar un efecto | [filters](engine/src/filters/) agrupa las funciones por finalidad visual. Las [operaciones](engine/src/filters/operations/) reutilizan recorridos y kernels entre familias. |
| Publicar un filtro | [initFilterRegistry](engine/src/registry/init_filter_registry.cpp) llama explícitamente a cada [familia](engine/src/registry/registrations/). Cada descriptor elige la categoría de Friendly y Help independientemente del directorio. |
| Procesar archivos | La [CLI](engine/cli/) delega el lote a [batch.cpp](engine/src/pipeline/batch.cpp). El navegador organiza su propio lote en JavaScript. Ambos usan [processSingleImage](engine/src/pipeline/process_single_image.cpp). |

El build web excluye el recorrido de directorios de `batch.cpp`. El validador de Node compila las definiciones de parámetros y registros con `BATCHPIX_VALIDATOR_ONLY`. Al crear una familia, agregar la llamada al inicializador y verificar ambas compilaciones. Las reglas de [build.mk](engine/wasm/build.mk) incluyen automáticamente los archivos `.cpp` de `parameters/` y `registrations/`.

### Cómo se integra un filtro

La [guía de filtros](docs/filters/README.md) describe el comportamiento visible. Para modificar el motor conviene distinguir tres decisiones.

1. **Contrato de ejecución.** [BasicFilter](engine/include/filters/basic_filter.hpp) recibe una imagen fuente de solo lectura, un destino y un contexto. [Pipeline](engine/src/pipeline/pipeline.cpp) valida el documento y resuelve los identificadores a funciones al construirse. Al ejecutar un archivo, crea un destino vacío por paso y lo intercambia con la imagen actual al terminar. El filtro debe dimensionar y escribir todo el destino.
2. **Parámetros y registro.** [FilterParameter<T>](engine/include/registry/filter_parameter.hpp) define entradas tipadas. [parameters/](engine/src/registry/parameters/) reúne descripciones, valores iniciales y restricciones. [makeDescriptor<Function>](engine/src/registry/registrations/registration.hpp) vincula la función con el ID JSON, nombre visible, descripción, categoría y parámetros. La implementación consulta los valores mediante `ctx.read`. El validador de Node emplea los mismos descriptores con una función de ejecución deshabilitada.
3. **Algoritmo.** La categoría organiza Friendly y Help. El autor elige cómo recorrer los píxeles dentro de la función.

| Patrón | Implementación actual | Cómo extenderlo |
|---|---|---|
| Un resultado RGB por píxel | [applyPixelTransform](engine/include/filters/operations/point_transform.hpp) dimensiona el destino y recorre bloques contiguos por hilo. | Pasar una función de un píxel RGB a otro. El pipeline gestiona la transparencia. |
| Un resultado independiente por coordenada | [applyCoordinateTransform](engine/include/filters/operations/point_transform.hpp) recorre filas en paralelo y requiere dimensiones iguales. | Dimensionar el destino con `resizeToMatchSrc`. Sirve para aplicar una viñeta o leer canales de distintas coordenadas. Evitar escrituras simultáneas sobre el mismo píxel. |
| Suma ponderada de vecinos | [applyConvolution](engine/src/filters/operations/convolution.cpp) recibe un `Kernel` cuadrado de lado impar y una configuración. | Construir los pesos, por ejemplo gaussianos. Registrar solo los controles que realmente usa el algoritmo. |
| Pasos internos | [Sobel](engine/src/filters/edges/sobel.cpp) calcula dos imágenes y combina sus gradientes. | Unsharp Mask puede combinar una copia suavizada con la fuente. Presupuestar los buffers auxiliares y comprobar las dimensiones. |
| Recorrido específico | [Floyd-Steinberg](engine/include/filters/operations/dithering.hpp) propaga errores a píxeles posteriores. | Atkinson también necesita respetar dependencias entre vecinos. Una mediana necesita seleccionar el valor central de una ventana, en lugar de sumar pesos. |

**Cuándo revisar la interfaz.** Una función con lógica propia puede usar el mismo contrato. Un tipo de dato nuevo, como una paleta de longitud variable, requiere evaluar el parámetro, la validación, la serialización y el control visual. Para acceder a resultados intermedios arbitrarios habría que revisar el contexto y la retención de imágenes. Los pasos actuales solo reciben la imagen actual y la original.

[Gaussian Blur](engine/src/filters/blur/gaussian_blur.cpp) normaliza un vector y usa `Kernel::outerProduct` para construir la matriz. La convolución reconoce su separabilidad por construcción, incluso cuando algunos pesos son demasiado pequeños para detectar el rango numéricamente. Mantiene el umbral de dos pasadas para lados mayores que 5 y respeta `splitKernelEnabled`.

[Saturation](engine/src/filters/color/saturation.cpp), [Gamma](engine/src/filters/color/gamma.cpp), [White Balance](engine/src/filters/color/white_balance.cpp), [Sepia](engine/src/filters/color/sepia.cpp) y [Duotone](engine/src/filters/artistic/duotone.cpp) usan `applyPixelTransform`. [Threshold](engine/src/filters/color/threshold.cpp) conserva el recorrido de `dithering::compose`, que reutiliza resultados para píxeles contiguos idénticos cuando corresponde. En la [medición nativa](benchmarks/point-transforms/README.md) ese recorrido fue más rápido incluso sin tramado.

White Balance multiplica RGB por potencias de 2 con exponentes `temperature + tint/2`, `−tint` y `−temperature + tint/2`. [Pixelate](engine/src/filters/artistic/pixelate.cpp) distribuye filas de bloques con `parallelForRows`. Cada worker calcula y escribe sus propios bloques completos o parciales.

[Unsharp Mask](engine/src/filters/sharpen/unsharp_mask.cpp) y [Bloom](engine/src/filters/artistic/bloom.cpp) comparten el [kernel gaussiano](engine/src/filters/operations/gaussian.cpp) con Gaussian Blur. Ambos mantienen las dimensiones. La convolución recorre los coeficientes distintos de cero en orden de filas, lo que evita recorrer toda la matriz por píxel para un trazo de Motion Blur. Median usa el mismo acceso a bordes y reserva tres vectores por worker para seleccionar las medianas con `nth_element`.

[Las estrategias](engine/src/filters/operations/dithering.cpp) definen la matriz de Bayer y los pesos de Atkinson y Floyd-Steinberg. Film Grain usa por defecto la semilla fija 1. Con 0 elige otra en cada ejecución. Genera ruido a partir de la semilla, la posición y el canal, independientemente del orden de los workers. Vignette y Chromatic Aberration usan el mismo [centro normalizado](engine/include/filters/operations/radial.hpp). Duotone interpreta los arrays RGB como colores lineales.

Antes de publicar un filtro, seguir la [lista de integración](engine/src/registry/REGISTRY.md#adding-a-filter), comprobar valores omitidos y explícitos, entradas límite, resultados de referencia y memoria de trabajo. Actualizar la guía y reconstruir ambos módulos WASM.

### Análisis de imágenes

El [esquema de estadísticas](engine/schemas/analysis.schema.json) define el objeto opcional `statistics`. Friendly lee sus controles directamente. CMake y `make wasm` ejecutan el [generador](engine/tools/analysis_schema.py) con Python 3 para crear `analysis/channels.hpp` en el directorio de compilación. La CLI usa los mismos nombres y descripciones en `--histograms`.

[Pipeline](engine/src/pipeline/pipeline.cpp) comprueba las claves y los booleanos una vez por lote y construye una configuración tipada. El generador verifica que los canales de las métricas coincidan con los histogramas y extrae los percentiles predeterminados. Para añadir otro tipo de opción hay que extender el generador y la lectura de configuración.

[analysis::analyze](engine/src/analysis/analysis.cpp) recibe una imagen y devuelve los conteos de los canales solicitados. Convierte cada píxel a 8 bits durante el recorrido y acumula 256 intervalos por canal. El cálculo usa la unión de los canales solicitados para gráficos y métricas. [describe](engine/src/analysis/descriptive.cpp) obtiene el resumen de los 256 intervalos sin recorrer otra vez la imagen. El módulo se compila dentro de `imgengine_core` y solo depende de los tipos básicos de imagen, los canales generados y la biblioteca estándar. [exportAnalysis](engine/src/io/analysis_export.cpp) escribe el JSON. Solo la CLI genera los PNG de histogramas. Si se omite `statistics`, se salta el análisis. Si se incluye sin canales activos, se conserva el JSON vacío.

[AnalysisPanel](frontend/src/features/analysis/AnalysisPanel.tsx) lee el JSON cuando se abre para la imagen procesada seleccionada. El lote guarda referencias a los archivos y conserva el nombre real del JSON en Local folder, incluso si se renombró por un conflicto. El visor descarta lecturas de selecciones anteriores, dibuja los 256 intervalos en SVG y muestra las métricas si se solicitaron. Las vistas temporales carecen de estadísticas.

## Frontend

### Arranque y compatibilidad del navegador

[compatibility.ts](frontend/src/compatibility.ts) exporta `capabilities`, un objeto compartido por los módulos del frontend. Las capacidades críticas se evalúan al cargar la página. Las opcionales se consultan al usar la función correspondiente.

| Requisito | Indicadores | Uso |
|---|---|---|
| Contexto seguro y aislamiento entre orígenes | `secure`, `isolated` | Acceso a las API restringidas y a la memoria compartida. |
| Motor multihilo | `wasm`, `sharedMemory`, `workers` | Ejecución de WebAssembly en workers. La prueba de memoria crea una página compartida y comprueba que su búfer sea un `SharedArrayBuffer`. |
| Almacenamiento del lote | `storage`, `locks`, `sessionIds` | Escritura en OPFS, protección entre pestañas mediante Web Locks e identificación de sesiones con `crypto.randomUUID()`. |
| Exportación a carpeta (opcional) | `folderExport` | Disponibilidad de `showDirectoryPicker` al abrir Download. |
| Exportación ZIP (opcional) | `zipExport` | Disponibilidad de `showSaveFilePicker` al abrir Download. |

[main.tsx](frontend/src/main.tsx) comprueba primero el aislamiento. Si falta en la demo y ningún service worker controla la página, intenta registrar [coi-serviceworker.js](frontend/public/coi-serviceworker.js) y recargarla cuando esté listo. Así puede habilitar los hilos en GitHub Pages.

A continuación, `startupIssues()` reúne los errores críticos. Si las comprobaciones iniciales pasan, crea un [espacio de trabajo](frontend/src/storage/workspace.ts) temporal, escribe un archivo de prueba y libera la sesión en un bloque `finally`. Esta prueba detecta restricciones de escritura aunque la API exista. El procesamiento sigue manejando los errores de acceso y cuota que puedan surgir durante un lote.

Si hay errores críticos, [StartupError](frontend/src/components/StartupError.tsx) ocupa la pantalla y muestra los motivos y las acciones sugeridas. El arranque se detiene antes de solicitar el motor. **Try again** recarga la página y repite las comprobaciones.

Si el navegador supera la verificación, [initEngine](frontend/src/engineInitializers/initEngine.ts) carga el módulo de Emscripten antes de montar `App`. Los errores de inicialización también aparecen en `StartupError`. El inicializador busca la fábrica `createEngine` y resuelve los archivos del motor en `wasm/` desde la URL base de Vite. En producción, el plugin `batchpix-wasm` de [Vite](frontend/vite.config.ts) incluye los tres archivos en `frontend/dist/wasm/`. Los hilos reciben la URL de `wasm/engine.js` mediante `mainScriptUrlOrBlob`. Si la aplicación no llega a montar, conviene revisar la carga de `engine.js`, `engine.wasm` y `engine.data`.

| Componente | Responsabilidad |
|---|---|
| [App](frontend/src/App.tsx) | Mantiene el usuario, el estado de autenticación, la imagen seleccionada, el modal activo y la referencia al editor. |
| [useEngineController](frontend/src/hooks/useEngineController.ts) | Mantiene el catálogo, permite cancelar la ejecución y restaura el lote anterior si algo falla. |
| [runBatch](frontend/src/engine/BatchScheduler.ts) | Crea la pipeline en WASM, recorre la selección en orden y espera la escritura de cada resultado antes de cargar el siguiente. |
| [runPreview](frontend/src/engine/PreviewScheduler.ts) | Procesa una imagen sin estadísticas en una sesión privada de OPFS. Comparte la ejecución de WASM con el lote y rechaza el uso simultáneo del mismo motor. [usePreviewController](frontend/src/hooks/usePreviewController.ts) descarta el resultado al cambiar de original, cerrar la vista temporal, iniciar Process o desmontar la aplicación. El visor conserva la salida definitiva y la vuelve a mostrar tras el descarte. |
| [MemfsAccessor](frontend/src/memfs/MemfsAccessor.ts) | Encapsula el acceso a `engine.FS` y entrega las salidas temporales una por una. |
| [OutputStorage](frontend/src/storage/OutputStorage.ts) | Escribe archivos privados, conserva sus identificadores, elimina resultados y expone rutas y referencias para exportar. |
| [workspace](frontend/src/storage/workspace.ts) | Crea carpetas de sesión en OPFS y protege las sesiones activas de otras pestañas mediante Web Locks. |
| [useImagePreview](frontend/src/hooks/useImagePreview.ts) | Resuelve la fuente seleccionada, convierte PPM, PGM y TGA y administra la URL temporal de cada vista. |
| [ImagePanel](frontend/src/components/Images/ImagePanel.tsx) | Gestiona la selección de archivos, la descarga y la comparación del original con el resultado. |
| [PipelinePanel](frontend/src/components/Pipeline/PipelinePanel.tsx) | Alterna entre User friendly y Advanced, valida el documento al procesar y abre Help y Publish. |
| [ModalsHost](frontend/src/components/Modals/ModalsHost.tsx) | Abre la referencia de filtros, la biblioteca de presets, la publicación o la confirmación de limpieza. El alta de nombre de usuario se controla desde App. |
| [Clientes HTTP](frontend/src/api/) | Construyen las solicitudes de autenticación, perfil, presets y estado de los servicios. |

[config.ts](frontend/src/config.ts) distingue dos modos. La demo (`npm run demo`, compilada en `frontend/dist-demo/`) procesa imágenes y carga presets locales sin consultar la API. La aplicación completa añade autenticación, presets remotos y publicación. Solo en este modo se consulta el estado de Fastify y PostgreSQL al iniciar.

### Del registro C++ a los controles de React

La [guía del registro](engine/src/registry/REGISTRY.md) detalla el rol de cada clase, la lectura de parámetros, la validación y los pasos para agregar filtros.

[initFilterRegistry](engine/src/registry/init_filter_registry.cpp) registra cada función junto con su nombre, categoría, descripción y parámetros. El [bridge](engine/wasm/wasm_bridge.cpp) exporta `get_filter_registry_json()`. El adaptador [filterRegistry.ts](frontend/src/filterRegistry.ts) llama a `ccall`, convierte los parámetros en listas, ordena los filtros por nombre visible y guarda el resultado en un `WeakMap` por instancia del motor. Si la carga falla, el editor abre Advanced y permite reintentar el cambio de modo. El catálogo actual contiene 28 filtros, 6 categorías y 99 parámetros de primer nivel más los controles anidados.

[ParameterGroup](engine/include/registry/parameter_group.hpp) reúne las definiciones de campos que comparten los filtros, los grupos y las opciones de un selector. `addSection` agrupa visualmente campos planos. `GroupParameter` ocupa una clave propia en el JSON y `SelectorParameter` guarda solo la opción activa con su `type` y sus `params`. El motor rechaza claves ajenas dentro de ambos objetos. [ParameterFields](frontend/src/components/Pipeline/FriendlyEditor/ParameterFields.tsx) renderiza estos controles recursivamente. Los valores temporales de opciones inactivas permanecen en la tarjeta mientras se edita en Friendly.

Los parámetros de longitud variable usan `std::vector<T>` y publican `minLength` y un `maxLength` opcional. Friendly recibe `palette` o `gradientEditor` como sugerencia de presentación. Las [paletas de ejemplo](frontend/src/components/Pipeline/FriendlyEditor/controls/palettes.json) solo se usan para inicializar controles. El JSON contiene todos los colores RGB lineales y las posiciones. El descriptor puede preparar una función por paso después de validar la receta. Gradient Map y Palette Mapping conservan sus datos preparados durante todo el lote.

[HelpModal](frontend/src/components/Modals/HelpModal/HelpModal.tsx) permite buscar por nombre visible o identificador JSON y filtrar por categoría. Friendly y Help usan los campos `displayName`, `category` y `categoryOrder` del registro. La clave original del filtro se conserva al copiar, guardar o ejecutar la pipeline. Muestra los tipos, valores iniciales, modos de restricción, rangos, pasos y opciones que proporciona el registro. Escape cierra la ayuda y devuelve el foco al control anterior. **Copy JSON** usa `createFilterStep`, igual que **+ Add filter**, y copia un objeto `{ filter, params }`. La biblioteca de presets copia un documento con el array `pipeline` completo.

### Un documento para dos modos

**Friendly es la interfaz principal.** Priorizamos que cualquier persona pueda descubrir filtros, combinarlos y ajustar sus parámetros sin conocer el esquema JSON. Al ampliar el catálogo, los controles y la ayuda deben aprovechar los metadatos del registro para que el editor y el motor compartan las mismas reglas.

**JSON (Advanced) permite inspeccionar y editar el mismo documento.** Sirve para entender cómo se representa cada paso, copiar la pipeline para la CLI y hacer ajustes manuales. Al revisar qué se comparte, conviene distinguir el documento completo de los pasos que publica un preset. Publish extrae únicamente el array `pipeline` y deja fuera las opciones de salida y las estadísticas. Las mejoras específicas de CodeMirror tienen menor prioridad que la edición visual y la conservación del documento al alternar modos.

[usePipelineEditor](frontend/src/hooks/usePipelineEditor.ts) conserva el texto JSON. Al iniciar, un registro disponible activa **User friendly**. Un texto en blanco representa una lista vacía en esta vista. Elegir un formato de salida desde ese estado crea un documento con `pipeline: []` y permite convertir sin agregar filtros.

1. **Advanced → User friendly.** El hook comprueba el array `pipeline`, el nombre de cada filtro y la forma de `params` si existe. Si falla, conserva el texto en Advanced y muestra un aviso. Un filtro desconocido sigue visible y se puede editar desde Advanced.
2. **Edición visual.** [FriendlyEditor](frontend/src/components/Pipeline/FriendlyEditor/FriendlyEditor.tsx) recibe los pasos y el catálogo. Cuando falta un parámetro conocido, muestra su valor de registro. Al editar, reemplaza el dato correspondiente y serializa el documento con dos espacios de sangría. Conserva los campos adicionales del paso y del documento, incluidos `statistics`, `output_prefix`, `output_suffix` y `output_extension`.
3. **User friendly → Advanced.** [PipelineEditor](frontend/src/components/Pipeline/PipelineEditor.tsx) monta CodeMirror con el texto vigente. Alternar conserva el texto original hasta una edición visual o un cambio automático a `auto` por conflicto de nombres. El historial de deshacer de CodeMirror se reinicia al desmontar el componente.
4. **Presets.** `editorRef.getValue()` devuelve el documento actual. `setValue()` reemplaza el documento y vuelve a comprobar si se puede representar visualmente. El cambio de revisión vuelve a montar las tarjetas para que un preset nuevo tenga su propio estado de interfaz.

### Registro y selección de códecs

[ImageFormatRegistry](engine/src/io/format_registry.cpp) mantiene una tabla inmutable de [descriptores](engine/include/io/format_descriptor.hpp). Una entrada agrupa las extensiones que comparten nombre, categoría, MIME, canales de salida, límites, compresión, estrategia de vista previa y funciones de lectura y escritura. La presencia de cada función determina si el formato se puede leer o escribir. La CLI consulta esta tabla para enumerar las salidas y filtrar el directorio de entrada.

[image_io.cpp](engine/src/io/image_io.cpp) normaliza la extensión y busca el descriptor. Para leer, llama a `decode`. Seis formatos usan [stb](engine/src/io/codecs/stb.cpp) y [WebP](engine/src/io/codecs/webp.cpp) usa libwebp. Ambos normalizan la orientación mediante [orientedImage](engine/src/io/codecs/oriented_image.hpp). Tras aplicar los filtros, `Pipeline::outputName` resuelve Auto o la extensión explícita. Al escribir, se busca el descriptor del destino, se prepara el buffer de gris, RGB o RGBA y se invoca `encode`. PNG, JPEG, BMP y TGA usan las funciones de stb. [Netpbm](engine/src/io/codecs/netpbm.cpp) escribe P5 o P6 según los canales. Los cuatro alias JPEG comparten descriptor y codificador. El campo opcional `jpeg_quality` admite enteros de 1 a 100 y usa 90 por defecto. En Auto solo afecta a las salidas JPEG.

El descriptor WebP declara `webp_mode` (lossy o lossless) y `webp_quality` (0 a 100, predeterminado 80). El pipeline valida las opciones antes de iniciar el lote y resuelve las de cada salida por extensión. El codificador recibe un `Raster` con dimensiones, canales y bytes contiguos más un `EncodeOptions` con modo y calidad. Libwebp escribe directamente al archivo con un callback. En modo sin pérdida, `exact` conserva el RGB bajo alfa cero. El decodificador rechaza animaciones y aplica la misma gamma de entrada que stb.

El [bridge](engine/wasm/wasm_bridge.cpp) exporta los metadatos mediante `get_image_formats_json()` y conserva `get_output_formats_json()` para clientes anteriores. Al iniciar el motor, [imageFormats.ts](frontend/src/imageFormats.ts) genera las extensiones de entrada, los grupos de salida, los datos para vistas previas y los límites de calidad antes de montar React.

Para agregar un códec, implementar las funciones en `engine/src/io/codecs/`, declararlas en [codecs.hpp](engine/src/io/codecs/codecs.hpp) y registrar el descriptor. Si el navegador no puede mostrarlo y stb tampoco puede decodificarlo, agregar la ruta de vista previa correspondiente. Las dependencias externas también requieren integración con CMake y Emscripten.

### Formato de salida y conversión sin filtros

**Output format** edita `output_extension` en el JSON. Friendly ofrece **Auto** y agrupa las extensiones de salida por categoría. Config edita `output_prefix` y `output_suffix` en el mismo documento. El motor añade el prefijo antes del nombre base y el sufijo antes de la extensión.

| Documento | Resultado de Process |
|---|---|
| Falta `pipeline` o su valor no es un array | Se rechaza el documento. |
| `pipeline: []` con formato explícito admitido | El motor lee y vuelve a codificar cada imagen. El bucle de filtros ejecuta cero pasos. |
| `pipeline: []` con `auto`, sin formato o con un valor desconocido | Se solicita un filtro o un formato válido. |
| Uno o más filtros | Se usa el formato indicado si está admitido. En otro caso, cada imagen conserva su extensión. |

La conversión usa la misma lectura RGB en coma flotante y la misma escritura que los filtros. Una recodificación puede cambiar los valores RGB. La lectura separa la opacidad de 8 bits en un plano float opcional, sin gamma y con la misma orientación que el RGB. El color se almacena sin premultiplicar. La primera muestra no opaca reserva el plano inicializado a unos.

`Pipeline::apply` mueve el plano al destino si el filtro no escribió uno y las dimensiones coinciden. Flip mueve RGB y alpha con las mismas coordenadas. Con stride, el destino toma la opacidad del centro muestreado salvo que se active `blurAlpha`. PNG y TGA escriben RGBA cuando hay plano. JPEG, BMP, PGM y PPM componen sobre `background_color` en luz lineal antes de la gamma de salida. Analysis usa `weighted` por defecto. `visible` descarta los píxeles invisibles, `raw` conserva todos los RGB y `composite` comparte la composición en luz lineal con el exportador. Alpha se mide siempre antes de componer. Los histogramas acumulan frecuencias en double. Sin peso efectivo, el resumen de color es null.

Los [controles de transparencia](docs/filters/README.md#transparency) son booleanos del registro, todos desactivados por defecto. Los kernels positivos ponderan el color por opacidad. En la ruta separable se normaliza la cobertura de cada pasada por la suma de sus pesos y se conserva la ganancia RGB. Los kernels con signo sustituyen la fracción invisible del vecino por el color del centro. Sobel combina las magnitudes de color y opacidad por máximo. LoG conserva el signo de la respuesta más fuerte antes del offset.

Pixelate y Median ponderan el color por opacidad. La estrategia [Halftone](engine/include/filters/operations/halftone.hpp) recurre a la media visible de la celda rotada cuando el centro es invisible. Atkinson y Floyd-Steinberg atenúan cada transferencia de error por la cobertura de origen y destino. Bloom usa la intensidad máxima del resplandor como cobertura adicional. Chromatic Aberration interpola cada canal desplazado premultiplicado y usa la cobertura máxima de los tres canales al extender la silueta.

### Prevención de colisiones

- **Al cambiar el lote.** [useEngineController](frontend/src/hooks/useEngineController.ts) calcula `potentialNameConflict` a partir de los nombres originales sin la última extensión. Si coinciden, Friendly bloquea el selector en **Auto** y explica el motivo con un candado y un mensaje accesible. Si había un formato fijo, actualiza el JSON y muestra un aviso. Al resolver el conflicto vuelve a habilitar el selector y conserva **Auto**.
- **Al procesar.** La CLI y WASM llaman a [Pipeline::validateOutputNames](engine/src/pipeline/pipeline.cpp) con la lista completa de entradas. La comprobación y la escritura comparten `Pipeline::outputName`. Si dos entradas generan la misma imagen o el mismo JSON de estadísticas, el error identifica ambos archivos y la ruta en conflicto. La CLI devuelve un código de error y el navegador conserva el lote anterior. Con Auto se pueden procesar `foto.jpg` y `foto.png` juntas incluso con estadísticas. Los JSON conservan la extensión en `foto.jpg_stats.json` y `foto.png_stats.json`.

### Parámetros y tarjetas

Los tooltips de [ParameterLabel](frontend/src/components/Pipeline/FriendlyEditor/ParameterLabel.tsx) se muestran fuera de la lista desplazable mediante un portal.

[ParameterControl](frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx) consulta primero `uiHint` en el catálogo WASM. Si falta o es incompatible, elige el control por tipo y restricción. Solo los valores se guardan en la pipeline. [FriendlyEditor](frontend/src/components/Pipeline/FriendlyEditor/FriendlyEditor.tsx) resuelve `pairWith` dentro de la misma tarjeta y actualiza ambos extremos en una edición para el modo automático.

| Parámetro | Comportamiento |
|---|---|
| `color` | Muestra y HEX con gamma 2,2. Conserva el RGB lineal original hasta una edición válida. |
| `seed` | Random guarda 0. Fixed usa un entero positivo. El dado elige otro valor fijo. |
| `gradientSlider` | Usa los colores de `gradient` y los límites del parámetro. Admite teclado, entrada numérica y restablecimiento. |
| `point2D` | [Point2DControl](frontend/src/components/Pipeline/FriendlyEditor/controls/Point2DControl.tsx) edita un par de floats normalizados desde la esquina superior izquierda. El lote comparte la posición relativa. |
| Entero o decimal | [Knob SVG](frontend/src/components/Pipeline/FriendlyEditor/Knob.tsx) y entrada numérica. El dial tiene recorrido acotado cuando hay dos extremos y giro continuo en los demás casos. Aplica límites y pasos declarados, incluidos los impares de `blur.size`. |
| Booleano | Interruptor compartido con el resto de la interfaz. |
| Texto con `allowedValues` | Selector con las opciones del registro. |

[Comparar las tarjetas de Friendly antes y después de incorporar los controles del registro](docs/images/friendly-controls-comparison.png). La columna izquierda corresponde a `20795ab`. La derecha muestra los mismos filtros con sus nuevos controles y los valores actualizados de Vignette.

El arrastre del dial captura el puntero. Shift reduce la sensibilidad y las flechas permiten ajustes por teclado. Doble clic o Home restauran el valor inicial. El botón de restablecimiento de la tarjeta aplica los valores del registro a los parámetros conocidos y conserva los adicionales.

[useCardReorder](frontend/src/components/Pipeline/FriendlyEditor/useCardReorder.ts) separa el arrastre del asa de los gestos de los diales. Calcula la posición de inserción mientras desplaza la lista cerca de sus bordes. Al soltar, mueve el paso y su identificador local en el mismo orden. Escape cancela el gesto y las flechas reordenan con el asa enfocada. Duplicar inserta una copia independiente a continuación. Los identificadores mantienen el foco y la expansión de tarjetas repetidas y quedan fuera del JSON.

### Restricciones y recompilación

Los controles consumen los límites declarados, incluidos los sugeridos en modo `flex`. El registro proporciona las funciones, los defaults y las restricciones que usa el validador de filtros. CLI y Process comprueban los pasos una vez por lote. Un filtro desconocido, un tipo incorrecto o una restricción estricta incumplida bloquean la ejecución. Las claves desconocidas de params y las cotas Flex generan advertencias. Publish aplica las mismas reglas en el servidor y rechaza claves desconocidas dentro de `params`.

En [Bayer](engine/src/filters/operations/dithering.cpp), `levels` debe ser un entero de 1 a 8. La regla de [dithering.cpp](engine/src/registry/parameters/dithering.cpp) usa las [constantes](engine/include/filters/dithering.hpp) y se comprueba antes de reservar memoria, incluso si el paso procede de Advanced. La matriz final ocupa `4 × 4^levels` bytes de datos. En nivel 8 son 256 KiB y en nivel 14 sería 1 GiB. El default de Bayer es 2.

El [selector compartido](engine/src/registry/parameters/dithering.cpp) se prepara una vez por paso. [compose](engine/include/filters/operations/dithering.hpp) distribuye filas independientes con `parallelForRows` para None y Bayer. La difusión recorre secuencialmente la imagen con tres filas de memoria local. Cada cuantizador define `encode`, `limit` para el error acumulado y `quantize`. Devuelve el color de salida y el valor reconstruido en el espacio donde se calcula el error.

| Cuantizador | Señal de trabajo | Valor reconstruido |
|---|---|---|
| [Posterize](engine/src/filters/dithering/posterize.cpp) | RGB lineal o perceptual | Nivel uniforme o personalizado por canal |
| [Threshold](engine/src/filters/color/threshold.cpp) | Luminosidad o distancia al centro | 0 o 1 antes de aplicar el rango de salida |
| [Gradient Map](engine/src/filters/artistic/retro.cpp) con Nearest | Posición en el gradiente | Posición del punto elegido |
| [Palette Mapping](engine/src/filters/artistic/retro.cpp) | RGB perceptual con contraste | RGB perceptual del color elegido |

[La difusión](engine/include/filters/operations/dithering.hpp) crea un generador local `std::mt19937` cuando `noise` y `amount` son positivos. Con `seed: 0` (predeterminado) obtiene una semilla nueva de `std::random_device`. Con una semilla positiva reinicia la misma secuencia en cada imagen. Los 24 bits superiores de cada muestra se convierten explícitamente al intervalo [0, 1) en C++ y WASM.

[Sobel y Scharr](engine/src/filters/edges/sobel.cpp) leen directamente la fuente en modo RGB. Solo crean una imagen de entrada auxiliar en escala de grises. Las dos convoluciones producen gradientes del mismo tamaño. La magnitud se guarda sobre el horizontal y su buffer se transfiere al destino.

El centro predeterminado de threshold en modo magnitude es aproximadamente 0,72974.

[PipelineValidator](engine/src/validation/pipeline_validator.cpp) valida los pasos sin procesar imágenes. Las cotas flotantes se comparan en double antes del redondeo a float. En las convoluciones, el registro exige un stride entero positivo.

[Pipeline](engine/include/pipeline/pipeline.hpp) conserva el documento completo e inmutable y resuelve las funciones del registro una vez por lote. Para cada imagen, `processSingleImage()` llama a `Pipeline::apply()`. Solo esta clase puede crear un contexto validado. En ese contexto, `ctx.read()` recupera valores y defaults sin repetir las reglas de stride, tamaño de blur, niveles de Bayer, profundidad de dithering, modo de threshold ni canales de alpha. Una llamada directa a un filtro C++ usa las mismas reglas del registro al leer cada valor explícito. Las dimensiones y los buffers se comprueban durante el procesamiento.

Al cambiar el catálogo o las reglas, ejecutar `make wasm-validator` y reiniciar Fastify. Para el navegador, ejecutar `make wasm` con Emscripten activado (probado con 4.0.23). Copiar juntos `engine.js`, `engine.wasm` y `engine.data` de `build/web/` a `frontend/wasm/`. Recargar la aplicación para crear una nueva instancia. Comprobar el mismo límite en Help, en el dial y con un pipeline escrito a mano.

### Avisos temporales

`App` crea una sola cola con [useToast](frontend/src/hooks/useToast.ts) y monta [ToastStack](frontend/src/components/ui/Toast.tsx) fuera de los paneles. Las acciones reciben `showToast({ type, title, message })`. Los tipos `success`, `info`, `warning` y `error` usan los colores de la aplicación. Por ejemplo, `useEngineController` resume los duplicados de cada carga en un aviso y comunica los errores de lectura.

La cola muestra hasta tres mensajes en orden de llegada. Cada uno tiene un ID propio. [Toast.css](frontend/src/components/ui/Toast.css) controla los cinco segundos de visibilidad y pausa la animación con el puntero encima o el foco dentro. El cierre manual o el fin de la animación libera el lugar para el siguiente. La región `aria-live="polite"` permite anunciar las novedades sin tomar el foco.

Usar avisos para confirmar acciones breves cuando el resultado no sea evidente. Esperar la resolución de la operación antes de confirmar éxito. Conservar junto al campo o panel los errores que requieren corrección y mantener las confirmaciones destructivas en un diálogo.

### Identidad gráfica de los presets

[PresetCard](frontend/src/components/Modals/PresetsModal/PresetCard.tsx) pasa el ID del preset y una clase de estilo a [PresetMark](frontend/src/components/Modals/PresetsModal/PresetMark.tsx). La tarjeta define el tamaño y el redondeo. El componente genera un SVG decorativo de 56 × 56 unidades sin consultar la API, cargar el pipeline ni ejecutar WASM.

El generador combina el ID con una clave distinta por atributo para calcular la familia de curvas, el tono, la orientación, la rotación entre trazos y el número de lados. Dibuja 14 elipses, ondas o polígonos con una variación gradual de color. El mismo ID conserva el dibujo al cambiar de nombre, ordenar la lista o volver a abrirla. Dos presets pueden tener dibujos parecidos. La aplicación usa el ID para distinguirlos y el nombre para identificarlos ante el usuario.

### Ciclo de vida de los recursos

| Recurso | Ubicación | Cuándo se libera |
|---|---|---|
| Original seleccionado | Referencia a `File` | Al quitarlo o vaciar el lote |
| Pipeline validada | C++ mediante Embind | Al salir del scheduler, incluso si falla |
| Entrada y salidas activas | MEMFS en `/pics` y `/output` | En el bloque `finally` de cada imagen |
| Resultados y estadísticas en Local folder | Carpeta de salida | Los administra el usuario |
| Resultados y estadísticas en Upload | OPFS | Al eliminar, reemplazar o limpiar el lote |
| Vista previa | URL temporal | Al cambiar de selección o desmontar el visor |
| ZIP confirmado | Archivo elegido por el usuario | Lo administra el usuario |

El scheduler valida una vez por lote. Antes de avanzar a la siguiente imagen debe terminar de guardar y limpiar la anterior. En Upload, durante el reprocesamiento, el lote previo sigue disponible para restaurarlo ante un error. Estos límites se aplican al área de trabajo. Las referencias del catálogo, los metadatos del ZIP y los buffers del navegador también consumen memoria.

### Modos de trabajo

El [repositorio de workspace](frontend/src/features/workspace/repository.ts) recupera desde IndexedDB el texto del editor, la vista Friendly o JSON, la activación y el modo de automatización, el modo de entrada y el identificador de la selección antes de montar React. Los datos se comparten entre las cuentas del mismo perfil y origen. El [guardado local](frontend/src/features/workspace/useWorkspacePersistence.ts) espera 500 ms tras la última edición e intenta guardar al ocultarse la página. El indicador del editor confirma la escritura del pipeline.

El [coordinador de pestañas](frontend/src/features/workspace/WorkspaceCoordinator.ts) usa el Web Lock exclusivo `batchpix-workspace-autosave`. Las pestañas adicionales empiezan vacías y temporales. **Enable autosave** permite recuperar el workspace guardado o reemplazarlo con la sesión actual. BroadcastChannel solicita que la pestaña anterior guarde los cambios pendientes y libere el bloqueo. La pestaña anterior conserva su lote en memoria. Cerrar una pestaña libera el bloqueo sin promover automáticamente otra sesión. Cada pestaña sigue aplicando su propia política de escritura en Local folder.

IndexedDB usa la base `batchpix-workspace` (versión 2) y un solo registro `settings/active` con [esquema](frontend/src/features/workspace/types.ts) versión 1. La migración reúne las claves antiguas en una transacción. El campo `source.mode` selecciona la [estrategia](frontend/src/features/workspace/WorkspaceService.ts).

- [Upload files](frontend/src/features/workspace/strategies/UploadStrategy.ts) guarda en orden el nombre y el `FileSystemFileHandle` de cada original. Si el selector o el arrastre entrega solo un `File`, se guarda `handle: null` y hay que volver a elegir ese archivo. IndexedDB no contiene los bytes de las imágenes. Preview y Processed caducan al recargar.
- [Local folder](frontend/src/features/workspace/strategies/LocalFolderStrategy.ts) guarda referencias a ambos directorios, opciones, exclusiones y entradas con la ruta relativa del original y el nombre de salida. Al recargar, solo vincula los resultados que siguen disponibles en la carpeta de salida. **Refresh** vuelve a explorar la entrada.

La [restauración](frontend/src/features/workspace/restore.ts) comprueba permisos sin solicitarlos ni ejecutar el pipeline. Si falta algún archivo, [useEngineController](frontend/src/hooks/useEngineController.ts) abre los disponibles y muestra hasta tres nombres y la cantidad restante. Si los permisos bloquean todo el lote, **Reconnect** permite solicitarlos. La selección automática de otra foto al iniciar evita sobrescribir la referencia de la foto inaccesible.

[SourceButton](frontend/src/components/Images/SourceButton.tsx) permite cambiar de modo. El cambio reemplaza la fuente guardada y conserva el pipeline. Al configurar Local folder, el controlador conserva el lote anterior hasta confirmar y validar ambos directorios.

[LocalFolder](frontend/src/storage/LocalFolder.ts) solicita lectura de la entrada y lectura y escritura de la salida. Los directorios deben ser distintos. Al incluir subcarpetas se rechaza una salida dentro de la entrada. El identificador de cada imagen es su ruta relativa. El motor recibe nombres planos con sufijos para evitar colisiones. Refresh vuelve a leer la entrada, incluyendo los archivos que se habían quitado del lote.

**Preview** y **Live Preview** solo generan un resultado temporal para la imagen seleccionada. El selector junto al interruptor elige entre Live Preview y Auto Process. Ambos esperan 350 ms tras una edición. Solo Live Preview responde a la navegación. Restaurar una sesión o cambiar de modo no inicia un lote. Las sesiones antiguas con el interruptor encendido conservan el procesamiento de lote mediante Auto Process.

Process y Auto Process escriben cada resultado directamente en la salida y las estadísticas en `stats/`. Ante una colisión, Ask before overwriting permite reemplazar el archivo, conservar ambos o cancelar. La decisión se puede extender al resto de la corrida. Overwrite output reemplaza los archivos del mismo nombre, incluso si existían antes de conectar la carpeta. Keep both elige un sufijo numérico libre en cada procesamiento. Las tres opciones se aplican también a las estadísticas. La comprobación previa al cierre tiene los mismos límites que la exportación a carpeta. Un cambio externo simultáneo podría pasar inadvertido. Cancelar deja los resultados ya escritos y puede dejar una entrada nueva vacía. Clear desconecta las carpetas y quitar una imagen solo la excluye del lote.

La [prueba de Local folder](frontend/tests/browser/localFolder.cjs) usa directorios aislados en Chromium y sustituye el selector nativo. Verifica el cambio de modo, los conflictos, los originales, la escritura automática y los píxeles de la vista previa.

### Del editor a la imagen procesada

1. El catálogo conserva las referencias `File` del selector o del área de arrastre en Upload files. La validación P6 al cargar un PPM lee sus bytes temporalmente.
2. El editor verifica la estructura con [pipelineError](frontend/src/components/Pipeline/pipelineValidation.ts). Al pulsar Process, [runBatch](frontend/src/engine/BatchScheduler.ts) envía el documento y los nombres de entrada a `createPipeline` en el [bridge](engine/wasm/wasm_bridge.cpp).
3. El constructor de [Pipeline](engine/src/pipeline/pipeline.cpp) valida los filtros y resuelve sus funciones una vez. El bridge comprueba los nombres antes de devolver a React la referencia de Embind, los nombres de salida y las advertencias. Ante un error se muestra el motivo y se detiene la cola antes de abrir una carpeta de resultados o copiar imágenes.
4. En Upload, el scheduler crea una carpeta en OPFS. En ambos modos copia la entrada activa a `/pics`. La llamada `processImage` ejecuta [processSingleImage](engine/src/pipeline/process_single_image.cpp) en otro hilo. Esta función recibe una referencia constante a la pipeline, aplica los filtros y escribe la imagen y las estadísticas en `/output`. Un callback en el hilo principal resuelve o rechaza la promesa de esa imagen.
5. Tras cerrar los archivos en el destino elegido, el scheduler limpia los temporales y publica el progreso. La comparación y la vista ampliada pueden consultar los resultados disponibles mientras continúa el lote.
6. Cancel se comprueba entre operaciones asíncronas. Un filtro en curso termina antes de liberar sus archivos. En Upload, ante cancelación o fallo se descarta la carpeta parcial y se restaura la selección con sus resultados anteriores. El bloque `finally` libera la referencia de Embind al terminar el lote, también en caso de error.

La CLI conserva su propio recorrido del directorio en `batchPipelineViaJson`. Comparte la misma clase `Pipeline` y la misma función de procesamiento individual con la web.

### Vistas previas bajo demanda

[ImageItem](frontend/src/types.ts) identifica cada entrada por su ruta relativa en Local folder o su nombre con la extensión normalizada en Upload. Su campo `original` contiene una fuente de vista previa. El campo `processedName` indica qué resultado se espera después de validar el lote. El campo `processed` se completa solo cuando se comprueba que existe esa salida. Esta distinción permite indicar si falta un resultado o falló su lectura.

| Fuente | Qué conserva el catálogo | Qué hace el visor al seleccionarla |
|---|---|---|
| Original del usuario | El `File` del selector | Usa ese archivo directamente para PNG, WebP, BMP y JPEG. |
| Resultado disponible | `FileSystemFileHandle` | Obtiene el archivo de OPFS mediante `getFile()`. |

[ImageViewer](frontend/src/components/Images/ImageViewer.tsx) llama a `useImagePreview` para cada lado de la comparación. Cada llamada conserva la URL de su propia fuente. La vista ampliada reutiliza la misma URL. Al cambiar de selección o desmontar el visor, React revoca la URL y descarta las conversiones pendientes que terminen tarde. Una nueva ejecución crea fuentes nuevas aunque se repitan los nombres de salida. Esto evita reutilizar una vista anterior al reprocesar.

### Resultados en OPFS

Tras validar la pipeline en WASM, el scheduler abre el espacio OPFS antes de procesar la primera imagen. Requiere un contexto seguro (HTTPS o localhost), OPFS y Web Locks. Si el navegador bloquea el acceso, muestra un aviso y permite volver a intentarlo.

Cada ejecución escribe en una carpeta privada `batchpix-sessions/batch-<uuid>/`. Las imágenes quedan en la raíz de esa carpeta y los JSON e histogramas en `stats/`. El generador `MemfsAccessor.outputs()` entrega un archivo por vez. El scheduler limpia los temporales de esa imagen en un bloque `finally`. El controlador conserva la sesión anterior hasta que se completa la nueva. Durante el reprocesamiento se necesita espacio para ambas. Si falla la escritura o se agota la cuota, se descarta la carpeta incompleta y se conserva el último lote descargable.

**Sesiones.** Cada carpeta activa tiene un bloqueo exclusivo. Al arrancar, la aplicación intenta tomar cada bloqueo sin esperar y elimina las carpetas abandonadas que logra bloquear. Al cerrar la pestaña el navegador libera el bloqueo. Los archivos pueden permanecer en disco hasta el siguiente inicio. Para borrarlos durante la sesión se puede usar Clear. La aplicación descarta las salidas temporales de sesiones OPFS anteriores.

**Alcance de memoria.** Con la selección estable hay hasta dos URL de vista previa activas. Los directorios de trabajo contienen una sola entrada y sus salidas. Los presets se precargan en un directorio independiente. El catálogo crece con la cantidad de archivos. La memoria lineal de WASM puede conservar su tamaño máximo. El grupo de cinco hilos de WASM reserva uno para el procesamiento de la imagen y admite hasta cuatro para distribuir las filas de cada filtro.

**Borrado.** Al quitar una imagen, React suelta la referencia al original y `OutputStorage.removeImage` elimina el resultado y sus estadísticas. Al quitar la última entrada se elimina la carpeta privada completa.

### Exportación por streaming

[useEngineController](frontend/src/hooks/useEngineController.ts) comparte el lote y la cancelación con [useExport](frontend/src/hooks/useExport.ts). [App](frontend/src/App.tsx) entrega el estado y las acciones a [ImagePanel](frontend/src/components/Images/ImagePanel.tsx). Al abrir Download, [DownloadButton](frontend/src/components/Images/DownloadButton.tsx) consulta `capabilities.zipExport` y `capabilities.folderExport` por separado. El clic llama al selector elegido antes de esperar otras operaciones.

Ambas estrategias reciben `OutputStorage.entries()`, una referencia por archivo y su ruta relativa. El lote permanece ocupado durante la selección del destino, la inspección, la revisión y la escritura. El contador de Folder excluye las entradas omitidas.

#### Carpeta

[FolderExporter](frontend/src/export/FolderExporter.ts) solicita permiso de lectura y escritura en el directorio elegido. [folderPlan](frontend/src/export/folderPlan.ts) inspecciona únicamente las rutas del lote y los nombres alternativos. Reserva también los nombres del lote para evitar colisiones internas. Las rutas se comparan sin distinguir mayúsculas y se normalizan en NFC. Un conflicto entre archivo y directorio permite volver a elegir destino.

Cuando hay coincidencias, [ConflictDialog](frontend/src/components/Modals/ConflictDialog.tsx) devuelve las decisiones mediante una promesa. Los reemplazos se autorizan por archivo. Las estadísticas se resuelven individualmente. Si cambia un destino antes de empezar, se repite la revisión. Cancelar en esta etapa evita toda escritura.

Al copiar, cada archivo se lee con `File.stream()`. La escritura se cierra después de comprobar de nuevo la identidad, el tamaño y la fecha del destino. La API carece de una operación atómica para comprobar y reemplazar. Una modificación simultánea puede pasar inadvertida, especialmente si conserva tamaño y fecha. Si se detecta un cambio, se detiene la copia. Cancelar conserva los archivos terminados y puede dejar una entrada vacía recién creada. El lote en OPFS sigue disponible para exportar.

#### ZIP

Al elegir .zip, [zipExporter](frontend/src/export/ZipExporter.ts) vuelve a comprobar la API y abre `showSaveFilePicker` durante el clic. Cerrar el selector cancela la operación sin mostrar un error.

zip.js escribe una entrada por vez desde `File.stream()` al destino. Usa STORE para JPEG, WebP y PNG y DEFLATE con nivel solicitado 6 para PPM, PGM, BMP, TGA y JSON. El directorio central crece con la cantidad de archivos. La aplicación evita reunir todos los bytes en RAM o crear otro ZIP en OPFS.

El contador incluye estadísticas. Cancel interrumpe la exportación antes del cierre final. El controlador bloquea cambios al lote durante la escritura. El exportador cierra el destino después de completar el directorio central y solicita abortar la escritura ante error o cancelación. Las pruebas sustituyen el selector por un destino OPFS real y verifican el ZIP con JSZip.


Durante el procesamiento, Cancel sustituye a Process. Durante la exportación, sustituye a Download. La otra acción queda desactivada. Tras cerrar el destino, el controlador muestra el nombre elegido en un aviso de éxito. El selector cancelado devuelve `null`.

```mermaid
classDiagram
    class Exporter {
        <<interface>>
        export(entries, options)
    }
    Exporter <|.. zipExporter
    Exporter <|.. folderExporter
    useEngineController --> useExport
    useExport --> OutputStorage : entries
    useExport --> Exporter : export
```

El [plan de exportación a carpeta](docs/exportacion-a-carpeta.md) detalla los escenarios de prueba y las decisiones ante conflictos.

### Formatos de imagen y vistas previas

JPEG admite tanto para entrada como para salida las extensiones `.jpg`, `.jpeg`, `.jpe` y `.jfif`. El modo automático conserva la extensión. Para TGA y PGM binario (P5), `decodePreview` decodifica los bytes con stb_image en WASM sin usar las carpetas del lote. El visor convierte el resultado RGBA en un PNG temporal. La exportación PGM guarda gris de 8 bits.

El selector de archivos y `MemfsAccessor` comparten las extensiones de [imageFormats.ts](frontend/src/imageFormats.ts). Los PPM incluidos en el motor y los que se cargan desde el dispositivo tienen una entrada en la lista. El motor lee los bytes P6 desde MEMFS y el ZIP conserva el formato de salida solicitado.

[ppmDecoder.ts](frontend/src/ppmDecoder.ts) valida las entradas P6 antes de escribirlas en MEMFS. Al seleccionar un original o resultado PPM, `ppmPreview` usa Canvas para generar un PNG temporal de hasta 2048 píxeles en el lado mayor. El visor y la liberación de URL siguen el mismo flujo que para PNG y JPEG. El ZIP conserva los bytes P6 guardados en OPFS.

### Pruebas del navegador

Con las dependencias del frontend instaladas y `npm run demo` activo en el puerto 5173, ejecutar desde la raíz en otra terminal. Playwright se instala en una carpeta temporal.

```bash
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.1
"$tools/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools/node_modules" node --test --test-concurrency=1 frontend/tests/browser/{compatibility,folder,previews,opfs,scheduler}.cjs
```

Se puede indicar otra URL local mediante `BATCHPIX_URL` y un ejecutable de Chromium mediante `CHROMIUM_PATH`. La [prueba de compatibilidad](frontend/tests/browser/compatibility.cjs) simula fallos críticos, comprueba que el navegador omita la descarga del motor y verifica que la falta del selector ZIP permita iniciar la aplicación. La [prueba de vistas previas](frontend/tests/browser/previews.cjs) cuenta las URL de vista previa, comprueba la comparación y la vista ampliada, retrasa una conversión PPM, reprocesa el lote, inspecciona el ZIP y procesa 100 PNG. La [prueba de OPFS](frontend/tests/browser/opfs.cjs) verifica el contenido de las carpetas, el borrado, el aislamiento entre pestañas y la conservación de resultados ante errores de validación, acceso y cuota simulada. La [prueba del scheduler](frontend/tests/browser/scheduler.cjs) inspecciona las llamadas al motor, los temporales por imagen y la cancelación con recuperación del lote anterior. El conteo comprueba el ciclo de vida de las URL. Para medir la RAM total se necesita un perfil de memoria separado.

## Backend

[server.js](backend/src/server.js) configura Fastify, las cookies, los límites de solicitudes, los encabezados de aislamiento del navegador y el directorio de archivos estáticos. El [plugin de base de datos](backend/src/plugins/db.js) crea la conexión Knex, ejecuta las migraciones si están habilitadas y expone la conexión como `request.server.db`.

Las [rutas](backend/src/routes/) asignan cada método y URL a un [controlador](backend/src/controllers/). Los controladores leen la solicitud y construyen la respuesta. Para listar presets consultan directamente los [repositorios](backend/src/repos/). Para publicar o vincular identidades pasan por los [servicios](backend/src/services/), que coordinan las reglas de negocio y la persistencia.

### Sesión y perfil

El botón de acceso navega a `/api/auth/google/start`. Fastify guarda el estado y el verificador PKCE en cookies temporales y redirige el navegador a Google. Al volver al callback, el servidor comprueba el estado, intercambia el código y verifica el ID token. [resolveLoginUser](backend/src/services/auth.services.js) identifica a un usuario habitual por proveedor y `sub` de Google. Si cambia su correo, mantiene el ID local sin actualizar automáticamente el correo almacenado. Para un alta exige `email_verified === true`, normaliza el correo y crea usuario e identidad en una transacción. Si el correo ya pertenece a otra identidad, devuelve 403 sin iniciar sesión. En caso de conflicto concurrente se vuelve a consultar la identidad persistida por proveedor y `sub`.

Fastify crea una sesión de 30 días, envía su identificador en la cookie HttpOnly `session_id` y redirige a `PUBLIC_BASE_URL`. React consulta `GET /api/me` y solicita un nombre y un avatar si el perfil aún no está completo. El servidor comprueba expiración y revocación al recuperar la sesión. Cerrar sesión revoca el registro y elimina la cookie.

[El plugin de autenticación](backend/src/plugins/auth.js) registra `requireAuth` como preHandler para el perfil, la edición del nombre, los presets personales, la publicación y el borrado. Valida el formato de la cookie, la expiración y la revocación. Las rutas privadas reciben `request.user.id` desde la sesión o responden 401. Cada operación debe verificar además la propiedad del recurso cuando corresponda. Community y la lectura de pipelines siguen siendo públicas.

El CI ejecuta `npm test --prefix frontend` para PPM y `npm test --prefix backend` para logs, Publish con el validador recompilado y autenticación con un servicio temporal de PostgreSQL 16. Para incluir las pruebas de sesiones, concurrencia y autoría, definir `BATCHPIX_TEST_DATABASE_URL` con una base aislada de PostgreSQL 16. Las pruebas crean y eliminan un esquema temporal y simulan Google.

### API y datos

| Método y ruta | Uso |
|---|---|
| `GET /api/health` · `GET /api/db-health` | Comprobar la API y la conexión a PostgreSQL. |
| `GET /api/auth/google/start` · `GET /api/auth/google/callback` | Iniciar y completar el acceso con Google. |
| `POST /api/auth/logout` | Cerrar sesión. |
| `GET /api/me` | Consultar el perfil, la URL del avatar y la próxima fecha de cambio. |
| `POST /api/me/onboarding` | Guardar el primer nombre y el avatar en una única transacción. |
| `PATCH /api/me/updateUsername` | Cambiar el nombre cada 30 días. El plazo comienza con el alta y se reinicia con cada cambio efectivo. |
| `GET /api/me/avatar` · `PUT /api/me/avatar` | Consultar o sustituir la configuración del avatar del usuario autenticado. |
| `GET /api/avatars/:userId/:revision.png` | Obtener la imagen pública de la revisión actual. |
| `GET /api/communityPresets` · `GET /api/userPresets` | Listar los presets de la comunidad o los del usuario autenticado. |
| `GET /api/likedPresets` | Listar los presets que le gustan al usuario de la sesión, empezando por el voto más reciente. |
| `PUT /api/presets/:id/like` · `DELETE /api/presets/:id/like` | Dar o quitar un voto de forma idempotente. Devuelve `liked` y el total `votes`. |
| `GET /api/pipeline/:id` | Recuperar los pasos de un preset por ID. |
| `POST /api/publishPreset` | Publicar con sesión válida y nombre de usuario. Devuelve el ID creado. |
| `DELETE /api/presets/:id` | Valida el UUID y elimina el preset si el autor coincide con la sesión. Devuelve 204 al borrar, 400 por ID inválido, 401 sin sesión y 404 si no existe o es ajeno. |

El [esquema SQL](backend/src/db/sql/) vincula cada fila de `user_identities` y `sessions` con `users.id`. Cada preset tiene un autor en `presets.creator_id`, pasos en una columna JSONB y un [hash único](backend/src/utils/presetHash.js) calculado sobre el nombre y el pipeline. **My presets** filtra por autor. Los presets publicados también aparecen en **Community**.

**Votos.** [preset_likes](backend/src/db/sql/preset_likes.sql) admite un voto por usuario y preset, incluido el propio. Al borrar el preset o la cuenta se eliminan sus votos. El repositorio calcula el total desde esta tabla y conserva la columna histórica `presets.votes` sin usarla. Community acepta `sort=votes&order=DESC` y `period=all|24h|7d|30d|year`. El orden usa los votos vigentes recibidos durante ese período (`period_votes`), luego la fecha de publicación y el ID. Repetir PUT conserva la fecha del voto. PUT y DELETE comparten un límite de 30 solicitudes por minuto por cuenta en cada instancia de la API. Al superarlo, el servidor devuelve 429 y la cabecera `Retry-After`. Community actualiza los contadores sin reordenar la página hasta la siguiente consulta. Liked vuelve a consultar la lista al quitar un voto para corregir la paginación.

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
