# Batchpix · Plan de exportación a carpeta

**Objetivo.** Desde **Download → Folder**, guardar el lote procesado directamente en la carpeta elegida. Conservar los nombres y la estructura del ZIP, incluidos los JSON e histogramas de `stats/`. El usuario resuelve todos los conflictos detectados antes de la primera escritura. El lote permanece en OPFS para comparar, reintentar o descargar como ZIP.

La primera versión incluye decisiones individuales con metadatos. La comparación visual de imágenes queda para una segunda versión. El motor C++ y el procesamiento del lote se mantienen intactos.

## Estado de la implementación

Las cuatro etapas están implementadas en `feature/folder-export`. [folder.cjs](../frontend/tests/browser/folder.cjs) prueba el diálogo, conflictos, cambios externos, cancelación, fallos de escritura y permisos con un selector simulado y archivos reales en OPFS. [opfs.cjs](../frontend/tests/browser/opfs.cjs) compara los resultados de Folder y ZIP byte a byte. Pasaron las cinco suites de Chromium en la demo local.

- [ ] Validar el selector nativo y los permisos del sistema en una carpeta temporal fuera de OPFS. Elegir un directorio vacío, exportar dos veces, comprobar los nombres con **Keep both** y cancelar un tercer intento. Usar copias de prueba para ensayar **Replace all**.

## 1. Preparar el flujo de exportación

- [x] Generalizar `downloadOutputFolder` en [useEngineController](../frontend/src/hooks/useEngineController.ts) para elegir la estrategia y compartir bloqueo del lote, cancelación y avisos. Conservar el comportamiento del ZIP.
- [x] Incorporar `capabilities.folderExport` en [compatibility.ts](../frontend/src/compatibility.ts). Comprobar `showDirectoryPicker` independientemente de `showSaveFilePicker`. Mantener Folder deshabilitado hasta completar la integración.
- [x] Separar la fase de la operación del contador de archivos. Hoy el controlador deduce que está ocupado de `exportTotal > 0`. Debe seguir ocupado al elegir destino, inspeccionar o esperar una decisión, aunque todavía se desconozca el total.
- [x] Definir en [Exporter.ts](../frontend/src/export/Exporter.ts) cómo comunicar fase, progreso y resultado. Distinguir cancelación, fallo, éxito y lote completamente omitido. Para Folder, registrar completados y omitidos.

**Prueba de cierre.** Verificar las cuatro combinaciones de soporte de ZIP y Folder. Ejecutar las pruebas existentes de compatibilidad, OPFS, vistas previas y procesamiento. Confirmar que cancelar el selector ZIP sigue dejando intacto el lote.

## 2. Inspeccionar el destino sin modificarlo

- [x] Desde el clic del usuario, abrir `showDirectoryPicker({ mode: "readwrite" })` antes de cualquier espera que pueda perder la activación. Si se cierra el selector, volver al estado inicial.
- [x] En `frontend/src/export/`, recorrer las referencias de [OutputStorage.entries()](../frontend/src/storage/OutputStorage.ts). Consultar solo las rutas del lote, sin crear archivos, carpetas ni streams de escritura. Una carpeta `stats/` ausente se crea recién al escribir la primera estadística.
- [x] Clasificar cada destino como libre, archivo existente o bloqueo estructural. Conservar ruta relativa, referencia de origen y, si existe el destino, su referencia, tamaño y fecha de modificación. Solo una ausencia confirmada permite considerar libre una ruta.
- [x] Detectar nombres inválidos, rutas que salgan del destino y colisiones entre entradas del propio lote. Si un archivo ocupa `stats` o una carpeta ocupa `foto.png`, mostrar la ruta y ofrecer elegir otra carpeta o cancelar. **Replace all** nunca elimina directorios.

**Prueba de cierre.** En una carpeta vacía, una con archivos repetidos, otra con `stats/` existente y otra con un conflicto estructural, comprobar que la inspección realiza cero operaciones de escritura. Simular acceso denegado y verificar que no se interprete como ausencia.

