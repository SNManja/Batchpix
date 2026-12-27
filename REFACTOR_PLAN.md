# Organización del engine

Base 4de885a. Mantener firmas, IDs, parámetros, algoritmos y JSON. Eliminar este archivo antes del merge.

- [x] 0. Registrar catálogo, píxeles, validación, tiempos y tamaños.
- [x] 1. Normalizar nombres y aislar dependencias.
- [x] 2. Separar píxeles, imágenes y ejecución por filas.
- [x] 3. Separar contrato y operaciones.
- [x] 4. Agrupar filtros por familia.
- [x] 5. Modularizar parámetros y registro explícito.
- [x] 6. Separar CLI, I/O y pipeline de WASM.
- [x] 7. Comparar con la base, ejecutar tests y actualizar arquitectura.

## Verificación frente a 4de885a

- Catálogo JSON y píxeles RGB float idénticos para las 15 pipelines de la guía y los 15 filtros con parámetros omitidos, sobre un gradiente de 33 × 25.
- CTest 19/19, backend 3/3 y Chromium 4/4 (categorías y scheduler).
- WASM web de 622002 a 621959 bytes. Validador de 215723 a 215394 bytes.
- La ejecución local de los ejemplos tardó 27 ms en la referencia y 19 ms en la compilación final. Las opciones de optimización difieren y estos tiempos solo sirven para diagnosticar la prueba.
