import { FolderResults, type FolderOptions, type AskBeforeWrite } from "../storage/LocalFolder";
import { MemfsAccessor } from "../memfs/MemfsAccessor";
import { OutputStorage } from "../storage/OutputStorage";
import type { ImageItem } from "../types";
import type { EngineModule } from "../wasm";

export class PipelineError extends Error {}
export class StorageError extends Error {}

export type ProcessingRequest = {
	engine: EngineModule;
	memfs: MemfsAccessor;
	document: string;
	signal: AbortSignal;
	onWarning: (message: string) => void;
};

type Schedule = ProcessingRequest & {
	folder?: FolderOptions;
	ask: AskBeforeWrite;
	images: ImageItem[];
	onProgress: (items: ImageItem[], completed: number) => void;
};

type Job = Schedule | (ProcessingRequest & {
	images: [ImageItem];
	folder?: never;
	ask?: never;
	onProgress?: never;
});

export async function runBatch(schedule: Schedule) {
	const { storage } = await runJob(schedule);
	return storage;
}

// Both operations share the same WASM scratch directories within a tab.
const active = Symbol.for("batchpix.processing");

export async function runJob(schedule: Job) {
	const engine = schedule.engine as EngineModule & { [active]?: boolean };
	const { signal } = schedule;
	signal.throwIfAborted();
	if (engine[active]) throw new Error("The image engine is busy.");
	engine[active] = true;
	try {
		return await execute(schedule);
	} finally {
		delete engine[active];
	}
}

// The selection is a fixed queue. Only advance once the current image and
// statistics have reached the selected destination and all temporary files have been removed.
async function execute({
	engine, memfs, document, images, signal, onWarning, onProgress, folder, ask,
}: Job) {
	const result = engine.createPipeline(document, images.map(image => image.name));
	if ("error" in result) throw new PipelineError(result.error);

	const { pipeline, outputs, warnings } = result;
	let storage: OutputStorage | undefined;
	try {
		if (warnings) onWarning(warnings);
		const direct = folder && new FolderResults(folder, outputs, ask);
		try {
			if (!folder) storage = await OutputStorage.create();
		} catch (error) {
			if (error instanceof DOMException && error.name === "QuotaExceededError") throw error;
			throw new StorageError(error instanceof Error ? error.message : String(error));
		}
		const items = images.map<ImageItem>((image, index) => ({
			...image, processedName: outputs[index], processed: null, statistics: undefined,
		}));
		onProgress?.(items.slice(), 0);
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
				if (direct) {
					const files = await direct.save(memfs.outputs(), signal);
					const processed = files.get(outputs[index]);
					if (!processed) throw new Error("Missing result for " + image.name);
					// Live writes reuse a handle. Give the preview a fresh source on each write.
					items[index] = {
						...image,
						processedName: processed.name,
						statistics: files.get("stats/" + outputs[index] + "_stats.json"),
						processed: { name: processed.name, getFile: () => processed.getFile() },
					};
				} else if (storage) {
					const statistics = await storage.save(memfs.outputs());
					items[index] = { ...image, statistics, processed: storage.image(outputs[index]) };
				}
			} finally {
				memfs.clearTemporaryFiles();
			}
			signal.throwIfAborted();
			onProgress?.(items.slice(), index + 1);
		}
		return { storage: storage ?? null, items };
	} catch (error) {
		await storage?.dispose().catch(console.warn);
		throw error;
	} finally {
		pipeline.delete();
	}
}
