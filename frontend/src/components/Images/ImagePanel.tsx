import { imageExtensions } from "../../imageFormats";
import { useRef, useState } from "react";
import type { EngineStatus, ImageItem } from "../../types";
import "./ImagePanel.css";
import { ImageViewer } from "./ImageViewer";

type ImagePanelProps = {
	images: ImageItem[];
	selectedImageId: string | null;
	onSelectImage: (id: string) => void;
	onRemoveImage: (id: string) => Promise<boolean>;
	busy: boolean;
	completed: number;
	onCancel: () => void;
	engineStatus: EngineStatus;
	downloadOutputFolder: () => Promise<void>;
	onOpenClearModal: () => void;
	onUploadFiles?: (files: FileList | null) => void; // nuevo prop opcional
};

export default function ImagePanel({
	images,
	selectedImageId,
	onSelectImage,
	onRemoveImage,
	busy,
	completed,
	onCancel,
	engineStatus,
	downloadOutputFolder,
	onOpenClearModal,
	onUploadFiles,
}: ImagePanelProps) {
	const selectedImage =
		images.find((image) => image.id === selectedImageId) ?? null;

	const [downloading, setDownloading] = useState(false);
	const uploadButtonRef = useRef<HTMLButtonElement>(null);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	const handleDownload = async () => {
		try {
			setDownloading(true);
			await downloadOutputFolder();
		} finally {
			setDownloading(false);
		}
	};

	const onUploadClick = () => {
		if (fileInputRef.current) fileInputRef.current.click();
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
		<section className="panel">
			<div className="panel-header">
				<div className="panel-title-block">
					<h2>Images</h2>
					<p className="panel-subtitle">
						{engineStatus === "processing"
							? `Processing ${completed} / ${images.length}`
							: `Total: ${images.length} · Status: ${engineStatus}`}
					</p>
				</div>

				<div className="panel-toolbar">
					<button
						className="btn btn-secondary"
						onClick={onOpenClearModal}
						disabled={busy}
					>
						Clear
					</button>
					<button
						className="btn btn-secondary"
						ref={uploadButtonRef}
						onClick={onUploadClick}
						disabled={busy}
					>
						Upload
					</button>
					<input
						ref={fileInputRef}
						type="file"
						disabled={busy}
						accept={imageExtensions.join(",")}
						style={{ display: "none" }}
						onChange={onFilesSelected}
						multiple
					/>
					{engineStatus === "processing" ? (
						<button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
					) : (
						<button
							className="btn btn-secondary"
							onClick={handleDownload}
							disabled={busy || downloading}
						>
							{downloading ? "Downloading..." : "Download"}
						</button>
					)}
				</div>
			</div>

			<div className="panel-body">
				<div
					className="image-strip"
					role="group"
					aria-label="Batch images"
				>
					{images.map((image) => (
						<div
							key={image.id}
							className={image.id === selectedImageId ? "image-chip active" : "image-chip"}
						>
							<button
								type="button"
								className="thumb"
								aria-pressed={image.id === selectedImageId}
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
					<ImageViewer imagePresentation={selectedImage} engineStatus={engineStatus} />
				) : (
					<div className="viewer-placeholder">No image selected</div>
				)}
			</div>
		</section>
	);
}
