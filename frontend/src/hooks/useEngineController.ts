import { restoreBatch, type RestoredBatch } from "../features/workspace/restore";
import type { WorkspaceSource } from "../features/workspace/types";
import { readFolder, type FolderOptions, type CollisionChoice, type AskBeforeWrite } from "../storage/LocalFolder";
import { capabilities } from "../compatibility";
import { useExport } from "./useExport";
import { PipelineError, StorageError, runBatch } from "../engine/BatchScheduler";
import type { OutputStorage } from "../storage/OutputStorage";
import { cleanAbandonedSessions } from "../storage/workspace";
import type { ShowToast } from "./useToast";
import { hasPotentialNameConflict, imageFormats } from "../imageFormats";
import { useEffect, useMemo, useRef, useState } from "react";
import { MemfsAccessor } from "../memfs/MemfsAccessor";
import type { EngineStatus, ImageItem } from "../types";
import type { EngineModule } from "../wasm";

export type Source = { mode: "upload" } | { mode: "folder"; session: (FolderOptions & { excludedFiles?: string[] }) | null };

function warnMissing(showToast: ShowToast, paths: string[]) {
	if (!paths.length) return;
	const names = paths.slice(0, 3).join(", ");
	const more = paths.length > 3 ? " and " + (paths.length - 3) + " more" : "";
	showToast({ type: "warning", title: "Some files are unavailable", message: `Could not reopen ${names}${more}. Check file locations and permissions.` });
}

