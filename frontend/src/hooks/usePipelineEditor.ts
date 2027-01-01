import type schema from "../../../engine/schemas/analysis.schema.json";
import type { EditorSettings } from "../features/workspace/types";
import { getOutputFormats } from "../imageFormats";
import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { getFilterRegistry, type Filter } from "../filterRegistry";
import type { EngineModule } from "../wasm";
import type { ShowToast } from "./useToast";

export type EditorHandle = {
	getValue: () => string;
	setValue: (value: string) => void;
};

export type Step = { filter: string; enabled?: boolean; params?: Record<string, unknown> };
export type HistogramName = keyof typeof schema.properties.histograms.properties;
export type OutputConfig = {
	output_prefix?: string;
	output_suffix?: string;
	background_color?: number[];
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
	const [revision, setRevision] = useState(0);
	const [text, setText] = useState(initial.text);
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
		setValue: (source) => {
			if (filters) openFriendly(source);
			setRevision(n => n + 1);
			setText(source);
		},
	}));

	// Keep the original text (including formatting) until a visual edit is made.
	const doc = filters ? parseDocument(text) : null;
	const source = doc ?? readSteps(text);
	const formats = getOutputFormats(engine);
	const extension = doc?.output_extension;
	const format = typeof extension === "string" && formats.includes(extension) ? extension : "auto";
	const resetFormat = potentialNameConflict && format !== "auto";

	useEffect(() => {
		if (!resetFormat) return;
		setText(JSON.stringify({ ...doc, output_extension: "auto" }, null, 2));
		showToast({
			type: "warning",
			title: "Output format changed to Auto",
			message: "Some images share a filename. Auto keeps their original extensions to prevent overwrites.",
		});
	}, [resetFormat, doc, showToast]);
	return {
		text, setText, revision,
		appendStep: (step: Step) => {
			if (!source) return false;
			setText(JSON.stringify({ ...source, pipeline: [...source.pipeline, step] }, null, 2));
			return true;
		},
		clearSteps: source?.pipeline.length ? () => {
			setRevision(n => n + 1);
			return JSON.stringify({ ...source, pipeline: [] }, null, 2);
		} : null,
		setAdvanced: (advanced: boolean) => advanced ? setFilters(null) : openFriendly(text),
		friendly: filters && doc ? {
			filters,
			steps: doc.pipeline,
			config: doc,
			onConfigChange: (patch: OutputConfig) => setText(JSON.stringify({ ...doc, ...patch }, null, 2)),
			formats,
			format: potentialNameConflict ? "auto" : format,
			potentialNameConflict,
			onFormatChange: (output_extension: string) => setText(JSON.stringify({ ...doc, output_extension }, null, 2)),
			onChange: (pipeline: Step[]) => setText(JSON.stringify({ ...doc, pipeline }, null, 2)),
		} : null,
	};
}
