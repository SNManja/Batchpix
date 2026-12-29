import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { runPreview, type PreviewResult } from "../engine/PreviewScheduler";
import { MemfsAccessor } from "../memfs/MemfsAccessor";
import type { ImageItem } from "../types";
import type { EngineModule } from "../wasm";
import type { ShowToast } from "./useToast";

export function usePreviewController(engine: EngineModule, image: ImageItem | undefined, showToast: ShowToast) {
	const memfs = useMemo(() => new MemfsAccessor(engine), [engine]);
	const active = useRef<AbortController | null>(null);
	const [running, setRunning] = useState(false);
	const [preview, setPreview] = useState<PreviewResult | null>(null);
	const [original, setOriginal] = useState(image?.original);

	// A refresh can replace the original while keeping the same filename.
	if (original !== image?.original) {
		setOriginal(image?.original);
		setPreview(null);
	}
	useLayoutEffect(() => () => active.current?.abort(), [original]);
	useLayoutEffect(() => () => {
		if (preview) void preview.dispose().catch(console.warn);
	}, [preview]);

	function discard() {
		active.current?.abort();
		setPreview(null);
	}

	async function start(document: string) {
		if (!image || active.current) return false;
		const controller = new AbortController();
		const { signal } = controller;
		active.current = controller;
		setRunning(true);
		try {
			const next = await runPreview({
				engine, memfs, image, document, signal,
				onWarning: message => showToast({ type: "warning", title: "Pipeline warnings", message }),
			});
			if (signal.aborted) {
				await next.dispose();
				return false;
			}
			setPreview(next);
			return true;
		} catch (error) {
			if (!signal.aborted) showToast({
				type: "error", title: "Preview failed",
				message: error instanceof Error ? error.message : String(error),
			});
			return false;
		} finally {
			active.current = null;
			setRunning(false);
		}
	}

	return { preview, running, start, discard };
}
