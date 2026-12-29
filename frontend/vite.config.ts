import {fileURLToPath} from "node:url";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const creaturesDir = fileURLToPath(new URL("../packages/pixel-creatures/src", import.meta.url));

export default defineConfig({
	resolve: {
		alias: { "@batchpix/pixel-creatures": fileURLToPath(new URL("../packages/pixel-creatures/src/index.ts", import.meta.url)) },
		dedupe: ["react","react-dom"],
	},
	plugins: [
		{
			name: "watch-pixel-creatures",
			configureServer(server) {
				// The shared renderer lives outside Vite's frontend root.
				server.watcher.add(creaturesDir);
			},
		},
		react({
			babel: {
				plugins: [["babel-plugin-react-compiler"]],
			},
		}),
		{
			name: "batchpix-wasm",
			apply: "build",
			buildStart() {
				for (const fileName of ["wasm/engine.js", "wasm/engine.wasm", "wasm/engine.data"]) {
					this.emitFile({
						type: "asset",
						fileName,
						source: readFileSync(new URL(fileName, import.meta.url)),
					});
				}
			},
		},
		{
			name: "coop-coep-headers",
			configureServer(server: unknown) {
				const s = server as {
					middlewares: { use: (fn: unknown) => void };
				};
				s.middlewares.use(
					(_req: unknown, res: unknown, next: unknown) => {
						const r = res as {
							setHeader: (k: string, v: string) => void;
						};
						const n = next as () => void;
						r.setHeader(
							"Cross-Origin-Opener-Policy",
							"same-origin",
						);
						r.setHeader(
							"Cross-Origin-Embedder-Policy",
							"require-corp",
						);
						n();
					},
				);
			},
			configurePreviewServer(server: unknown) {
				const s = server as {
					middlewares: { use: (fn: unknown) => void };
				};
				s.middlewares.use(
					(_req: unknown, res: unknown, next: unknown) => {
						const r = res as {
							setHeader: (k: string, v: string) => void;
						};
						const n = next as () => void;
						r.setHeader(
							"Cross-Origin-Opener-Policy",
							"same-origin",
						);
						r.setHeader(
							"Cross-Origin-Embedder-Policy",
							"require-corp",
						);
						n();
					},
				);
			},
		},
	],
	server: {
		fs: {allow: [".", "../packages/pixel-creatures"]},
		proxy: {
			"/api": {
				target: "http://localhost:5500",
				changeOrigin: true,
			},
		},
	},
});
