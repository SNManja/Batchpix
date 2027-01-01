import { alternative, lookup, unchanged, validatePaths, type Target } from "../export/folderPlan";
import { imageFormats } from "../imageFormats";
import type { MemfsAccessor } from "../memfs/MemfsAccessor";
import type { OutputFile } from "./OutputStorage";

type Directory = FileSystemDirectoryHandle;
export type FolderOptions = {
	input: Directory;
	output: Directory;
	recursive: boolean;
	conflicts: "rename" | "overwrite" | "ask";
};

export async function pickFolder(kind: "input" | "output") {
	const picker = window as Window & {
		showDirectoryPicker?(options: { mode: "read" | "readwrite"; id: string }): Promise<Directory>;
	};
	if (!picker.showDirectoryPicker) throw new Error("This browser does not support local folders.");
	return picker.showDirectoryPicker({
		mode: kind === "input" ? "read" : "readwrite",
		id: "batchpix-" + kind,
	});
}

async function checkPermission(handle: Directory, mode: "read" | "readwrite") {
	const dir = handle as Directory & {
		queryPermission?(options: { mode: string }): Promise<PermissionState>;
	};
	if (dir.queryPermission && (await dir.queryPermission({ mode })) !== "granted") {
		throw new Error("Access expired. Select " + handle.name + " again.");
	}
}

async function* scan(
	root: Directory,
	recursive: boolean,
	prefix = "",
): AsyncGenerator<[string, FileSystemFileHandle]> {
	for await (const [name, handle] of root) {
		if (handle.kind === "directory") {
			if (recursive) yield* scan(handle as Directory, true, prefix + name + "/");
		} else if (imageFormats.input.some((ext) => name.toLowerCase().endsWith(ext))) {
			yield [prefix + name, handle as FileSystemFileHandle];
		}
	}
}

export async function readFolder(options: FolderOptions, memfs: MemfsAccessor, { restoring = false } = {}) {
	const { input, output, recursive } = options;
	await checkPermission(input, "read");
	await checkPermission(output, "readwrite");
	if (await input.isSameEntry(output)) throw new Error("Choose two different folders.");
	if (recursive && (await input.resolve(output)))
		throw new Error("Choose an output folder outside the input tree.");
	const relative = await output.resolve(input);
	if (relative?.[0]?.toLowerCase() === "stats")
		throw new Error("Input overlaps the stats output directory.");

	const sources: [string, FileSystemFileHandle][] = [];
	for await (const source of scan(input, recursive)) sources.push(source);
	sources.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	const names = new Set<string>();
	const items = [];
	for (const [path, handle] of sources) {
		let file: File;
		try {
			file = await handle.getFile();
		} catch (error) {
			if (restoring) continue;
			throw error;
		}
		const { items: [item] } = await memfs.uploadFiles([file], []);
		if (!item) continue;
		// WASM has a flat input directory. Give duplicate stems stable, distinct names.
		const dot = item.name.lastIndexOf(".");
		const stem = item.name.slice(0, dot);
		let unique = stem;
		for (let n = 2; names.has(unique.normalize().toLowerCase()); n++) unique = stem + " (" + n + ")";
		names.add(unique.normalize().toLowerCase());
		items.push({ ...item, id: path, name: unique + item.name.slice(dot), original: handle });
	}
	if (!items.length && !restoring)
		throw new Error(`No supported images found. Choose a folder with supported files (${imageFormats.inputNames}).`);
	return items;
}

export type CollisionChoice = "overwrite" | "rename";
export type AskBeforeWrite = (path: string) => Promise<CollisionChoice>;

// A fresh writer per run keeps numbered copies and "apply to all" scoped to this batch.
export class FolderResults {
	private readonly output: Directory;
	private readonly policy: FolderOptions["conflicts"];
	private readonly ask: AskBeforeWrite;
	private readonly reserved: Set<string>;

	constructor(folder: FolderOptions, outputs: string[], ask: AskBeforeWrite) {
		this.output = folder.output;
		this.policy = folder.conflicts;
		this.ask = ask;
		this.reserved = validatePaths(outputs);
	}

	async save(outputs: Iterable<OutputFile>, signal: AbortSignal) {
		const files = new Map<string, FileSystemFileHandle>();
		for (const { name, stats, bytes } of outputs) {
			signal.throwIfAborted();
			const path = stats ? "stats/" + name : name;
			validatePaths([path]);
			const existing = await lookup(this.output, path);
			// Don't hold a cross-tab lock while waiting for a user decision.
			const policy = existing && this.policy === "ask" ? await this.ask(path) : this.policy;
			const handle = await navigator.locks.request("batchpix-folder-write", { signal }, async () => {
				signal.throwIfAborted();
				let target: Pick<Target, "path" | "existing"> = { path, existing };
				if (policy === "rename" && (await lookup(this.output, path))) {
					target = { path: await alternative(this.output, path, this.reserved, signal) };
				}
				const changed = () => new Error("Destination changed. Retry processing: " + target.path);
				if (!(await unchanged(this.output, target))) throw changed();
				let handle = target.existing?.handle;
				if (!handle) {
					const dir = stats
						? await this.output.getDirectoryHandle("stats", { create: true })
						: this.output;
					signal.throwIfAborted();
					handle = await dir.getFileHandle(target.path.slice(target.path.lastIndexOf("/") + 1), {
						create: true,
					});
					const { size, lastModified } = await handle.getFile();
					if (size !== 0) throw changed();
					target.existing = { handle, size, lastModified };
				}
				const writer = await handle.createWritable();
				try {
					signal.throwIfAborted();
					await writer.write(bytes);
					if (!(await unchanged(this.output, target))) throw changed();
					signal.throwIfAborted();
					await writer.close();
				} catch (error) {
					await writer.abort().catch(() => {});
					throw error;
				}
				return handle;
			});
			files.set(path, handle);
		}
		return files;
	}
}
