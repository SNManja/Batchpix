import { MemfsAccessor } from "../memfs/MemfsAccessor";
import { OutputStorage } from "../storage/OutputStorage";
import type { ImageItem } from "../types";
import type { EngineModule } from "../wasm";

export class PipelineError extends Error {}
export class StorageError extends Error {}

type Schedule = {
	engine: EngineModule;
	memfs: MemfsAccessor;
	document: string;
	images: ImageItem[];
	signal: AbortSignal;
	onWarning: (message: string) => void;
	onProgress: (items: ImageItem[], completed: number) => void;
};

// The selection is a fixed queue. Only advance once the current image and
// statistics have reached OPFS and all temporary files have been removed.
export async function runBatch({
	engine, memfs, document, images, signal, onWarning, onProgress,
}: Schedule) {
	const result = engine.createPipeline(document, images.map(image => image.name));
	if ("error" in result) throw new PipelineError(result.error);

	const { pipeline, outputs, warnings } = result;
	let storage: OutputStorage | undefined;
	try {
		if (warnings) onWarning(warnings);
		try {
			storage = await OutputStorage.create();
		} catch (error) {
			if (error instanceof DOMException && error.name === "QuotaExceededError") throw error;
			throw new StorageError(error instanceof Error ? error.message : String(error));
		}
		const items = images.map<ImageItem>((image, index) => ({
			...image, processedName: outputs[index], processed: null,
		}));
		onProgress(items.slice(), 0);
		for (const [index, image] of items.entries()) {
			signal.throwIfAborted();
			try {
				await memfs.loadInput(image);
				signal.throwIfAborted();
				await new Promise<void>((resolve, reject) => {
					engine.processImage(pipeline, image.name, error =>
						error ? reject(new Error(error)) : resolve());
				});
				signal.throwIfAborted();
				await storage.save(memfs.outputs());
				items[index] = { ...image, processed: storage.image(outputs[index]) };
			} finally {
				memfs.clearTemporaryFiles();
			}
			signal.throwIfAborted();
			onProgress(items.slice(), index + 1);
		}
		return storage;
	} catch (error) {
		await storage?.dispose().catch(console.warn);
		throw error;
	} finally {
		pipeline.delete();
	}
}
