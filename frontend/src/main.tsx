import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { loadWorkspace } from "./features/workspace/repository";
import { restoreBatch } from "./features/workspace/restore";
import App from "./App";
import "./workspace.css";
import "./mobile.css";
import { initEngine } from "./engineInitializers/initEngine";
import { isDemo } from "./config";
import { capabilities, startupIssues } from "./compatibility";
import { StartupError } from "./components/StartupError";

const root = createRoot(document.getElementById("root")!);

async function boot() {
	if (isDemo && !capabilities.isolated && navigator.serviceWorker && !navigator.serviceWorker.controller) {
		try {
			await navigator.serviceWorker.register(import.meta.env.BASE_URL + "coi-serviceworker.js");
			await navigator.serviceWorker.ready;
			location.reload();
			return;
		} catch (error) {
			console.warn("Could not enable cross-origin isolation", error);
		}
	}

	const issues = await startupIssues();
	if (issues.length) {
		root.render(<StartupError issues={issues} />);
		return;
	}

	const [module, workspace] = await Promise.all([initEngine(), loadWorkspace()]);
	const restored = await restoreBatch(workspace.source, module);
	root.render(
		<StrictMode>
			<App restored={restored} workspace={workspace} engine={module} />
		</StrictMode>,
	);
}
boot().catch((error) => {
	console.error(error);
	root.render(<StartupError issues={[{
		title: "Engine initialization failed",
		detail: error instanceof Error ? error.message : "Reload the page to retry loading the engine.",
	}]} />);
});
