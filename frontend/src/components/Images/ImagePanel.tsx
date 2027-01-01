import type { PreviewResult } from "../../engine/PreviewScheduler";
import { TemporarySession, type EnableAutosave } from "../../features/workspace/TemporarySession";
import { droppedUploads, pickUploads } from "../../features/workspace/uploadFiles";
import { SourceButton, type SourceControls } from "./SourceButton";
import type { useExport } from "../../hooks/useExport";
import { ConflictDialog } from "../Modals/ConflictDialog";
import { DownloadButton } from "./DownloadButton";
import { imageExtensions } from "../../imageFormats";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { EngineStatus, ImageItem } from "../../types";
import "./ImagePanel.css";
import { ImageViewer } from "./ImageViewer";

const compact = window.matchMedia("(max-width: 720px), (max-width: 900px) and (max-height: 500px)");
function subscribeCompact(update: () => void) {
	compact.addEventListener("change", update);
	return () => compact.removeEventListener("change", update);
}

type ImagePanelProps = {
	preview: PreviewResult | null;
	discardPreview: () => void;
	enableAutosave: EnableAutosave;
	reconnect: { message: string; run(): Promise<void> } | null;
	source: SourceControls;
	images: ImageItem[];
	selectedImageId: string | null;
	onSelectImage: (id: string) => void;
	onRemoveImage: (id: string) => Promise<boolean>;
	busy: boolean;
	completed: number;
	download: ReturnType<typeof useExport>;
	onCancel: () => void;
	engineStatus: EngineStatus;
	onOpenClearModal: () => void;
	onUploadFiles: (files: FileList | Promise<File[]>) => void;
};

