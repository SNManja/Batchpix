import { localFolderStrategy } from "./strategies/LocalFolderStrategy";
import { uploadStrategy } from "./strategies/UploadStrategy";
import type { Workspace, WorkspaceSource } from "./types";

export const strategies = { folder: localFolderStrategy, upload: uploadStrategy };

export function migrateWorkspace(editor: unknown, mode: unknown, selection: unknown): Workspace {
	if (mode !== "folder" && mode !== "upload") {
		try {
			mode = localStorage.getItem("batchpix-source");
		} catch { /* Storage can be disabled. */ }
	}
	const source = mode === "folder" ? strategies.folder.clear() : strategies.upload.clear();
	source.selectedImageId = typeof selection === "string" ? selection : null;
	return restoreWorkspace({ version: 1, updatedAt: Date.now(), editor, source } as Workspace);
}

function restoreSource(source: WorkspaceSource): WorkspaceSource {
	if (source?.mode === "folder") return strategies.folder.restore(source);
	if (source?.mode === "upload") return strategies.upload.restore(source);
	return strategies.upload.clear();
}

export function restoreWorkspace(record: Workspace): Workspace {
	if (record.version !== 1) throw new Error("Unsupported workspace version");
	const editor = record.editor;
	const source = restoreSource(record.source);
	if (typeof source.selectedImageId !== "string") source.selectedImageId = null;
	return {
		version: 1, updatedAt: record.updatedAt,
		editor: typeof editor?.text === "string" && typeof editor.live === "boolean" && typeof editor.advanced === "boolean"
			? editor : { text: "", advanced: false, live: false },
		source,
	};
}
