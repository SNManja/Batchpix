import { useImperativeHandle, useState, type Ref } from "react";
import { getFilterRegistry, type Filter } from "../filterRegistry";
import type { EngineModule } from "../wasm";
import type { ShowToast } from "./useToast";

export type EditorHandle = {
	getValue: () => string;
	setValue: (value: string) => void;
};

export type Step = { filter: string; params?: Record<string, unknown> };
type Document = { pipeline: Step[] };

function parseDocument(text: string): Document {
	if (!text.trim()) return { pipeline: [] };
	const doc = JSON.parse(text);
	if (!Array.isArray(doc?.pipeline)) throw new Error('Expected a "pipeline" array.');
	for (const step of doc.pipeline) {
		if (typeof step?.filter !== "string" || !step.filter ||
			("params" in step && (!step.params || typeof step.params !== "object" || Array.isArray(step.params)))) {
			throw new Error("Each step needs a filter name and an optional params object.");
		}
	}
	return doc;
}

export function usePipelineEditor(engine: EngineModule, showToast: ShowToast, ref: Ref<EditorHandle>) {
	const [revision, setRevision] = useState(0);
	const [text, setText] = useState("");
	const [filters, setFilters] = useState<Filter[] | null>(() => getFilterRegistry(engine));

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
	return {
		text, setText, revision,
		setAdvanced: (advanced: boolean) => advanced ? setFilters(null) : openFriendly(text),
		friendly: filters && doc ? {
			filters,
			steps: doc.pipeline,
			onChange: (pipeline: Step[]) => setText(JSON.stringify({ ...doc, pipeline }, null, 2)),
		} : null,
	};
}
