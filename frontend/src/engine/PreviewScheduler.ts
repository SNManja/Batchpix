import type { ImageItem, PreviewSource } from "../types";
import { PipelineError, runJob, type ProcessingRequest } from "./BatchScheduler";

type PreviewRequest = ProcessingRequest & {
	image: ImageItem;
};

export type PreviewResult = {
	imageId: string;
	document: string;
	result: PreviewSource;
	dispose(): Promise<void>;
};

function previewDocument(document: string) {
	try {
		const parsed = JSON.parse(document);
		if (parsed && typeof parsed === "object" && "statistics" in parsed) {
			delete parsed.statistics;
			return JSON.stringify(parsed);
		}
		return document;
	} catch {
		throw new PipelineError("Invalid pipeline JSON.");
	}
}

// The caller owns the temporary result. Never forward folder settings or publish batch progress.
export async function runPreview({
	engine, memfs, document, image, signal, onWarning,
}: PreviewRequest): Promise<PreviewResult> {
	const { storage, items } = await runJob({
		engine, memfs, document: previewDocument(document), images: [image], signal, onWarning,
	});
	const output = items[0].processed;
	if (!storage) throw new Error("Missing preview storage.");
	try {
		signal.throwIfAborted();
		if (!output) throw new Error("Missing preview result.");
		return { imageId: image.id, document, result: output, dispose: () => storage.dispose() };
	} catch (error) {
		await storage.dispose();
		throw error;
	}
}
