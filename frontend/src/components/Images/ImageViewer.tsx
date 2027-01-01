import { useRef, useState } from "react";
import { useImagePreview } from "../../hooks/useImagePreview";
import type { EngineStatus, ImageItem } from "../../types";
import { AnalysisPanel } from "../../features/analysis/AnalysisPanel";
import ImageSlot from "./ImageSlot";
import "./ImageViewer.css";

type ImageViewerProps = {
	mobile: boolean;
	imagePresentation: ImageItem;
	preview: ImageItem["processed"];
	discardPreview: () => void;
	engineStatus: EngineStatus;
	onNavigate?: (direction: -1 | 1) => ImageItem | undefined;
};

function PreviewTitle({ label, path, discard }: { label: string; path?: string | null; discard?: () => void }) {
	const format = path?.split(".").pop()?.toUpperCase();
	return (
		<h3 className="viewer-card-title">
			{label}
			{format && <span>{format}</span>}
			{discard && <button className="discard-preview" type="button" aria-label="Discard preview" onClick={discard}>×</button>}
		</h3>
	);
}

export function ImageViewer({
	mobile, imagePresentation, preview, discardPreview,
	onNavigate,
	engineStatus,
}: ImageViewerProps) {
	const original = useImagePreview(imagePresentation.original);
	const processed = preview ?? imagePresentation.processed;
	const result = useImagePreview(processed);
	const label = preview ? "Preview" : "Processed";

	const { name, processedName } = imagePresentation;
	const [compareAgainst, setCompareAgainst] = useState<ImageItem["processed"]>(null);
	const showResult = !!processed && compareAgainst !== processed;

	const touch = useRef<{ x: number; y: number } | null>(null);
	const swiped = useRef(false);

	return (
		<div className="image-viewer">
			<div className="mobile-compare" role="group" aria-label="Image comparison">
				<button type="button" aria-pressed={!showResult} onClick={() => setCompareAgainst(processed)}>Original</button>
				<button type="button" aria-pressed={showResult} disabled={!processed}
					onClick={() => setCompareAgainst(null)}>{label}</button>
				{preview && <button type="button" className="discard-preview" aria-label="Discard preview" onClick={discardPreview}>×</button>}
			</div>
			<div className="viewer-stage" data-preview={showResult ? "result" : "original"}
				onPointerDown={() => { swiped.current = false; }}
				onTouchStart={event => {
					const point = event.touches[0];
					touch.current = onNavigate && event.touches.length === 1 &&
						!(event.target as Element).closest(".preview-toolbar, .preview-canvas[data-zoomed]") &&
						(window.visualViewport?.scale ?? 1) <= 1
						? { x: point.clientX, y: point.clientY } : null;
				}}
				onTouchCancel={() => { touch.current = null; }}
				onTouchEnd={event => {
					const start = touch.current;
					touch.current = null;
					if (!start || !onNavigate || event.touches.length) return;
					const point = event.changedTouches[0];
					const dx = point.clientX - start.x;
					const dy = point.clientY - start.y;
					if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
					swiped.current = true;
					const next = onNavigate(dx < 0 ? 1 : -1);
					if (next && showResult && !next.processed)
						event.currentTarget.querySelector<HTMLDialogElement>("dialog[open]")?.close();
					if (next) setCompareAgainst(showResult ? null : next.processed);
				}}
				onClickCapture={event => {
					// A synthesized tap after a swipe must not open or close fullscreen.
					if (swiped.current && event.detail > 0) {
						event.preventDefault();
						event.stopPropagation();
						swiped.current = false;
					}
				}}>
				<div className="viewer-card">
					<PreviewTitle label="Original" path={name} />
					<ImageSlot
						src={original.url}
						loading={original.loading}
						filename={name}
						engineStatus={engineStatus}
						missingLabel="Original preview unavailable"
						isOriginal={true}
					/>
				</div>

				<div className="viewer-card">
					<PreviewTitle label={label} path={processed?.name} discard={preview ? discardPreview : undefined} />
					<ImageSlot
						src={result.url}
						loading={result.loading}
						filename={preview?.name ?? processedName ?? name}
						temporary={!!preview}
						engineStatus={engineStatus}
						missingLabel={processed ? "Processed preview unavailable" : processedName ? "Processed not found" : "Click Preview or Process to see the result."}
						isOriginal={false}
					/>
				</div>
			</div>
			<AnalysisPanel source={imagePresentation.statistics} name={processedName}
				temporary={!!preview} originalOnly={mobile && !showResult && !!processed} />
		</div>
	);
}
