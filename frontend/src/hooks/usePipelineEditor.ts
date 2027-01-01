import type { Destination } from "../features/history/history";
import { usePipelineHistory } from "./usePipelineHistory";
import type schema from "../../../engine/schemas/analysis.schema.json";
import type { EditorSettings } from "../features/workspace/types";
import { imageFormats } from "../imageFormats";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { getFilterRegistry, type Filter } from "../filterRegistry";
import type { EngineModule } from "../wasm";
import type { ShowToast } from "./useToast";

export type EditorHandle = {
	getValue: () => string;
	setValue: (value: string, name: string) => void;
};

export type Step = { filter: string; enabled?: boolean; params?: Record<string, unknown> };
export type HistogramName = keyof typeof schema.properties.histograms.properties;
export type OutputConfig = {
	output_prefix?: string;
	output_suffix?: string;
	background_color?: number[];
	jpeg_quality?: number;
	webp_quality?: number;
	webp_mode?: "lossy" | "lossless";
	statistics?: {
		alpha_mode?: string;
		histograms?: Partial<Record<HistogramName, boolean>>;
		descriptive?: { channels: HistogramName[]; percentiles?: number[] };
	};
};
type Document = OutputConfig & { pipeline: Step[]; output_extension?: unknown };

function parseDocument(text: string): Document {
	if (!text.trim()) return { pipeline: [] };
	const doc = JSON.parse(text);
	if (!Array.isArray(doc?.pipeline)) throw new Error('Expected a "pipeline" array.');
	for (const step of doc.pipeline) {
		if (step?.enabled !== undefined && typeof step.enabled !== "boolean") {
			throw new Error("Filter enabled must be true or false.");
		}
		if (typeof step?.filter !== "string" || !step.filter ||
			("params" in step && (!step.params || typeof step.params !== "object" || Array.isArray(step.params)))) {
			throw new Error("Each step needs a filter name and an optional params object.");
		}
	}
	return doc;
}

function readSteps(text: string): Document | null {
	if (!text.trim()) return { pipeline: [] };
	try {
		const doc = JSON.parse(text);
		return Array.isArray(doc?.pipeline) ? doc : null;
	} catch {
		return null;
	}
}

export function usePipelineEditor(engine: EngineModule, showToast: ShowToast, ref: Ref<EditorHandle>, potentialNameConflict: boolean, initial: EditorSettings) {
	const history = usePipelineHistory(initial.text);
	const { text, commit, correct } = history;
	const [filters, setFilters] = useState<Filter[] | null>(() => {
		if (initial.advanced) return null;
		try {
			parseDocument(initial.text);
			return getFilterRegistry(engine);
		} catch {
			return null;
		}
	});

	function openFriendly(source: string) {
		try {
			parseDocument(source);
			const registry = getFilterRegistry(engine);
			if (!registry) throw new Error("Filter registry unavailable.");
			setFilters(registry);
		} catch (error) {
			setFilters(null);
			showToast({
				type: "warning",
				title: "Check your pipeline in Advanced",
				message: error instanceof Error ? error.message : "Invalid pipeline.",
			});
		}
	}

	useImperativeHandle(ref, () => ({
		getValue: () => text,
		setValue: (source, name) => {
			if (filters) openFriendly(source);
			history.replace(source, "Apply " + name);
		},
	}));

	// Keep the original text (including formatting) until a visual edit is made.
	const doc = filters ? parseDocument(text) : null;
	const source = doc ?? readSteps(text);
	const formats = imageFormats.output;
	const extension = doc?.output_extension;
	const format = typeof extension === "string" && formats.includes(extension) ? extension : "auto";
	const resetFormat = potentialNameConflict && format !== "auto";

	useEffect(() => {
		if (!resetFormat) return;
		correct(JSON.stringify({ ...doc, output_extension: "auto" }, null, 2));
		showToast({
			type: "warning",
			title: "Output format changed to Auto",
			message: "Some images share a filename. Auto keeps their original extensions to prevent overwrites.",
		});
	}, [resetFormat, doc, showToast, correct]);
	return {
		text, history,
		restore(direction: Destination) {
			const next = history.navigate(direction);
			if (filters) {
				try { parseDocument(next); } catch { setFilters(null); }
			}
			return next;
		},
		appendStep: (step: Step, name: string) => {
			if (!source) return false;
			commit(JSON.stringify({ ...source, pipeline: [...source.pipeline, step] }, null, 2), "Add " + name, [...history.ids, history.newId()]);
			return true;
		},
		clearSteps: source?.pipeline.length ? () => {
			const next = JSON.stringify({ ...source, pipeline: [] }, null, 2);
			commit(next, "Clear pipeline", []);
			return next;
		} : null,
		setAdvanced(advanced: boolean) {
			history.boundary();
			if (advanced) setFilters(null);
			else openFriendly(text);
		},
		friendly: filters && doc ? {
			filters,
			steps: doc.pipeline,
			ids: history.ids, newId: history.newId,
			config: doc,
			onConfigChange: (patch: OutputConfig) => commit(JSON.stringify({ ...doc, ...patch }, null, 2), "Edit output settings", history.ids, true),
			format: potentialNameConflict ? "auto" : format,
			potentialNameConflict,
			onFormatChange: (output_extension: string) => commit(JSON.stringify({ ...doc, output_extension }, null, 2), "Change output format"),
			onChange: (pipeline: Step[], label: string, ids?: number[]) =>
				commit(JSON.stringify({ ...doc, pipeline }, null, 2), label, ids, !ids),
		} : null,
	};
}
