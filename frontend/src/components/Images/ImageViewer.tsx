import { useRef, useState } from "react";
import { useImagePreview } from "../../hooks/useImagePreview";
import type { EngineStatus, ImageItem } from "../../types";
import ImageSlot from "./ImageSlot";
import "./ImageViewer.css";

type ImageViewerProps = {
	imagePresentation: ImageItem;
	engineStatus: EngineStatus;
	onNavigate?: (direction: -1 | 1) => ImageItem | undefined;
};

function PreviewTitle({ label, path }: { label: string; path?: string | null }) {
	const format = path?.split(".").pop()?.toUpperCase();
	return (
		<h3 className="viewer-card-title">
			{label}
			{format && <span>{format}</span>}
		</h3>
	);
}

export function ImageViewer({
	imagePresentation,
	onNavigate,
	engineStatus,
}: ImageViewerProps) {
	const original = useImagePreview(imagePresentation.original);
	const result = useImagePreview(imagePresentation.processed);

	const { name, processedName, processed } = imagePresentation;
	const [compareAgainst, setCompareAgainst] = useState<ImageItem["processed"]>(null);
	const showResult = !!processed && compareAgainst !== processed;

	const touch = useRef<{ x: number; y: number } | null>(null);
	const swiped = useRef(false);

	return (
		<div className="image-viewer">
			<div className="mobile-compare" role="group" aria-label="Image comparison">
				<button type="button" aria-pressed={!showResult} onClick={() => setCompareAgainst(processed)}>Original</button>
				<button type="button" aria-pressed={showResult} disabled={!processed}
					onClick={() => setCompareAgainst(null)}>Processed</button>
			</div>
			<div className="viewer-stage" data-preview={showResult ? "result" : "original"}
				onPointerDown={() => { swiped.current = false; }}
				onTouchStart={event => {
					const point = event.touches[0];
					touch.current = onNavigate && event.touches.length === 1 &&
						!(event.target as Element).closest(".preview-toolbar") &&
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
					<ImageSlot key={onNavigate ? undefined : imagePresentation.id}
						src={original.url}
						loading={original.loading}
						filename={name}
						engineStatus={engineStatus}
						missingLabel="Original preview unavailable"
						isOriginal={true}
					/>
				</div>

				<div className="viewer-card">
					<PreviewTitle label="Processed" path={processed?.name} />
					<ImageSlot key={onNavigate ? undefined : imagePresentation.id}
						src={result.url}
						loading={result.loading}
						filename={processedName ?? name}
						engineStatus={engineStatus}
						missingLabel={processed ? "Processed preview unavailable" : processedName ? "Processed not found" : "Click Process to see the result."}
						isOriginal={false}
					/>
				</div>
			</div>
		</div>
	);
}
