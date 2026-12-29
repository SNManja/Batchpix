import type { FolderOptions } from "../../storage/LocalFolder";

export type AutomationMode = "preview" | "process";
export type EditorSettings = { text: string; advanced: boolean; live: boolean; automation?: AutomationMode };

export function automationMode(editor: EditorSettings): AutomationMode {
	// Older enabled switches ran the full batch.
	if (editor.automation === undefined && editor.live) return "process";
	return editor.automation === "process" ? "process" : "preview";
}
export type UploadWorkspace = {
	mode: "upload";
	files: {
		name: string;
		handle: FileSystemFileHandle | null;
		size: number;
		lastModified: number;
	}[];
	selectedImageId: string | null;
};
export type LocalFolderWorkspace = Omit<FolderOptions, "input" | "output"> & {
	mode: "folder";
	input: FileSystemDirectoryHandle | null;
	output: FileSystemDirectoryHandle | null;
	excludedFiles: string[];
	entries?: { id: string; result: string | null }[];
	selectedImageId: string | null;
};
export type WorkspaceSource = UploadWorkspace | LocalFolderWorkspace;
export type Workspace = {
	version: 1;
	updatedAt: number;
	editor: EditorSettings;
	source: WorkspaceSource;
};