export default function ImagePanel({
	preview, discardPreview,
	enableAutosave,
	source,
	reconnect,
	images,
	selectedImageId,
	onSelectImage,
	onRemoveImage,
	busy,
	completed,
	download,
	onCancel,
	engineStatus,
	onOpenClearModal,
	onUploadFiles,
}: ImagePanelProps) {
	const [dragging, setDragging] = useState(false);
	const canDrop = !busy && !source.folderMode && !images.length;
	useEffect(() => {
		// Dropping outside the upload target must never navigate away from the workspace.
		function preventFileNavigation(event: DragEvent) {
			if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
		}
		window.addEventListener("dragover", preventFileNavigation);
		window.addEventListener("drop", preventFileNavigation);
		return () => {
			window.removeEventListener("dragover", preventFileNavigation);
			window.removeEventListener("drop", preventFileNavigation);
		};
	}, []);

	const mobile = useSyncExternalStore(subscribeCompact, () => compact.matches);
	const selectedImage =
		images.find((image) => image.id === selectedImageId) ?? images[0];

	const activeChip = useRef<HTMLDivElement>(null);
	useEffect(() => {
		activeChip.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [mobile, selectedImage?.id]);

	function navigate(direction: -1 | 1) {
		const index = images.findIndex(image => image.id === selectedImage?.id);
		const next = images[index + direction];
		if (next) onSelectImage(next.id);
		return next;
	}

	const navigateByKey = useEffectEvent(navigate);
	useEffect(() => {
		if (images.length < 2) return;
		function handleKey(event: KeyboardEvent) {
			if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
			if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
			const target = event.target;
			if (target instanceof HTMLElement && (target.isContentEditable ||
				target.closest('input, textarea, select, [role="spinbutton"], [role="separator"], .point-pad'))) return;
			if (document.querySelector('dialog[open]:not(.image-preview), [role="dialog"][aria-modal="true"]')) return;
			event.preventDefault();
			navigateByKey(event.key === "ArrowLeft" ? -1 : 1);
		}
		window.addEventListener("keydown", handleKey);
		return () => window.removeEventListener("keydown", handleKey);
	}, [images.length]);

	const exporting = download.status;
	const labels = { selecting: "Choosing destination…", checking: "Checking files…", reviewing: "Reviewing conflicts…" };
	const progress = exporting?.phase === "writing"
		? "Exporting " + exporting.completed + " / " + exporting.total
		: exporting && labels[exporting.phase];
	const uploadButtonRef = useRef<HTMLButtonElement>(null);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	const onUploadClick = () => {
		if (!("showOpenFilePicker" in window) || typeof window.showOpenFilePicker !== "function") {
			fileInputRef.current?.click();
			return;
		}
		onUploadFiles(pickUploads().catch(error => {
			if (error.name !== "SecurityError" && error.name !== "TypeError") throw error;
			// The picker may be exposed but disabled for embedded pages.
			window.setTimeout(() => fileInputRef.current?.click(), 0);
			return [];
		}));
	};

	const onFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = e.target.files;
		if (files && files.length > 0 && typeof onUploadFiles === "function") {
			onUploadFiles(files);
		}
		// reset value so same file can be selected again if needed
		if (fileInputRef.current) fileInputRef.current.value = "";
	};

	return (
		<section className="panel batch-panel">
			{download.prompt && <ConflictDialog prompt={download.prompt} onClose={download.dismissBlocked}
				onRetry={() => download.exportResults("folder")} />}
			<div className="panel-header">
				<div className="panel-title-block">
					<h2>Images</h2>
					<p className="panel-subtitle" aria-live="polite">
						{exporting ? progress : engineStatus === "processing"
							? `Processing ${completed} / ${images.length}`
							: `${images.length} ${images.length === 1 ? "file" : "files"}`}
					</p>
				</div>

				<div className="panel-toolbar">
					<SourceButton {...source} busy={busy} hasImages={images.length > 0} upload={onUploadClick}
						clear={onOpenClearModal} buttonRef={uploadButtonRef}/>
					<input
						ref={fileInputRef}
						type="file"
						disabled={busy || source.folderMode}
						accept={imageExtensions.join(",")}
						style={{ display: "none" }}
						onChange={onFilesSelected}
						multiple
					/>
					{exporting ? (
						<button className="btn btn-secondary" onClick={onCancel} disabled={exporting.phase === "writing" && exporting.completed === exporting.total}>Cancel</button>
					) : source.folderMode ? (
						<button className="btn btn-secondary" disabled={busy || !source.folder} onClick={source.refreshFolder}>Refresh</button>
					) : (
						<DownloadButton disabled={busy} onExport={download.exportResults} />
					)}
				</div>
			</div>

			{source.folder && <div className="folder-location" title={source.folder.input.name + " → " + source.folder.output.name}>
				{source.folder.input.name} → <strong>{source.folder.output.name}</strong> ·{" "}
				{source.folder.conflicts === "overwrite" ? "Overwrite output" : source.folder.conflicts === "ask" ? "Ask before overwriting" : "Numbered copies"}
			</div>}
			<TemporarySession busy={busy} enable={enableAutosave} />
			{reconnect && <div className="folder-location" role="status">
				<button className="btn btn-secondary" disabled={busy} onClick={reconnect.run}>Reconnect</button>{" "}
				{reconnect.message}
			</div>}
			<div className="panel-body">
				<div
					className="image-strip"
					role="group"
					aria-label="Batch images"
				>
					{images.map((image) => (
						<div
							key={image.id}
							ref={image.id === selectedImage?.id ? activeChip : undefined}
							className={image.id === selectedImage?.id ? "image-chip active" : "image-chip"}
						>
							<button
								type="button"
								className="thumb"
								aria-pressed={image.id === selectedImage?.id}
								onClick={() => onSelectImage(image.id)}
								title={image.name}
							>
								{image.name}
							</button>
							<button
								type="button"
								className="image-chip__remove"
								aria-label={`Remove ${image.name}`}
								title="Remove from batch"
								disabled={busy}
								onClick={async (event) => {
									const chip = event.currentTarget.parentElement;
									const next = chip?.nextElementSibling ?? chip?.previousElementSibling;
									if (await onRemoveImage(image.id) && event.detail === 0) {
										const target = next?.querySelector<HTMLButtonElement>(".thumb");
										(target ?? uploadButtonRef.current)?.focus();
									}
								}}
							>
								<svg viewBox="0 0 16 16" aria-hidden="true">
									<path d="M4 4l8 8M12 4l-8 8" />
								</svg>
							</button>
						</div>
					))}
				</div>

				{selectedImage ? (
					<ImageViewer mobile={mobile} imagePresentation={selectedImage}
						preview={preview?.imageId === selectedImage.id ? preview.result : null}
						discardPreview={discardPreview} engineStatus={engineStatus}
						onNavigate={mobile && images.length > 1 ? navigate : undefined} />
				) : (
					<button
						type="button"
						className="empty-batch"
						data-dragging={canDrop && dragging}
						disabled={busy}
						onClick={() => uploadButtonRef.current?.click()}
						onDragOver={event => {
							if (!event.dataTransfer.types.includes("Files")) return;
							event.preventDefault();
							event.dataTransfer.dropEffect = canDrop ? "copy" : "none";
							setDragging(canDrop);
						}}
						onDragLeave={() => setDragging(false)}
						onDrop={event => {
							event.preventDefault();
							setDragging(false);
							if (canDrop) onUploadFiles(droppedUploads(event.dataTransfer));
						}}
					>
						<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
							<path d={source.folderMode ? "M2 5h8l2 2h10v13H2z" : "M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6"} />
						</svg>
						<strong>{source.folderMode ? "Choose folders" : "Choose images"}</strong>
						<span>{source.folderMode
							? source.folder ? "No images in this batch" : "Select input and output folders to start"
							: mobile ? "JPG, PNG, BMP, TGA, PGM or PPM" : "or drop JPG, PNG, BMP, TGA, PGM or PPM files here"}</span>
					</button>
				)}
			</div>
		</section>
	);
}
