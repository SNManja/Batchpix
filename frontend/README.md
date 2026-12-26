# Batchpix React app

The demo and full application share this React, TypeScript and Vite frontend. For the standalone demo, run `npm ci --prefix frontend` and `npm run demo` from the repository root.

See [browser requirements](../README.md#browser-requirements) for processing and ZIP export support.

## Local development

Run these commands from the repository root with Node.js 22.12 or newer, npm and Docker Compose installed.

```sh
npm ci --prefix frontend
npm run dev
```

Open [Batchpix](http://localhost:5173). The root script starts PostgreSQL and Fastify with Docker Compose, then launches Vite. Vite proxies `/api` to port 5500. Stop Vite with Ctrl+C and run `npm run dev:down` to stop the containers.

## Browser engine

[main.tsx](src/main.tsx) waits for [initEngine](src/engineInitializers/initEngine.ts) before mounting React. The [WASM bundle](wasm/) ships with the repository. Follow the [rebuild instructions](../README.md#rebuild-webassembly) after changing C++ or the preloaded assets.

## Build and preview

From the repository root, compile TypeScript and bundle the app. Vite serves the engine files directly in development. The production build includes the original worker script, WebAssembly module and data bundle in `dist/wasm/`.

```sh
npm run build
npm run preview --prefix frontend
```

The Vite preview server provides the cross-origin isolation headers required for WebAssembly threads. It does not proxy the API. Use the development command above to test accounts and presets. A deployment needs the same headers and an API route.

See the [architecture guide](../ARCHITECTURE.md) for the editor, batch processing and preset flows.
