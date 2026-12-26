import { zipExporter } from "../export/ZipExporter";
import { PipelineError, StorageError, runBatch } from "../engine/BatchScheduler";
import type { OutputStorage } from "../storage/OutputStorage";
import { cleanAbandonedSessions } from "../storage/workspace";
import type { ShowToast } from "./useToast";
import { hasPotentialNameConflict } from "../imageFormats";
import { useEffect, useMemo, useRef, useState } from "react";
import { MemfsAccessor } from "../memfs/MemfsAccessor";
import type { EngineStatus, ImageItem } from "../types";
import type { EngineModule } from "../wasm";

type UseEngineControllerResult = {
	images: ImageItem[];
	potentialNameConflict: boolean;
	engineStatus: EngineStatus;
	engineError: string | null;
	handleUploadFiles: (files: FileList | null) => Promise<void>;
	downloadOutputFolder: () => Promise<void>;
	deleteAllImages: () => Promise<boolean>;
	deleteImage: (id: string) => Promise<boolean>;
	busy: boolean;
	completed: number;
	exportTotal: number;
	cancelOperation: () => void;
	handleEngineStart: (jsonPipeline: string) => void;
};

export function useEngineController(
	engine: EngineModule,
	showToast: ShowToast,
): UseEngineControllerResult {
	const memfs = useMemo(() => new MemfsAccessor(engine), [engine]);
	const [images, setImages] = useState<ImageItem[]>(() => memfs.examples());
	const potentialNameConflict = useMemo(() => hasPotentialNameConflict(images), [images]);
	const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
	const [engineError, setEngineError] = useState<string | null>(null);

	const [transferring, setTransferring] = useState(false);
	const [exportTotal, setExportTotal] = useState(0);
	const busy = exportTotal > 0 || transferring || engineStatus === "processing";
	const storage = useRef<OutputStorage | null>(null);
	const active = useRef<AbortController | null>(null);
	const [completed, setCompleted] = useState(0);

	useEffect(() => {
		void cleanAbandonedSessions().catch(error => console.warn("Workspace cleanup unavailable", error));
		return () => {
			active.current?.abort();
			void storage.current?.dispose().catch(console.warn);
		};
	}, []);

	async function handleUploadFiles(files: FileList | null) {
		if (busy || !files || files.length === 0) return;
		setTransferring(true);

		try {
			const { items, duplicates, unsupported, invalidPpm } = await memfs.uploadFiles(files, images);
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
		if (busy || active.current) return;
		const results = storage.current;
		if (!results?.size) {
			showToast({ type: "warning", title: "No results", message: "Process images before downloading." });
			return;
		}
		const controller = new AbortController();
		active.current = controller;
		setCompleted(0);
		setExportTotal(results.size);
		try {
			const saved = await zipExporter.export(results.entries(), {
				suggestedName: "output-" + formattedTimestamp(),
				signal: controller.signal,
				onProgress: setCompleted,
			});
			if (saved) {
				showToast({
					type: "success",
					title: "Export completed",
					message: `Saved ${saved.name}`,
				});
			}
		} catch (error) {
			if (controller.signal.aborted) return;
			showToast({
				type: "error",
				title: "Download failed",
				message: error instanceof Error ? error.message : "Try downloading again.",
			});
		} finally {
			active.current = null;
			setExportTotal(0);
		}
	}

	async function deleteImage(id: string): Promise<boolean> {
		if (busy) return false;
		const image = images.find((item) => item.id === id);
		if (!image) return false;
		const remaining = images.filter((item) => item.id !== id);
		setTransferring(true);
		try {
			if (!remaining.length) {
				await storage.current?.dispose();
				storage.current = null;
			} else if (image.processedName) {
				await storage.current?.removeImage(image.processedName, remaining.map(item => item.processedName));
			}
			setImages(remaining);
			if (!remaining.length) {
				setEngineError(null);
				setEngineStatus("idle");
			}
			return true;
		} catch (error) {
			console.error("Failed to remove image", error);
			showToast({ type: "error", title: "Couldn’t remove image", message: image.name });
			return false;
		} finally {
			setTransferring(false);
		}
	}

	async function deleteAllImages(): Promise<boolean> {
		if (busy) return false;
		setTransferring(true);
		try {
			await storage.current?.dispose();
			storage.current = null;
			setImages([]);
			setEngineError(null);
			setEngineStatus("idle");
			return true;
		} catch (err) {
			console.error("Failed to delete all images:", err);
			setEngineError("Failed to clear images");
			setEngineStatus("error");
			return false;
		} finally {
			setTransferring(false);
		}
	}

	async function handleEngineStart(document: string) {
		if (busy || active.current) return;
		if (!images.length) {
			showToast({ type: "warning", title: "No images", message: "Upload images before processing." });
			return;
		}
		const controller = new AbortController();
		active.current = controller;
		setCompleted(0);
		setEngineStatus("processing");
		setEngineError(null);
		try {
			const saved = await runBatch({
				engine, memfs, document, images, signal: controller.signal,
				onWarning: message => showToast({ type: "warning", title: "Pipeline warnings", message }),
				onProgress: (items, count) => {
					setImages(items);
					setCompleted(count);
				},
			});
			const previous = storage.current;
			storage.current = saved;
			await previous?.dispose().catch(error => console.warn("Old batch cleanup failed", error));
		} catch (error) {
			setImages(images);
			if (controller.signal.aborted) return;
			const quota = error instanceof DOMException && error.name === "QuotaExceededError";
			const title = error instanceof PipelineError ? "Pipeline rejected"
				: error instanceof StorageError ? "Private storage unavailable"
				: quota ? "Couldn’t save results" : "Processing failed";
			const message = quota ? "Browser storage is full. Free up space or process fewer images."
				: error instanceof Error ? error.message : String(error);
			showToast({ type: "error", title, message });
		} finally {
			active.current = null;
			setEngineStatus("idle");
		}
	}

	return {
		busy,
		completed,
		exportTotal,
		cancelOperation: () => active.current?.abort(),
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
