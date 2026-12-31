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
	temporary?: boolean;
};

export default function ImageSlot({
	src,
	loading,
	filename,
	engineStatus,
	missingLabel = "Not available",
	isOriginal,
	temporary,
}: ImageSlotProps) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [size, setSize] = useState({ url: "", dimensions: "", ratio: 1 });
	const dimensions = src === size.url ? size.dimensions : "";
	// Limit the checkerboard to the image, excluding the letterbox margins.
	const imageStyle = dimensions && /\.png$/i.test(filename)
		? { width: `min(100%, ${size.ratio * 100}cqh)`, height: "auto" }
		: undefined;
	const label = isOriginal ? "Original" : temporary ? "Preview" : "Processed";
	const pending = loading || (engineStatus === "processing" && !isOriginal && !src);
	const error = engineStatus === "error" && !isOriginal;
	const placeholder = pending ? "Loading…" : error ? "Error" : missingLabel;
	const alt = `${filename} ${label.toLowerCase()}`;

	return (
		<>
			{src && !error && !pending ? (
				<button type="button" className="image-slot preview-trigger" aria-label={`Enlarge ${alt}`}
					aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
					<img className="image-slot-img" data-checkerboard={imageStyle ? "" : undefined} style={imageStyle} src={src} alt={alt} onLoad={({ currentTarget: img }) =>
						setSize({ url: src, ratio: img.naturalWidth / img.naturalHeight, dimensions: `${img.naturalWidth} × ${img.naturalHeight}` })} />
					<svg className="preview-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor"
						strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
						<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />
					</svg>
				</button>
			) : (
				<div className="image-slot" aria-busy={pending}>
					<div className="image-slot-placeholder">{placeholder}</div>
				</div>
			)}
			{/* Keep the dialog mounted while a swipe loads another preview URL. */}
			<dialog ref={dialog} className="image-preview" aria-label={temporary ? `Preview of ${filename}` : `${label} preview of ${filename}`}>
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
						{src && !error && !pending ? <img data-checkerboard={imageStyle ? "" : undefined} style={imageStyle} src={src} alt="" /> : placeholder}
					</button>
				</form>
			</dialog>
		</>
	);
}
