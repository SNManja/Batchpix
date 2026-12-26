import type { Exporter } from "./Exporter";
import { planFolder, unchanged, type ResolveConflicts, type Target } from "./folderPlan";

type DirectoryPicker = (options: { mode: "readwrite"; id: string }) => Promise<FileSystemDirectoryHandle>;

export function folderExporter(review: ResolveConflicts): Exporter {
	return {
		async export(entries, { signal, onProgress, onPhase }) {
			const browser = window as Window & { showDirectoryPicker?: DirectoryPicker };
			if (!browser.showDirectoryPicker) throw new Error("Folder export is unavailable in this browser.");
			signal.throwIfAborted();
			let root;
			try {
				root = await browser.showDirectoryPicker({ mode: "readwrite", id: "batchpix-export" });
			} catch (error) {
				if (error instanceof DOMException && error.name === "AbortError") return null;
				throw error;
			}

			const batch = [...entries];
			let plan;
			let changed = false;
			do {
				onPhase("checking");
				plan = await planFolder(root, batch, signal, review, changed);
				if (!plan) return null;
				onPhase("checking");
				changed = false;
				for (const target of plan) {
					signal.throwIfAborted();
					if (!await unchanged(root, target)) {
						changed = true;
						break;
					}
				}
			} while (changed);
			signal.throwIfAborted();
			onPhase("writing", plan.length);
			let completed = 0;
			for (const target of plan) {
				try {
					await copyFile(root, target, signal);
				} catch (error) {
					signal.throwIfAborted();
					const message = error instanceof Error ? error.message : "Copy failed.";
					throw new Error(target.path + " — " + message, { cause: error });
				}
				onProgress(++completed);
			}
			return { name: root.name };
		},
	};
}

async function copyFile(root: FileSystemDirectoryHandle, target: Target, signal: AbortSignal) {
	const { path, source, existing } = target;
	const changed = () => new Error("Destination changed. Review the folder and retry.");
	signal.throwIfAborted();
	const file = await source.getFile();
	signal.throwIfAborted();
	if (!await unchanged(root, target)) throw changed();

	let expected = existing;
	if (!expected) {
		signal.throwIfAborted();
		const dir = path.startsWith("stats/")
			? await root.getDirectoryHandle("stats", { create: true }) : root;
		signal.throwIfAborted();
		const handle = await dir.getFileHandle(path.slice(path.lastIndexOf("/") + 1), { create: true });
		// Creation is not exclusive. Reject any unexpected content on a new path.
		const { size, lastModified } = await handle.getFile();
		if (size !== 0) throw changed();
		expected = { handle, size, lastModified };
	}

	signal.throwIfAborted();
	const writer = await expected.handle.createWritable();
	try {
		await file.stream().pipeTo(writer, { signal, preventClose: true });
		// The old contents remain visible until close. Abort if they changed during the copy.
		if (!await unchanged(root, { ...target, existing: expected })) throw changed();
		signal.throwIfAborted();
		await writer.close();
	} catch (error) {
		await writer.abort().catch(() => {});
		throw error;
	}
}