export function useEngineController(
	engine: EngineModule,
	showToast: ShowToast,
	initial: WorkspaceSource,
	restored: RestoredBatch,
) {
	const memfs = useMemo(() => new MemfsAccessor(engine), [engine]);
	const opened = restored && "items" in restored ? restored : null;
	const [restoreError, setRestoreError] = useState(restored && "error" in restored ? restored.error : null);
	const [source, setSource] = useState<Source>(() =>
		capabilities.folderExport && initial.mode === "folder" ? { mode: "folder", session: opened?.session ?? null } : { mode: "upload" },
	);
	const folder = source.mode === "folder" ? source.session : null;
	const [images, setImages] = useState<ImageItem[]>(opened?.items ?? []);
	const potentialNameConflict = useMemo(() => hasPotentialNameConflict(images), [images]);
	const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
	const [engineError, setEngineError] = useState<string | null>(null);

	const [transferring, setTransferring] = useState(false);
	const storage = useRef<OutputStorage | null>(null);
	const active = useRef<AbortController | null>(null);
	const unavailable = transferring || engineStatus === "processing";
	const download = useExport(storage, active, unavailable, showToast);
	const busy = unavailable || download.status !== null;
	const [outputPrompt, setOutputPrompt] = useState<{
		path: string;
		decide(choice: CollisionChoice, applyAll: boolean): void;
	} | null>(null);
	const [completed, setCompleted] = useState(0);

	useEffect(() => {
		void cleanAbandonedSessions().catch(error => console.warn("Workspace cleanup unavailable", error));
		return () => {
			active.current?.abort();
			void storage.current?.dispose().catch(console.warn);
		};
	}, []);

	const notified = useRef(false);
	useEffect(() => {
		if (!opened || notified.current) return;
		notified.current = true;
		warnMissing(showToast, opened.missing);
	}, [opened, showToast]);

	async function reconnectBatch() {
		if (busy) return;
		setTransferring(true);
		try {
			const batch = await restoreBatch(initial, engine, true);
			if (!batch || "error" in batch) {
				setRestoreError(batch?.error ?? "Choose the source again.");
				return;
			}
			warnMissing(showToast, batch.missing);
			if (!batch.items.length && batch.missing.length) return;
			setSource(batch.session ? { mode: "folder", session: batch.session } : { mode: "upload" });
			setImages(batch.items);
			setRestoreError(null);
		} finally {
			setTransferring(false);
		}
	}

	async function handleUploadFiles(input: FileList | Promise<File[]>) {
		if (source.mode !== "upload" || busy) return;
		setTransferring(true);

		try {
			const files = input instanceof FileList ? input : await input;
			if (!files.length) return;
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
					message: `${unsupported.slice(0, 3).join(", ")}${unsupported.length > 3 ? "…" : ""}. Supported formats include ${imageFormats.inputNames}.`,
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
				setRestoreError(null);
				setImages((prev) => [...prev, ...items]);
			}
		} catch (err) {
			if (err instanceof DOMException && err.name === "AbortError") return;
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
			if (folder) setSource({ mode: "folder", session: { ...folder, excludedFiles: [...(folder.excludedFiles ?? []), id] } });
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

	async function switchSource(options: FolderOptions | null) {
		if (busy || active.current) throw new Error("Wait for the current job to finish.");
		setTransferring(true);
		try {
			const items = options ? await readFolder(options, memfs) : [];
			const next: Source = options ? { mode: "folder", session: options } : { mode: "upload" };
			await storage.current?.dispose();
			storage.current = null;
			setRestoreError(null);
			setSource(next);
			setImages(items);
			setCompleted(0);
			setEngineError(null);
			setEngineStatus("idle");
		} finally {
			setTransferring(false);
		}
	}

	function setConflictPolicy(conflicts: FolderOptions["conflicts"]) {
		if (folder) setSource({ mode: "folder", session: { ...folder, conflicts } });
	}

	async function refreshFolder() {
		if (!folder) return;
		try { const { input, output, recursive, conflicts } = folder; await switchSource({ input, output, recursive, conflicts }); }
		catch (error) { showToast({ type: "error", title: "Refresh failed", message: String(error) }); }
	}

	async function deleteAllImages(): Promise<boolean> {
		if (busy) return false;
		setTransferring(true);
		try {
			await storage.current?.dispose();
			storage.current = null;
			setRestoreError(null);
			setImages([]);
			if (folder) setSource({ mode: "folder", session: null });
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
			const started = performance.now();
			let remaining: CollisionChoice | undefined;
			const ask: AskBeforeWrite = async path => {
				if (remaining) return remaining;
				const { signal } = controller;
				signal.throwIfAborted();
				return new Promise<CollisionChoice>((resolve, reject) => {
					const abort = () => reject(signal.reason);
					signal.addEventListener("abort", abort, { once: true });
					setOutputPrompt({
						path,
						decide(choice, applyAll) {
							signal.removeEventListener("abort", abort);
							if (applyAll) remaining = choice;
							setOutputPrompt(null);
							resolve(choice);
						},
					});
				});
			};
			const saved = await runBatch({
				folder: folder ?? undefined, ask,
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
			return performance.now() - started;
		} catch (error) {
			if (!folder) setImages(images);
			if (controller.signal.aborted) {
				if (folder) showToast({
					type: "warning", title: "Processing stopped",
					message: "Completed files remain in the output folder.",
				});
				return;
			}
			const quota = error instanceof DOMException && error.name === "QuotaExceededError";
			const title = error instanceof PipelineError ? "Pipeline rejected"
				: error instanceof StorageError ? "Private storage unavailable"
				: quota ? "Couldn’t save results" : "Processing failed";
			const message = quota && !folder ? "Browser storage is full. Free up space or process fewer images."
				: error instanceof Error ? error.message : String(error);
			showToast({ type: "error", title, message: folder ? message + " Completed files remain in the output folder." : message });
		} finally {
			setOutputPrompt(null);
			active.current = null;
			setEngineStatus("idle");
		}
	}

	return {
		reconnect: restoreError ? { message: restoreError, run: reconnectBatch } : null,
		source, switchSource, refreshFolder, setConflictPolicy, outputPrompt,
		busy,
		completed,
		download,
		cancelOperation: () => active.current?.abort(),
		images,
		potentialNameConflict,
		engineStatus,
		engineError,
		handleUploadFiles,
		deleteImage,
		deleteAllImages,
		handleEngineStart,
	};
}
