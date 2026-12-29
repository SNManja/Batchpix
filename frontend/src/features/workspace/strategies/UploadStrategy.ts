import type { MemfsAccessor } from "../../../memfs/MemfsAccessor";
import { requestAccess } from "../permissions";
import { handleFor, openFile } from "../uploadFiles";
import type { ImageItem } from "../../../types";
import type { UploadWorkspace } from "../types";
import type { WorkspaceStrategy } from "./WorkspaceStrategy";

export const uploadStrategy: WorkspaceStrategy<UploadWorkspace, ImageItem[]> = {
	clear: () => ({ mode: "upload", files: [], selectedImageId: null }),
	save(images) {
		const files = images.flatMap(({ name, original }) =>
			original instanceof File
				? [{ name, handle: handleFor(original) }]
				: [],
		);
		return { ...this.clear(), files };
	},
	restore(record) {
		if (!Array.isArray(record.files) || !record.files.every(file =>
			typeof file?.name === "string" &&
			(file.handle === null || file.handle?.kind === "file")
		)) return this.clear();
		return record;
	},
};

export async function reopenUploads(record: UploadWorkspace, memfs: MemfsAccessor, request: boolean) {
	const files: File[] = [];
	const missing: string[] = [];
	let blocked = 0;
	for (const entry of record.files) {
		const handle = entry.handle;
		if (!handle) {
			missing.push(entry.name);
			continue;
		}
		try {
			if (request) await requestAccess(handle, "read");
			else {
				const access = handle as FileSystemFileHandle & { queryPermission?(): Promise<PermissionState> };
				if (access.queryPermission && await access.queryPermission() !== "granted") {
					blocked++;
					missing.push(entry.name);
					continue;
				}
			}
			files.push(await openFile(handle));
		} catch (error) {
			if (error instanceof DOMException && error.name === "NotAllowedError") blocked++;
			missing.push(entry.name);
		}
	}
	if (blocked && !files.length && !request) throw new Error("Allow access to reopen the last upload.");
	const { items, unsupported, duplicates, invalidPpm } = await memfs.uploadFiles(files, []);
	return { items, session: null, missing: missing.concat(unsupported, duplicates, invalidPpm) };
}
