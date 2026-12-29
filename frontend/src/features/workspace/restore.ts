import { reopenUploads } from "./strategies/UploadStrategy";
import { capabilities } from "../../compatibility";
import { MemfsAccessor } from "../../memfs/MemfsAccessor";
import type { EngineModule } from "../../wasm";
import type { WorkspaceSource } from "./types";
import { reopenFolder } from "./strategies/LocalFolderStrategy";

export async function restoreBatch(source: WorkspaceSource, engine: EngineModule, request = false) {
	try {
		if (source.mode === "upload")
			return source.files.length ? await reopenUploads(source, new MemfsAccessor(engine), request) : null;
		if (!source.input || !source.output || !capabilities.folderExport) return null;
		return await reopenFolder(source, new MemfsAccessor(engine), request);
	} catch (error) {
		return { error: error instanceof Error ? error.message : "Reconnect to restore this batch." };
	}
}

export type RestoredBatch = Awaited<ReturnType<typeof restoreBatch>>;
