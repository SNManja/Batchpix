import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./workspace.css";
import { initEngine } from "./engineInitializers/initEngine";
import { isDemo } from "./config";

async function boot() {
	if (isDemo && !window.crossOriginIsolated) {
		if (!navigator.serviceWorker || navigator.serviceWorker.controller) {
			throw new Error("WASM threads require isolation. Use HTTPS or localhost and enable service workers.");
		}
		await navigator.serviceWorker.register(import.meta.env.BASE_URL + "coi-serviceworker.js");
		await navigator.serviceWorker.ready;
		location.reload();
		return;
	}
	const module = await initEngine();
	createRoot(document.getElementById("root")!).render(
		<StrictMode>
			<App engine={module} />
		</StrictMode>,
	);
}
boot().catch((error) => {
	console.error(error);
	document.getElementById("root")!.textContent = "Couldn’t start Batchpix. " + error.message;
});
