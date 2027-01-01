import { formatForPath } from "../../imageFormats";
import { ReportOriginalSize } from "../../imageDimensions";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import type { EngineStatus } from "../../types";
import "./ImageSlot.css";

function touchPair(touches: React.TouchList) {
	const first = touches[0], second = touches[1];
	return {
		x: (first.clientX + second.clientX) / 2,
		y: (first.clientY + second.clientY) / 2,
		distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
	};
}

type ImageAnchor = { u: number; v: number; x: number; y: number };

function restoreAnchor(node: HTMLDivElement, anchor: ImageAnchor) {
	const image = node.querySelector("img");
	if (!image) return;
	const bounds = image.getBoundingClientRect();
	node.scrollLeft += bounds.left + anchor.u * bounds.width - anchor.x;
	node.scrollTop += bounds.top + anchor.v * bounds.height - anchor.y;
}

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
	const reportSize = useContext(ReportOriginalSize);
	const dialog = useRef<HTMLDialogElement>(null);
	const canvas = useRef<HTMLDivElement>(null);
	const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
	const pinch = useRef<{ distance: number; zoom: number; anchor: ImageAnchor } | null>(null);
	const touchPan = useRef<{ x: number; y: number } | null>(null);
	const pendingAnchor = useRef<ImageAnchor | null>(null);
	const touchMoved = useRef(false);
	const [zoom, setZoom] = useState(1);
	const [viewport, setViewport] = useState({ width: 0, height: 0 });
	useLayoutEffect(() => {
		const node = canvas.current;
		if (!node) return;
		const observer = new ResizeObserver(([entry]) => {
			setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	const [zoomSource, setZoomSource] = useState(src);
	if (zoomSource !== src) {
		setZoomSource(src);
		setZoom(1);
	}

	const [size, setSize] = useState({ url: "", dimensions: "", ratio: 1, width: 0 });
	const dimensions = src === size.url ? size.dimensions : "";
	const fitWidth = Math.min(viewport.width, viewport.height * size.ratio);
	const actualZoom = fitWidth > 0 && size.width > 0 ? size.width / fitWidth : 1;
	const minZoom = Math.min(1, actualZoom);
	const maxZoom = Math.max(64, actualZoom);
	const changeZoom = (value: number) => setZoom(Math.max(minZoom, Math.min(maxZoom, value)));
	// A separate actual-size mode allows 1:1 even when Fit enlarges a small image.
	const imageWidth = zoom === 0 ? size.width : fitWidth * zoom;
	const enlarged = imageWidth > fitWidth + 1;
	useLayoutEffect(() => {
		const node = canvas.current;
		if (node && pendingAnchor.current) {
			restoreAnchor(node, pendingAnchor.current);
			pendingAnchor.current = null;
		} else if (node) {
			node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
			node.scrollTop = (node.scrollHeight - node.clientHeight) / 2;
		}
	}, [zoom, src, viewport.width, viewport.height]);
	const currentZoom = zoom === 0 ? actualZoom : zoom;
	useLayoutEffect(() => {
		const node = canvas.current;
		if (!node) return;
		const wheel = (event: WheelEvent) => {
			event.preventDefault();
			setZoom(Math.max(minZoom, Math.min(maxZoom, currentZoom * Math.exp(-event.deltaY * 0.002))));
		};
		node.addEventListener("wheel", wheel, { passive: false });
		return () => node.removeEventListener("wheel", wheel);
	}, [currentZoom, minZoom, maxZoom]);
	// Limit the checkerboard to the image, excluding the letterbox margins.
	const imageStyle = dimensions && formatForPath(filename)?.alpha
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
					aria-haspopup="dialog" onClick={() => { setZoom(1); dialog.current?.showModal(); }}>
					<img className="image-slot-img" data-checkerboard={imageStyle ? "" : undefined} style={imageStyle} src={src} alt={alt} onLoad={({ currentTarget: img }) => {
						if (isOriginal) reportSize({ width: img.naturalWidth, height: img.naturalHeight });
						setSize({ url: src, ratio: img.naturalWidth / img.naturalHeight, width: img.naturalWidth, dimensions: `${img.naturalWidth} × ${img.naturalHeight}` });
					}} />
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
						<div className="preview-zoom-controls" role="group" aria-label="Zoom">
							<button type="button" aria-label="Zoom out" disabled={currentZoom <= minZoom} onClick={() => changeZoom(currentZoom / 1.25)}>−</button>
							<button type="button" aria-label="Fit to screen" onClick={() => setZoom(1)}>Fit</button>
							<button type="button" aria-label="Actual size" onClick={() => setZoom(0)}>1:1</button>
							<button type="button" aria-label="Zoom in" disabled={currentZoom >= maxZoom} onClick={() => changeZoom(currentZoom * 1.25)}>+</button>
							<output aria-label="Zoom level">{Math.round(imageWidth / (size.width || 1) * 100)}%</output>
						</div>
						<button type="submit" aria-label="Close preview">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
								strokeWidth="2" strokeLinecap="round" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
					</div>
					<div ref={canvas} className="preview-canvas" data-zoomed={enlarged || undefined}
						onTouchStart={event => {
							if (event.touches.length === 1) {
								touchMoved.current = false;
								touchPan.current = enlarged ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
							} else if (event.touches.length === 2) {
								const pair = touchPair(event.touches);
								const image = event.currentTarget.querySelector("img");
								if (!image || !pair.distance) return;
								const bounds = image.getBoundingClientRect();
								if (!bounds.width || !bounds.height) return;
								pinch.current = { distance: pair.distance, zoom: currentZoom, anchor: {
									u: (pair.x - bounds.left) / bounds.width,
									v: (pair.y - bounds.top) / bounds.height,
									x: pair.x, y: pair.y,
								} };
								touchPan.current = null;
								touchMoved.current = true;
							} else {
								pinch.current = null;
								touchPan.current = null;
								touchMoved.current = true;
							}
						}}
						onTouchMove={event => {
							const node = event.currentTarget;
							const start = pinch.current;
							if (event.touches.length === 2 && start) {
								const pair = touchPair(event.touches);
								const next = Math.max(minZoom, Math.min(maxZoom, start.zoom * pair.distance / start.distance));
								const anchor = { ...start.anchor, x: pair.x, y: pair.y };
								if (next === currentZoom) restoreAnchor(node, anchor);
								else {
									pendingAnchor.current = anchor;
									setZoom(next);
								}
							} else if (event.touches.length === 1 && touchPan.current) {
								const point = event.touches[0];
								const dx = touchPan.current.x - point.clientX;
								const dy = touchPan.current.y - point.clientY;
								if (dx || dy) touchMoved.current = true;
								node.scrollLeft += dx;
								node.scrollTop += dy;
								touchPan.current = { x: point.clientX, y: point.clientY };
							}
						}}
						onTouchEnd={event => {
							pinch.current = null;
							touchPan.current = event.touches.length === 1 && enlarged
								? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
						}}
						onTouchCancel={() => {
							pinch.current = null;
							touchPan.current = null;
						}}
						onPointerDown={event => {
							if (event.pointerType !== "touch") touchMoved.current = false;
							if (!enlarged || event.pointerType === "touch" || event.button !== 0) return;
							const node = event.currentTarget;
							drag.current = { x: event.clientX, y: event.clientY, left: node.scrollLeft, top: node.scrollTop };
							node.setPointerCapture(event.pointerId);
						}}
						onPointerMove={event => {
							const start = drag.current;
							if (!start) return;
							event.currentTarget.scrollLeft = start.left - event.clientX + start.x;
							event.currentTarget.scrollTop = start.top - event.clientY + start.y;
						}}
						onLostPointerCapture={() => { drag.current = null; }}
						onClick={() => { if (zoom === 1 && !touchMoved.current) dialog.current?.close(); }}>
						<div className="preview-image-area">
							{src && !error && !pending ? <img data-checkerboard={imageStyle ? "" : undefined}
								style={{ width: imageWidth || undefined, height: "auto" }} draggable={false} src={src} alt="" /> : placeholder}
						</div>
					</div>
				</form>
			</dialog>
		</>
	);
}
