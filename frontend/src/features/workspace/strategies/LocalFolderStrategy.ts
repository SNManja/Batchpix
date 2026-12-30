import type { MemfsAccessor } from "../../../memfs/MemfsAccessor";
import { readFolder } from "../../../storage/LocalFolder";
import { requestAccess } from "../permissions";
import type { FolderOptions } from "../../../storage/LocalFolder";
import type { LocalFolderWorkspace } from "../types";
import type { WorkspaceStrategy } from "./WorkspaceStrategy";

export const localFolderStrategy: WorkspaceStrategy<LocalFolderWorkspace, FolderOptions | null> = {
	clear: () => ({
		mode: "folder", input: null, output: null, recursive: false, conflicts: "ask",
		excludedFiles: [], selectedImageId: null,
	}),
	save(folder) {
		return { ...this.clear(), ...folder };
	},
	restore(record) {
		if (record.entries !== undefined && (!Array.isArray(record.entries) || !record.entries.every(entry =>
			typeof entry?.id === "string" && (entry.statistics === undefined || typeof entry.statistics === "string") &&
			(entry.result === null || typeof entry.result === "string")))) return this.clear();
		const paired = record.input === null && record.output === null ||
			record.input?.kind === "directory" && record.output?.kind === "directory";
		if (!paired || typeof record.recursive !== "boolean" ||
			!["ask", "rename", "overwrite"].includes(record.conflicts) ||
			!Array.isArray(record.excludedFiles) || !record.excludedFiles.every(path => typeof path === "string"))
			return this.clear();
		return record;
	},
};

export async function reopenFolder(record: LocalFolderWorkspace, memfs: MemfsAccessor, request = false) {
	const { input, output, recursive, conflicts, excludedFiles } = record;
	if (!input || !output) throw new Error("Choose both folders again.");
	if (request) {
		await requestAccess(input, "read");
		await requestAccess(output, "readwrite");
	}
	const session = { input, output, recursive, conflicts, excludedFiles };
	const scanned = await readFolder(session, memfs, { restoring: true });
	const excluded = new Set(excludedFiles);
	const previous = record.entries && new Map(record.entries.map(entry => [entry.id, entry]));
	const items = scanned.filter(item => !excluded.has(item.id) && (!previous || previous.has(item.id)));
	const available = new Set(items.map(item => item.id));
	const missing = (record.entries ?? []).filter(entry => !available.has(entry.id))
		.map(entry => input.name + "/" + entry.id);
	for (const item of items) {
		const entry = previous?.get(item.id);
		const name = entry?.result;
		if (!name) continue;
		try {
			const handle = await output.getFileHandle(name);
			await handle.getFile();
			Object.assign(item, { processedName: name, processed: handle });
		} catch {
			missing.push(output.name + "/" + name);
			continue;
		}
		if (entry.statistics) {
			try {
				const stats = await output.getDirectoryHandle("stats");
				item.statistics = await stats.getFileHandle(entry.statistics);
			} catch {
				missing.push(output.name + "/stats/" + entry.statistics);
			}
		}
	}
	return { session, items, missing };
}
