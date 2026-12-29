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
		const paired = record.input === null && record.output === null ||
			record.input?.kind === "directory" && record.output?.kind === "directory";
		if (!paired || typeof record.recursive !== "boolean" ||
			!["ask", "rename", "overwrite"].includes(record.conflicts) ||
			!Array.isArray(record.excludedFiles) || !record.excludedFiles.every(path => typeof path === "string"))
			return this.clear();
		return record;
	},
};
