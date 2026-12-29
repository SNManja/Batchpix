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
			typeof entry?.id === "string" && (entry.result === null || typeof entry.result === "string")))) return this.clear();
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
	const scanned = await readFolder(session, memfs);
	const excluded = new Set(excludedFiles);
	const previous = record.entries && new Map(record.entries.map(entry => [entry.id, entry.result]));
	const items = scanned.filter(item => !excluded.has(item.id) && (!previous || previous.has(item.id)));
	let missing = (previous?.size ?? items.length) - items.length;
	for (const item of items) {
		const name = previous?.get(item.id);
		if (!name) continue;
		try {
			const handle = await output.getFileHandle(name);
			await handle.getFile();
			Object.assign(item, { processedName: name, processed: handle });
		} catch {
			missing++;
		}
	}
	return { session, items, missing };
}
