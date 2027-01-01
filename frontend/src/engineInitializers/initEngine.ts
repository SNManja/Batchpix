// src/engineInitializers/initEngine.ts
import { initImageFormats } from "../imageFormats";
import type { EngineInitOptions, EngineModule } from "../wasm.d";

// Initialize the Emscripten engine bundle and return a typed Module.
export async function initEngine(): Promise<EngineModule> {
	const base = new URL(import.meta.env.BASE_URL + "wasm/", document.baseURI);
	const script = new URL("engine.js", base).href;
	// Load the original classic script for both the main thread and workers.
	await new Promise<void>((resolve, reject) => {
		const tag = document.createElement("script");
		tag.src = script;
		tag.onload = () => resolve();
		tag.onerror = () => reject(new Error("Failed to load the processing engine."));
		document.head.appendChild(tag);
	});
	const { createEngine } = window as Window & {
		createEngine?: (options: EngineInitOptions) => Promise<EngineModule>;
	};
	if (!createEngine) throw new Error("Engine factory unavailable.");
	const engine = await createEngine({
		mainScriptUrlOrBlob: script,
		locateFile: (path) => new URL(path, base).href,
	});
	initImageFormats(engine);
	return engine;
}
