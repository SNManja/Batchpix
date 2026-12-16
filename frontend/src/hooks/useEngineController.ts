import type { ShowToast } from "./useToast";
import { getOutputFormats, hasPotentialNameConflict } from "../imageFormats";
import { useEffect, useMemo, useRef, useState } from "react";
import { MemfsAccessor, type OutputOptions } from "../memfs/MemfsAccessor";
import { pipelineError } from "../components/Pipeline/pipelineValidation";
import type { EngineStatus, ImageItem } from "../types";
import type { EngineModule } from "../wasm";

declare global {
	interface Window {
		onEngineReady?: (warnings: string) => boolean;
		onEngineFinished?: () => void;
		onEngineError?: (msg?: string) => void;
	}
}

type UseEngineControllerResult = {
	images: ImageItem[];
	potentialNameConflict: boolean;
	engineStatus: EngineStatus;
	engineError: string | null;
	handleUploadFiles: (files: FileList | null) => Promise<void>;
	downloadOutputFolder: () => Promise<void>;
	deleteAllImages: () => boolean;
	deleteImage: (id: string) => boolean;
	busy: boolean;
	handleEngineStart: (jsonPipeline: string) => void;
};

export function useEngineController(
	engine: EngineModule,
	showToast: ShowToast,
): UseEngineControllerResult {
	const [images, setImages] = useState<ImageItem[]>([]);
	const potentialNameConflict = useMemo(() => hasPotentialNameConflict(images), [images]);
	const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
	const [engineError, setEngineError] = useState<string | null>(null);

	const [transferring, setTransferring] = useState(true);
	const busy = transferring || engineStatus === "processing";
	const memfs = useMemo(() => new MemfsAccessor(engine), [engine]);
	const pendingOutput = useRef<OutputOptions | null>(null);
	const outputRef = useRef<OutputOptions>({});
	const imagesRef = useRef<ImageItem[]>([]);

	useEffect(() => {
		imagesRef.current = images;
	}, [images]);

	// 1) Bootstrap inicial
	useEffect(() => {
		if (!engine) return;

		let cancelled = false;

		(async () => {
			try {
				const items = await memfs.buildImageItemsFromOriginals();
				if (!cancelled) {
					setImages(items);
				}
			} catch (err) {
				console.error("Failed to build image items:", err);
			} finally {
				if (!cancelled) setTransferring(false);
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [engine, memfs]);

	// 2) Callbacks globales del engine
	useEffect(() => {
		if (!engine) return;

		// WASM calls this synchronously only after validating the entire batch.
		function onReady(warnings: string) {
			const options = pendingOutput.current;
			if (!options) return false;
			pendingOutput.current = null;
			try {
				outputRef.current = options;
				clearPreviousResults();
				if (warnings) showToast({ type: "warning", title: "Pipeline warnings", message: warnings });
				return true;
			} catch (err) {
				console.error("Failed to clear previous results", err);
				return false;
			}
		}

		function clearPreviousResults() {
			memfs.clearOutputFiles();
			const originals = imagesRef.current.map((image) => {
				memfs.revokeObjectURL(image.processedURL);
				return {
					...image,
					processedPath: memfs.processedPathFor(image.originalPath, outputRef.current),
					hasProcessedFile: false,
					processedURL: null,
				};
			});
			imagesRef.current = originals;
			setImages(originals);
		}

		async function onFinished() {
			try {
				const updated: ImageItem[] = await memfs.refreshImageItems(
					imagesRef.current,
					outputRef.current,
				);

				setImages(updated);
				setEngineStatus("idle");
			} catch (err) {
				onError("Failed to refresh processed images");
				console.error(
					"Failed to refresh images after engine finished:",
					err,
				);
			}
		}

		function onError(msg?: string) {
			if (pendingOutput.current) {
				pendingOutput.current = null;
				setEngineStatus("idle");
				showToast({ type: "error", title: "Pipeline rejected", message: msg ?? "Engine error" });
				return;
			}
			console.error("engine error", msg);
			setEngineStatus("error");
			setEngineError(msg ?? "Engine error");
		}

		window.onEngineReady = onReady;
		window.onEngineFinished = onFinished;
		window.onEngineError = onError;

		return () => {
			delete window.onEngineReady;
			delete window.onEngineFinished;
			delete window.onEngineError;
		};
	}, [engine, memfs, showToast]);

	async function handleUploadFiles(files: FileList | null) {
		if (busy || !files || files.length === 0) return;
		setTransferring(true);

		try {
			const { items, duplicates, unsupported, invalidPpm } = await memfs.uploadFiles(files);
			if (invalidPpm.length) {
				showToast({
					type: "warning",
					title: invalidPpm.length === 1 ? "Invalid PPM skipped" : `${invalidPpm.length} invalid PPM files skipped`,
					message: `${invalidPpm.slice(0, 3).join(", ")}${invalidPpm.length > 3 ? "…" : ""}. Use a complete binary P6 image.`,
				});
			}
			if (unsupported.length) {
				showToast({
					type: "warning",
					title: unsupported.length === 1 ? "Unsupported file skipped" : `${unsupported.length} unsupported files skipped`,
					message: `${unsupported.slice(0, 3).join(", ")}${unsupported.length > 3 ? "…" : ""}. Use PNG, JPEG or PPM.`,
				});
			}
			if (duplicates.length) {
				showToast({
					type: "warning",
					title: duplicates.length === 1
						? "Image already loaded"
						: `${duplicates.length} duplicates skipped`,
					message: duplicates.length === 1
						? `${duplicates[0]} was skipped.`
						: "Kept the first image with each name.",
				});
			}

			if (items.length > 0) {
				setImages((prev) => [...prev, ...items]);
			}
		} catch (err) {
			console.error("Upload failed:", err);
			showToast({
				type: "error",
				title: "Upload failed",
				message: err instanceof Error ? err.message : String(err),
			});
		} finally {
			setTransferring(false);
		}
	}

	function formattedTimestamp(): string {
		const d = new Date();
		const pad = (n: number, w = 2) => String(n).padStart(w, "0");

		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
			d.getDate(),
		)}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(
			d.getSeconds(),
		)}-${pad(d.getMilliseconds(), 3)}`;
	}

	async function downloadOutputFolder() {
		if (busy) return;
		setTransferring(true);
		try {
			await memfs.zipOutputFolder(`output-${formattedTimestamp()}.zip`);
		} catch (error) {
			showToast({
				type: "error",
				title: "Download failed",
				message: error instanceof Error ? error.message : "Try downloading again.",
			});
		} finally {
			setTransferring(false);
		}
	}

	function deleteImage(id: string): boolean {
		if (busy) return false;
		const image = images.find((item) => item.id === id);
		if (!image) return false;
		const remaining = images.filter((item) => item.id !== id);
		try {
			memfs.deleteImage(image, remaining);
			imagesRef.current = remaining;
			setImages(remaining);
			if (!remaining.length) {
				outputRef.current = {};
				setEngineError(null);
				setEngineStatus("idle");
			}
			return true;
		} catch (error) {
			console.error("Failed to remove image", error);
			showToast({ type: "error", title: "Couldn’t remove image", message: image.name });
			return false;
		}
	}

	function deleteAllImages(): boolean {
		if (busy) return false;
		try {
			memfs.clearOutputFiles();
			memfs.clearInputFiles();
			memfs.revokeAll();
			outputRef.current = {};
			imagesRef.current = [];
			setImages([]);
			setEngineError(null);
			setEngineStatus("idle");
			return true;
		} catch (err) {
			console.error("Failed to delete all images:", err);
			setEngineError("Failed to clear images");
			setEngineStatus("error");
			return false;
		}
	}

	function handleEngineStart(jsonPipeline: string) {
		if (busy || pipelineError(jsonPipeline, getOutputFormats(engine))) return;

		try {
			const run = engine?.run_pipeline?.bind(engine) ??
				engine?.cwrap?.("run_pipeline", null, ["string"]);
			if (typeof run !== "function") {
				throw new Error("run_pipeline not available on engine");
			}

			const { output_suffix, output_extension } = JSON.parse(jsonPipeline);
			const options = { output_suffix, output_extension };
			if (potentialNameConflict) {
				const owners = new Map<string, string>();
				for (const { originalPath, name } of images) {
					const path = memfs.processedPathFor(originalPath, options);
					const previous = owners.get(path);
					if (previous !== undefined) {
						const output = path.slice(path.lastIndexOf("/") + 1);
						showToast({
							type: "warning",
							title: "Output filename conflict",
							message: `${previous} and ${name} would both generate ${output}. Use Auto or rename one of the files.`,
						});
						return;
					}
					owners.set(path, name);
				}
			}
			pendingOutput.current = options;
			setEngineStatus("processing");
			setEngineError(null);
			run(jsonPipeline);
		} catch (err) {
			pendingOutput.current = null;
			console.error("Processing failed:", err);
			setEngineStatus("error");
			setEngineError(err instanceof Error ? err.message : "Processing failed");
		}
	}

	return {
		busy,
		images,
		potentialNameConflict,
		engineStatus,
		engineError,
		handleUploadFiles,
		downloadOutputFolder,
		deleteImage,
		deleteAllImages,
		handleEngineStart,
	};
}
