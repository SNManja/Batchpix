import { useState } from "react";
import { useImagePreview } from "../../hooks/useImagePreview";
import type { EngineStatus, ImageItem } from "../../types";
import ImageSlot from "./ImageSlot";
import "./ImageViewer.css";

type ImageViewerProps = {
	imagePresentation: ImageItem;
	engineStatus: EngineStatus;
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
	engineStatus,
}: ImageViewerProps) {
	const original = useImagePreview(imagePresentation.original);
	const result = useImagePreview(imagePresentation.processed);

	const { name, processedName, processed } = imagePresentation;
	const [compareAgainst, setCompareAgainst] = useState<ImageItem["processed"]>(null);
	const showResult = !!processed && compareAgainst !== processed;

	return (
		<div className="image-viewer">
			<div className="mobile-compare" role="group" aria-label="Image comparison">
				<button type="button" aria-pressed={!showResult} onClick={() => setCompareAgainst(processed)}>Original</button>
				<button type="button" aria-pressed={showResult} disabled={!processed}
					onClick={() => setCompareAgainst(null)}>Processed</button>
			</div>
			<div className="viewer-stage" data-preview={showResult ? "result" : "original"}>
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
					<PreviewTitle label="Processed" path={processed?.name} />
					<ImageSlot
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
