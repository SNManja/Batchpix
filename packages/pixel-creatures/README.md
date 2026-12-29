# Pixel creatures

The React editor and the Node renderer use the same 32 × 32 drawing instructions. The package does not read cookies, call APIs or write browser storage.

- `src/index.ts` exposes the React editor. Its host supplies the initial character, recent colors and callbacks. Batchpix loads it on demand from `frontend/src/features/avatars`.
- `src/core.ts` exposes the portrait, generator and versioned codec. The persisted representation uses stable IDs, RGB hex colors and a scene ID or RGB background. Keep IDs stable across display changes. For incompatible changes, add a codec version and retain the old decoder.
- `backend/src/avatars/providers/registry.js` selects the provider, validates the entire configuration and renders a PNG from trusted drawing instructions. Register new providers there and in the frontend editor adapter. Display components only consume an image URL.
- The profile references one current image. The PostgreSQL adapter replaces the previous bytes within the same transaction that increments the revision. An old URL may remain in a browser cache for one day.

From the repository root, run `npm ci --prefix frontend` and `npm ci --prefix backend`. Vite reads the package sources. The backend bundles the core on install and before tests. After changing the renderer, run `npm --prefix backend run build:creatures` and restart Node or rebuild the web container with Docker Compose.

Run `npm test --prefix backend` with `BATCHPIX_TEST_DATABASE_URL` pointing at a dedicated PostgreSQL test database. With the full frontend running and Playwright available, run `node --test frontend/tests/browser/avatars.cjs` with the same test database. This uses an isolated schema and a test session.
