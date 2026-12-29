import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { flushSync } from "react-dom";
import { startOwnership, takeOwnership, relinquish } from "./features/workspace/WorkspaceCoordinator";
import { currentSession } from "./features/workspace/useWorkspacePersistence";
import { migrateWorkspace } from "./features/workspace/WorkspaceService";
import type { Workspace } from "./features/workspace/types";
import { loadWorkspace, replaceWorkspace } from "./features/workspace/repository";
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

	const [module, primary] = await Promise.all([initEngine(), startOwnership()]);
	let generation = 0;

	async function enableAutosave(choice: "restore" | "keep") {
		await takeOwnership(async () => {
			const saved = await loadWorkspace(true);
			if (choice === "restore") await mount(saved);
			else {
				const { editor, source } = currentSession();
				await replaceWorkspace(editor, source);
			}
		});
	}

	async function mount(workspace: Workspace) {
		const restored = await restoreBatch(workspace.source, module);
		// Unmount the temporary editors before enabling writes for the new owner.
		generation++;
		flushSync(() => root.render(
			<StrictMode>
				<App key={generation} enableAutosave={enableAutosave} restored={restored} workspace={workspace} engine={module} />
			</StrictMode>,
		));
	}

	await mount(primary ? await loadWorkspace() : migrateWorkspace(null, "upload", null));
}
boot().catch((error) => {
	relinquish();
	console.error(error);
	root.render(<StartupError issues={[{
		title: "Engine initialization failed",
		detail: error instanceof Error ? error.message : "Reload the page to retry loading the engine.",
	}]} />);
});
