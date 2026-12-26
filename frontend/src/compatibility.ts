import { createWorkspace } from "./storage/workspace";

function supportsSharedMemory() {
	if (typeof SharedArrayBuffer !== "function" || typeof WebAssembly !== "object") return false;
	try {
		const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
		return memory.buffer instanceof SharedArrayBuffer;
	} catch {
		return false;
	}
}

// Optional capabilities are checked again when the user opens the feature.
export const capabilities = {
	secure: window.isSecureContext,
	wasm: typeof WebAssembly === "object" && typeof WebAssembly.instantiate === "function",
	isolated: window.crossOriginIsolated,
	sharedMemory: supportsSharedMemory(),
	workers: typeof Worker === "function",
	locks: typeof navigator.locks?.request === "function",
	sessionIds: typeof crypto.randomUUID === "function",
	storage: typeof navigator.storage?.getDirectory === "function" &&
		typeof FileSystemFileHandle !== "undefined" &&
		typeof FileSystemFileHandle.prototype.createWritable === "function",
	get folderExport() {
		return "showDirectoryPicker" in window && typeof window.showDirectoryPicker === "function";
	},
	get zipExport() {
		return "showSaveFilePicker" in window && typeof window.showSaveFilePicker === "function";
	},
} as const;

export type StartupIssue = { title: string; detail: string };

async function checkWorkspace() {
	const workspace = await createWorkspace();
	try {
		const file = await workspace.directory.getFileHandle("probe", { create: true });
		const writer = await file.createWritable();
		await writer.write("1");
		await writer.close();
	} finally {
		await workspace.dispose();
	}
}

export async function startupIssues(): Promise<StartupIssue[]> {
	const issues: StartupIssue[] = [];
	const c = capabilities;
	if (!c.secure) issues.push({
		title: "Insecure connection",
		detail: "Open Batchpix over HTTPS or on localhost.",
	});
	if (!c.wasm) issues.push({
		title: "WebAssembly unavailable",
		detail: "Use a browser with WebAssembly enabled to run image filters.",
	});
	if (!c.isolated) issues.push({
		title: "Cross-origin isolation required",
		detail: "Allow service workers and reload. If you host Batchpix, check the COOP and COEP headers.",
	});
	if (c.isolated && c.wasm && !c.sharedMemory) issues.push({
		title: "Shared memory unavailable",
		detail: "The engine needs SharedArrayBuffer and shared WebAssembly memory.",
	});
	if (!c.workers) issues.push({
		title: "Web Workers unavailable",
		detail: "Enable Web Workers to run image processing in the background.",
	});
	if (!c.locks) issues.push({
		title: "Web Locks unavailable",
		detail: "Batchpix needs Web Locks to protect results across tabs.",
	});
	if (!c.sessionIds) issues.push({
		title: "Session IDs unavailable",
		detail: "A secure context with crypto.randomUUID is required for each batch.",
	});
	if (!c.storage) issues.push({
		title: "Private file storage unavailable",
		detail: "Use a browser with writable private file storage (OPFS) to store processed images.",
	});
	if (!issues.length) {
		try {
			await checkWorkspace();
		} catch (error) {
			issues.push({
				title: "Cannot write to private storage",
				detail: error instanceof DOMException && error.name === "QuotaExceededError"
					? "Free up disk space and retry."
					: "Allow site storage for Batchpix and check your browser’s privacy settings.",
			});
		}
	}
	return issues;
}
