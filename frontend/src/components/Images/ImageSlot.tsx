import { useRef, useState } from "react";
import type { EngineStatus } from "../../types";
import "./ImageSlot.css";

type ImageSlotProps = {
	src: string | null;
	loading: boolean;
	filename: string;
	engineStatus: EngineStatus;
	missingLabel?: string;
	isOriginal: boolean;
};

export default function ImageSlot({
	src,
	loading,
	filename,
	engineStatus,
	missingLabel = "Not available",
	isOriginal,
}: ImageSlotProps) {
	// Priority: if engine is processing, show loading; if error, show error; else show image if present, otherwise placeholder
	if (loading || (engineStatus === "processing" && !isOriginal)) {
		return (
			<div className="viewer-placeholder viewer-loading" aria-busy="true">
				Loading…
			</div>
		);
	}

	if (engineStatus === "error" && !isOriginal) {
		return <div className="viewer-placeholder viewer-error">Error</div>;
	}

	if (!src) {
		return <div className="image-slot"><div className="image-slot-placeholder">{missingLabel}</div></div>;
	}

	return <ImagePreview key={src} src={src} filename={filename} label={isOriginal ? "Original" : "Processed"} />;
}

function ImagePreview({ src, filename, label }: { src: string; filename: string; label: string }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [dimensions, setDimensions] = useState("");
	const alt = `${filename} ${label.toLowerCase()}`;

	return (
		<>
			<button type="button" className="image-slot preview-trigger" aria-label={`Enlarge ${alt}`}
				aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
				<img className="image-slot-img" src={src} alt={alt} onLoad={({ currentTarget: img }) =>
					setDimensions(`${img.naturalWidth} × ${img.naturalHeight}`)} />
				<svg className="preview-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor"
					strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
					<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
				</svg>
			</button>
			<dialog ref={dialog} className="image-preview" aria-label={`${label} preview of ${filename}`}>
				<form method="dialog" className="preview-frame">
					<div className="preview-toolbar">
						<span>{label}</span>
						<strong title={filename}>{filename}</strong>
						<small>{dimensions}</small>
						<button type="submit" aria-label="Close preview">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
								strokeWidth="2" strokeLinecap="round" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
					</div>
					<button type="submit" className="preview-canvas" aria-label="Return to comparison" tabIndex={-1}>
						<img src={src} alt="" />
					</button>
				</form>
			</dialog>
		</>
	);
}
