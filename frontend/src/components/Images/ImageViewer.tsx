import type { EngineStatus, ImageItem } from "../../types";
import ImageSlot from "./ImageSlot";
import "./ImageViewer.css";

type ImageViewerProps = {
	imagePresentation: ImageItem | null;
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
	if (!imagePresentation) {
		return <div className="viewer-placeholder">No image selected</div>;
	}

	const {
		originalURL: originalSrc,
		processedURL: processedSrc,
		name,
		processedPath,
		hasProcessedFile,
	} = imagePresentation;

	return (
		<div className="image-viewer">
			<div className="viewer-stage">
				<div className="viewer-card">
					<PreviewTitle label="Original" path={name} />
					<ImageSlot
						src={originalSrc}
						filename={name}
						engineStatus={engineStatus}
						missingLabel="Original preview unavailable"
						isOriginal={true}
					/>
				</div>

				<div className="viewer-card">
					<PreviewTitle label="Processed" path={hasProcessedFile ? processedPath : null} />
					<ImageSlot
						src={processedSrc}
						filename={processedPath?.split("/").pop() || name}
						engineStatus={engineStatus}
						missingLabel={hasProcessedFile ? "Processed preview unavailable" : processedPath ? "Processed not found" : "Click Process to see the result."}
						isOriginal={false}
					/>
				</div>
			</div>
		</div>
	);
}
