import type { OutputEntry } from "./Exporter";

type Snapshot = {
	handle: FileSystemFileHandle;
	size: number;
	lastModified: number;
};

export type Target = {
	path: string;
	source: FileSystemFileHandle;
	existing?: Snapshot;
};

export type Conflict = {
	path: string;
	alternative: string;
	existing: Snapshot;
	incoming: { size: number; lastModified: number };
};

export type Decision = "skip" | "replace" | "rename";
export type Review = {
	folder: string;
	total: number;
	conflicts: Conflict[];
	changed: boolean;
};
export type ResolveConflicts = (review: Review, signal: AbortSignal) => Promise<Decision[] | null>;

export class BlockedPath extends Error {
	readonly path: string;
	constructor(path: string) {
		super("A file and a folder would share the path “" + path + "”.");
		this.path = path;
	}
}

function key(path: string) {
	return path.normalize("NFC").toLowerCase();
}

export function validatePaths(paths: string[]) {
	const reserved = new Set<string>();
	for (const path of paths) {
		const parts = path.split("/");
		if (parts.length > 2 || (parts.length === 2 && parts[0] !== "stats") ||
			parts.some(part => !part || /[\\<>:"|?*]|[. ]$/.test(part) ||
				/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(part) ||
				[...part].some(c => c.charCodeAt(0) < 32))) {
			throw new Error("Invalid export path: " + path);
		}
		if (reserved.has(key(path))) throw new Error("Duplicate export path: " + path);
		reserved.add(key(path));
	}
	if (reserved.has("stats") && paths.some(path => path.startsWith("stats/"))) {
		throw new Error("The batch requires stats as both a file and a folder.");
	}
	return reserved;
}

// Only NotFoundError means the path is free. Never create anything during review.
export async function lookup(root: FileSystemDirectoryHandle, path: string): Promise<Snapshot | undefined> {
	let component = path;
	try {
		let dir = root;
		if (path.startsWith("stats/")) {
			component = "stats";
			dir = await root.getDirectoryHandle("stats");
			component = path;
		}
		const handle = await dir.getFileHandle(path.slice(path.lastIndexOf("/") + 1));
		const { size, lastModified } = await handle.getFile();
		return { handle, size, lastModified };
	} catch (error) {
		if (error instanceof DOMException && error.name === "NotFoundError") return;
		if (error instanceof DOMException && error.name === "TypeMismatchError") {
			throw new BlockedPath(component);
		}
		throw error;
	}
}

export async function alternative(root: FileSystemDirectoryHandle, path: string, reserved: Set<string>, signal: AbortSignal) {
	const dot = path.lastIndexOf(".");
	const split = dot > path.lastIndexOf("/") + 1 ? dot : path.length;
	for (let n = 1; ; n++) {
		signal.throwIfAborted();
		const candidate = path.slice(0, split) + " (" + n + ")" + path.slice(split);
		if (reserved.has(key(candidate))) continue;
		try {
			if (await lookup(root, candidate)) continue;
		} catch (error) {
			if (error instanceof BlockedPath && error.path !== "stats") continue;
			throw error;
		}
		reserved.add(key(candidate));
		return candidate;
	}
}

export async function unchanged(root: FileSystemDirectoryHandle, target: Pick<Target, "path" | "existing">) {
	const before = target.existing;
	const now = await lookup(root, target.path);
	if (!before || !now) return before === now;
	return before.size === now.size && before.lastModified === now.lastModified &&
		before.handle.isSameEntry(now.handle);
}

export async function planFolder(root: FileSystemDirectoryHandle, entries: OutputEntry[],
	signal: AbortSignal, review: ResolveConflicts, changed: boolean) {
	const reserved = validatePaths(entries.map(([path]) => path));
	const conflicts: Conflict[] = [];
	const targets: Target[] = [];
	for (const [path, source] of entries) {
		signal.throwIfAborted();
		const existing = await lookup(root, path);
		targets.push({ path, source, existing });
		if (existing) {
			const { size, lastModified } = await source.getFile();
			conflicts.push({ path, existing, incoming: { size, lastModified },
				alternative: await alternative(root, path, reserved, signal) });
		}
	}
	if (!conflicts.length && !changed) return targets;
	signal.throwIfAborted();
	const actions = await review({ folder: root.name, total: entries.length, conflicts, changed }, signal);
	if (!actions) return null;
	let index = 0;
	const plan: Target[] = [];
	for (const target of targets) {
		if (!target.existing) {
			plan.push(target);
			continue;
		}
		const action = actions[index];
		const conflict = conflicts[index++];
		if (action === "replace") plan.push(target);
		else if (action === "rename") plan.push({ source: target.source, path: conflict.alternative });
		else if (action !== "skip") throw new Error("Incomplete conflict review.");
	}
	return plan;
}
