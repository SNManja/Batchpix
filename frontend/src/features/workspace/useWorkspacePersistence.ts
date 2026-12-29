import { useEffect, useMemo, useRef, useState } from "react";
import { saveSetting } from "./repository";
import { strategies } from "./WorkspaceService";
import type { EditorSettings, Workspace } from "./types";
import type { Source } from "../../hooks/useEngineController";
import type { ImageItem } from "../../types";
import type { ShowToast } from "../../hooks/useToast";

function useWorkspacePersistence<K extends "editor" | "source">(
	key: K, initial: Workspace[K], value: Workspace[K], delay = 0, paused = false,
) {
	const last = useRef(initial);
	const [result, setResult] = useState<{ value: Workspace[K]; saved: boolean }>();
	useEffect(() => {
		if (paused || last.current === value) return;
		let active = true;
		function flush() {
			if (paused || last.current === value) return;
			last.current = value;
			void saveSetting(key, value).then(
				() => { if (active) setResult({ value, saved: true }); },
				() => { if (active) setResult({ value, saved: false }); },
			);
		}
		if (!delay) {
			flush();
			return () => { active = false; };
		}
		function onVisibility() {
			if (document.hidden) flush();
		}
		const timer = window.setTimeout(flush, delay);
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("pagehide", flush);
		return () => {
			active = false;
			window.clearTimeout(timer);
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("pagehide", flush);
		};
	}, [key, value, delay, paused]);
	if (result?.value === value) return result.saved ? "Saved locally" : "Local save unavailable";
	return value === initial && !result ? "" : "Saving…";
}

export function useEditorPersistence(initial: EditorSettings, text: string, advanced: boolean, live: boolean) {
	const snapshot = useMemo(() =>
		initial.text === text && initial.advanced === advanced && initial.live === live
			? initial : { text, advanced, live },
	[initial, text, advanced, live]);
	return useWorkspacePersistence("editor", initial, snapshot, 500);
}

export function useSourcePersistence(source: Source, images: ImageItem[], selectedImageId: string | null, showToast: ShowToast, processing: boolean) {
	const batch = useMemo(() => source.mode === "folder"
		? { ...strategies.folder.save(source.session), entries: images.map(item => ({ id: item.id, result: item.processed ? item.processedName : null })) }
		: strategies.upload.save(images), [source, images]);
	const snapshot = useMemo(() => ({ ...batch, selectedImageId }), [batch, selectedImageId]);
	// An empty viewer at startup does not mean the user cleared the saved batch.
	const [initial] = useState(snapshot);
	const status = useWorkspacePersistence("source", initial, snapshot, 0, processing);
	const warned = useRef(false);
	useEffect(() => {
		if (status !== "Local save unavailable" || warned.current) return;
		warned.current = true;
		showToast({ type: "warning", title: status, message: "The current batch is available in this tab only." });
	}, [showToast, status]);
}
