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
	const result = useImagePreview(engineStatus === "idle" ? imagePresentation.processed : null);

	const { name, processedName, processed } = imagePresentation;

	return (
		<div className="image-viewer">
			<div className="viewer-stage">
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
