import { useEffect, useMemo, useRef, useState } from "react";
import { saveSetting, type EditorSettings, type Workspace } from "./repository";

export function useWorkspacePersistence<K extends keyof Workspace>(
	key: K, initial: Workspace[K], value: Workspace[K], delay = 0,
) {
	const last = useRef(initial);
	const [result, setResult] = useState<{ value: Workspace[K]; saved: boolean }>();
	useEffect(() => {
		if (last.current === value) return;
		let active = true;
		function flush() {
			if (last.current === value) return;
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
	}, [key, value, delay]);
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