## 3. Resolver conflictos y preparar el plan

Sin conflictos, pasar directamente a la escritura. Si hay coincidencias, mostrar cantidad, total, rutas relativas y una advertencia de sobrescritura. El diálogo de React devuelve decisiones al exportador mediante un callback asíncrono. La lógica que calcula destinos queda fuera de React.

| Acción inicial | Resultado |
|---|---|
| **Replace all** | Autorizar el reemplazo de los archivos identificados en esta revisión. |
| **Skip existing** | Omitir los existentes y guardar los archivos nuevos. |
| **Ask for each file** | Revisar conflictos en orden, con indicador de posición, ruta, tamaño y fecha disponibles. |
| **Cancel** | Descartar el plan sin modificar el destino. |

- [x] En la revisión individual ofrecer **Replace**, **Skip**, **Keep both** y **Cancel**, con **Apply to all remaining conflicts** para las decisiones que correspondan. Escape y cerrar equivalen a cancelar. El foco inicial debe evitar reemplazos accidentales.
- [x] Para **Keep both**, buscar `foto (1).png`, `foto (2).png` y así sucesivamente. Reservar también las rutas del lote y las elegidas en decisiones anteriores. Mostrar el nombre final. Tratar las estadísticas como archivos independientes e indicar su ruta completa.
- [x] Cerrar el diálogo y resolver cualquier espera pendiente al cancelar o desmontar la vista. Calcular el total de archivos a escribir una vez resueltos los conflictos. Si se omiten todos, informar el resultado sin crear nada.

**Prueba de cierre.** Cancelar en el último conflicto y comparar nombres y contenido del destino con el estado inicial. Probar las cuatro acciones globales, las decisiones mixtas, los sufijos ocupados y un lote completamente omitido.

## 4. Escribir, verificar e integrar Folder

- [x] Implementar `FolderExporter.ts` sobre el contrato compartido. Antes de escribir, volver a comprobar el plan. Si algo cambió, repetir la revisión. Revalidar cada destino justo antes de abrirlo. Verificar identidad con `isSameEntry` y contrastar tamaño y fecha para reemplazos.
- [x] Si durante la copia aparece un archivo nuevo, cambia o desaparece un destino autorizado, detener la exportación e indicar la ruta. Conservar lo completado y permitir reintentar con una inspección nueva. La API no garantiza una comprobación y escritura atómicas frente a cambios externos simultáneos.
- [x] Copiar un archivo por vez con `file.stream().pipeTo(writable, { signal })`. Contar el archivo solo después del cierre correcto. No reunir el lote en RAM. Si falla la copia, avisar de cualquier posible archivo incompleto y evitar borrar archivos de propiedad incierta.
- [x] Integrar Folder en [DownloadButton](../frontend/src/components/Images/DownloadButton.tsx). Mostrar la incompatibilidad en rojo cuando corresponda. Distinguir inspección, revisión y escritura. Informar completados, omitidos y pendientes si se cancela o falla la exportación. Conservar lo ya guardado y liberar el bloqueo en todos los caminos.
- [x] Añadir pruebas a [frontend/tests/browser](../frontend/tests/browser/) y actualizar README, arquitectura y pendientes después de verificar la funcionalidad.

**Prueba de cierre.** Sustituir el selector por una carpeta real de OPFS en Chromium y comparar byte a byte JPEG, PNG, PPM, JSON e histogramas. Simular cancelación durante la copia, permisos revocados, falta de espacio y cambios externos. Comprobar que los archivos omitidos y ajenos permanecen intactos, que no se reprocesa y que el ZIP sigue disponible. Completar una prueba manual con el selector nativo y una carpeta temporal del sistema.

**Mediciones.** El [benchmark de memoria](../benchmarks/export-memory/README.md) compara Folder con ambos exportadores ZIP. Mide por separado la inspección en vacío, la copia y una segunda inspección con todos los destinos ocupados. Excluye las decisiones del usuario.

**Seguimiento.** Evaluar la comparación visual de conflictos.
