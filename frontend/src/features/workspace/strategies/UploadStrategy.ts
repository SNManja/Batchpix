import type { ImageItem } from "../../../types";
import type { UploadWorkspace } from "../types";
import type { WorkspaceStrategy } from "./WorkspaceStrategy";

export const uploadStrategy: WorkspaceStrategy<UploadWorkspace, ImageItem[]> = {
	clear: () => ({ mode: "upload", files: [], selectedImageId: null }),
	save(images) {
		const files = images.flatMap(({ name, original }) =>
			original instanceof File
				? [{ name, size: original.size, lastModified: original.lastModified, handle: null }]
				: [],
		);
		return { ...this.clear(), files };
	},
	restore(record) {
		if (!Array.isArray(record.files) || !record.files.every(file =>
			typeof file?.name === "string" && Number.isFinite(file.size) && Number.isFinite(file.lastModified) &&
			(file.handle === null || file.handle?.kind === "file")
		)) return this.clear();
		return record;
	},
};
