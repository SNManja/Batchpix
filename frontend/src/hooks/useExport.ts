import { useState, type RefObject } from "react";
import type { ExportMethod, ExportPhase } from "../export/Exporter";
import { folderExporter } from "../export/FolderExporter";
import { BlockedPath, type Decision, type ResolveConflicts, type Review } from "../export/folderPlan";
import { zipExporter } from "../export/ZipExporter";
import type { OutputStorage } from "../storage/OutputStorage";
import type { ShowToast } from "./useToast";

export type ExportPrompt =
	| { type: "blocked"; message: string }
	| { type: "conflicts"; review: Review; finish: (actions: Decision[] | null) => void };

export type ExportStatus = { phase: ExportPhase; total: number; completed: number };

function formattedTimestamp(): string {
	const d = new Date();
	const pad = (n: number, w = 2) => String(n).padStart(w, "0");

	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
		d.getDate(),
	)}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(
		d.getSeconds(),
	)}-${pad(d.getMilliseconds(), 3)}`;
}

export function useExport(storage: RefObject<OutputStorage | null>, active: RefObject<AbortController | null>,
	unavailable: boolean, showToast: ShowToast) {
	const [status, setStatus] = useState<ExportStatus | null>(null);
	const [prompt, setPrompt] = useState<ExportPrompt | null>(null);

	async function exportResults(method: ExportMethod) {
		if (unavailable || active.current) return;
		setPrompt(null);
		const results = storage.current;
		if (!results?.size) {
			showToast({ type: "warning", title: "No results", message: "Process images before downloading." });
			return;
		}
		const controller = new AbortController();
		active.current = controller;
		const { signal } = controller;
		let total = results.size;
		let completed = 0;
		let writing = false;
		const counts = () => completed + " saved, " + (results.size - total) + " skipped, " +
			(total - completed) + " pending.";
		const review: ResolveConflicts = (review, signal) => new Promise(resolve => {
			signal.throwIfAborted();
			setStatus({ phase: "reviewing", total, completed });
			function finish(actions: Decision[] | null) {
				signal.removeEventListener("abort", cancel);
				setPrompt(null);
				resolve(actions);
			}
			function cancel() { finish(null); }
			signal.addEventListener("abort", cancel, { once: true });
			setPrompt({ type: "conflicts", review, finish });
		});
		setStatus({ phase: "selecting", total, completed });
		try {
			const exporter = method === "zip" ? zipExporter : folderExporter(review);
			const saved = await exporter.export(results.entries(), {
				suggestedName: "output-" + formattedTimestamp(), signal,
				onPhase(phase, size) {
					total = size ?? results.size;
					writing = phase === "writing";
					setStatus({ phase, total, completed });
				},
				onProgress(count) {
					completed = count;
					setStatus({ phase: "writing", total, completed });
				},
			});
			if (!saved) return;
			if (!total) {
				showToast({ type: "info", title: "All files skipped", message: "No files were written." });
			} else {
				showToast({ type: "success", title: "Export completed",
					message: method === "zip" ? "Saved " + saved.name : saved.name + " · " + counts() });
			}
		} catch (error) {
			if (error instanceof BlockedPath && !writing) {
				setPrompt({ type: "blocked", message: error.message });
				return;
			}
			const partial = method === "folder" && writing;
			if (signal.aborted && !partial) return;
			const reason = signal.aborted ? "" : error instanceof Error ? error.message : "Try downloading again.";
			showToast({
				type: signal.aborted ? "warning" : "error",
				title: signal.aborted ? "Export cancelled" : "Download failed",
				message: partial ? counts() + " " + reason + " Check the folder for incomplete files." : reason,
			});
		} finally {
			active.current = null;
			setStatus(null);
		}
	}

	return { status, prompt, exportResults, dismissBlocked: () => setPrompt(null) };
}
