# Próxima sesión — controles de Friendly definidos por el registry

En main, 5871280 completa el catálogo de 30 filtros. La próxima tarea es extender la metadata de presentación y conectar tres controles en Friendly. El prototipo local fue exploratorio. La implementación debe funcionar desde el repositorio.

## 1. Extender el contrato C++ → WASM → TypeScript

- [ ] Revisar `engine/include/registry/filter_parameter.{hpp,tpp}` y `engine/src/registry/filter_parameter.cpp`. Agregar una opción de presentación al final del constructor, con valor por defecto Auto. Conservarla al clonar y exportar el descriptor.
- [ ] Mantener separados el tipo de dato, sus restricciones y la presentación. Serializar `uiHint` con valores `auto`, `color`, `seed` o `gradientSlider`. Para gradientes, incluir `gradient` con al menos dos colores hexadecimales ordenados de mínimo a máximo. Ejemplo de campos del descriptor de temperatura:

```json
{"uiHint":"gradientSlider","gradient":["#4285ff","#ffffff","#ff9933"]}
```

- [ ] En `engine/src/registry/parameters/`, marcar shadows y highlights en artistic.cpp, grainSeed y noiseSeed en artistic.cpp y dithering.cpp, y temperature y tint en color.cpp. Verificar todos los filtros que reutilizan esos parámetros.
- [ ] Extender Parameter en `frontend/src/filterRegistry.ts`. En `frontend/src/components/Pipeline/FriendlyEditor/ParameterControl.tsx`, elegir el control por metadata. Si falta, es desconocida o resulta incompatible, conservar la ruta actual de Knob, arrays y demás controles. Evitar condiciones por ID de filtro.
- [ ] Mantener intactos el JSON de pipelines y presets, los valores por defecto, las restricciones y la validación del backend. La metadata viaja únicamente en el catálogo.

## 2. Implementar controles en FriendlyEditor/controls/

- [ ] **ColorControl** para arrays RGB lineales de tres floats en [0,1]. Mostrar muestra, selector y HEX editable. Convertir entre el color de pantalla y RGB lineal según la convención del motor. Conservar la precisión original hasta que haya una edición válida. Los pesos RGB de Grayscale siguen siendo numéricos.
- [ ] **Duotone**. Mostrar el gradiente de sombras a luces e intercambiar ambos valores en una sola actualización. Coordinarlo en la tarjeta que maneja ambos parámetros. Declarar la pareja y su orden en metadata explícita para evitar emparejar colores arbitrarios.
- [ ] **SeedControl**. Random escribe 0. Fixed permite editar un entero positivo dentro de la restricción. Al volver a Fixed recuperar el último positivo o usar 1. El botón de dado genera otro positivo reproducible. Respetar el valor inicial de Film Grain (1) y el de dithering (0). Probar Floyd con ruido activado y cantidad positiva.
- [ ] **GradientSlider**. Reutilizar el mismo componente para Temperature (azul, neutro, naranja) y Tint (verde, neutro, magenta). Tomar colores del descriptor y límites de la restricción. Conservar valor numérico editable, teclado, etiqueta accesible y restablecimiento.
- [ ] Usar el flujo de cambios existente para sincronizar Friendly, Advanced y Live preview. Abrir una pipeline o cambiar de editor debe conservar los valores sin redondeos.

## 3. Verificar y documentar

- [ ] Probar en C++ la serialización, clonación, Auto y combinaciones de metadata válidas. Recompilar WASM web y validador con `make dist`. Verificar que los artefactos versionados estén actualizados.
- [ ] Ampliar `frontend/tests/browser/filterCategories.cjs` para cubrir los tres controles, intercambio de colores, reset, edición por teclado, fallback, presets anteriores y round-trip Friendly ↔ Advanced. Verificar que Live preview procese una sola vez por cambio tras el debounce.
- [ ] Ejecutar CTest, `npm test --prefix backend`, `npm test --prefix frontend`, `npm run lint --prefix frontend` y las pruebas de navegador de catálogo y scheduler. Revisar manualmente en escritorio y móvil.
- [ ] Actualizar `engine/src/registry/REGISTRY.md`, `ARCHITECTURE.md` y `docs/filters/README.md`. Separar los cambios de contrato y los controles en commits revisables.

## Fuera de esta tanda

Dejar para después el dial angular, los grupos avanzados plegables y los controles espaciales de Vignette y Chromatic Aberration. El centro normalizado resuelve diferencias de tamaño, pero el sujeto puede ocupar posiciones distintas en cada foto. Evaluar eso junto con ajustes individuales por imagen.
