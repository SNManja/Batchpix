# Likes de presets publicados

Plan temporal de feature/preset-likes. Eliminar este archivo al preparar el merge a main. Los filtros del registro y los presets Built-in quedan fuera.

## 1. Votar y quitar el voto

- [x] Crear una migración reversible de preset_likes con clave compuesta de usuario y preset, fecha de creación, borrado en cascada e índice por preset y fecha.
- [x] Usar la sesión para identificar al votante. Permitir votos propios. PUT y DELETE sobre /api/presets/:id/like deben ser idempotentes. Repetir PUT conserva la fecha del voto.
- [x] Incluir el total público y el estado personal en Community. Sin sesión, invitar a iniciar sesión al votar. La demo sigue sin depender del backend.
- [x] Mostrar corazón y contador en la tarjeta. Actualizar al pulsar, bloquear pulsaciones concurrentes y restaurar el estado ante errores.

## 2. Popularidad

- [x] Mantener búsqueda y paginación. Ofrecer Most recent y Most liked. Desempatar por fecha de publicación e identificador.
- [x] Para Most liked, contar votos vigentes recibidos en las últimas 24 horas, 7 días, 30 días, un año o desde siempre. Incluir presets antiguos. Distinguir el total del conteo del período.

## 3. Liked

- [x] Agregar la pestaña personal entre Community y My presets para usuarios autenticados. Ordenar por voto reciente.
- [x] Reutilizar tarjetas, búsqueda y paginación. Al quitar el voto, actualizar los resultados y retroceder si se vació la última página.
- [x] Verificar aislamiento de usuarios, sesión, votos repetidos, períodos y cascadas en PostgreSQL. Probar interfaz, errores y demo.

## Verificación y cierre

- [x] PostgreSQL 16 aislado, pruebas del backend y migración en ambos sentidos. Chromium con Fastify y sesión de prueba, sin OAuth real. Demo con ocho presets locales y sin solicitudes a la API.
- [ ] Revisar la experiencia en la versión completa con cuenta de Google. Para habilitar la tabla, aplicar la migración de Knex antes de servir las nuevas rutas.
- [ ] Al preparar el merge, actualizar los pendientes de comunidad en toFix.md y retirar este plan temporal.
