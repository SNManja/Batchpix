import { ownsWorkspace, onHandoff, useWorkspaceOwnership } from "./WorkspaceCoordinator";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { saveSetting } from "./repository";
import { strategies } from "./WorkspaceService";
import { automationMode, type AutomationMode, type EditorSettings, type Workspace } from "./types";
import type { Source } from "../../hooks/useEngineController";
import type { ImageItem } from "../../types";
import type { ShowToast } from "../../hooks/useToast";

const current: Partial<Pick<Workspace, "editor" | "source">> = {};

export function currentSession() {
	const { editor, source } = current;
	if (!editor || !source) throw new Error("Session unavailable");
	return { editor, source };
}

function useWorkspacePersistence<K extends "editor" | "source">(
	key: K, initial: Workspace[K], value: Workspace[K], delay = 0, paused = false,
) {
	const owner = useWorkspaceOwnership();
	useLayoutEffect(() => {
		current[key] = value;
		return () => { delete current[key]; };
	}, [key, value]);
	const last = useRef(initial);
	const [result, setResult] = useState<{ value: Workspace[K]; saved: boolean }>();
	useEffect(() => {
		if (!ownsWorkspace() || paused || last.current === value) return;
		let active = true;
		function flush() {
			if (!ownsWorkspace() || paused || last.current === value) return;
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
		const unsubscribe = onHandoff(flush);
		const timer = window.setTimeout(flush, delay);
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("pagehide", flush);
		return () => {
			active = false;
			window.clearTimeout(timer);
			unsubscribe();
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("pagehide", flush);
		};
	}, [key, value, delay, paused, owner]);
	if (!owner) return "";
	if (result?.value === value) return result.saved ? "Saved locally" : "Local save unavailable";
	return value === initial && !result ? "" : "Saving…";
}

export function useEditorPersistence(initial: EditorSettings, text: string, advanced: boolean, live: boolean, automation: AutomationMode) {
	const snapshot = useMemo(() =>
		initial.text === text && initial.advanced === advanced && initial.live === live && automationMode(initial) === automation
			? initial : { text, advanced, live, automation },
	[initial, text, advanced, live, automation]);
	return useWorkspacePersistence("editor", initial, snapshot, 500);
}

export function useSourcePersistence(source: Source, images: ImageItem[], selectedImageId: string | null, showToast: ShowToast, processing: boolean) {
	const batch = useMemo(() => source.mode === "folder"
		? { ...strategies.folder.save(source.session), entries: images.map(item => ({
			id: item.id, result: item.processed ? item.processedName : null,
			...(item.statistics && { statistics: item.statistics.name }),
		})) }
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
