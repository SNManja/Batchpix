import { useRef, useState } from "react";
import { initialHistory, record, travel, type Cursor, type Destination } from "../features/history/history";

function countSteps(text: string) {
	try {
		const steps = JSON.parse(text)?.pipeline;
		return Array.isArray(steps) ? steps.length : 0;
	} catch {
		return 0;
	}
}

export function usePipelineHistory(initial: string) {
	const [state, setState] = useState(() => initialHistory({
		text: initial, ids: Array.from({ length: countSteps(initial) }, (_, i) => -1 - i),
	}));
	const nextId = useRef(0);
	const newId = () => nextId.current++;
	const gesture = useRef<symbol | undefined>(undefined);
	const typing = useRef<{ time: number; head: number; kind: string; group: symbol } | null>(null);

	function boundary() {
		gesture.current = undefined;
		typing.current = null;
	}

	function commit(text: string, label: string, ids = state.current.ids, continuous = false) {
		const group = continuous ? gesture.current : undefined;
		if (!continuous) boundary();
		setState(previous => record(previous, { text, ids }, label, group));
	}

	function editJSON(text: string, before: Cursor, cursor: Cursor, kind: string) {
		const last = typing.current;
		const time = performance.now();
		const merge = last && last.kind === kind && time - last.time < 600 &&
			before.anchor === before.head && before.head === last.head &&
			(kind === "input.type" || kind.startsWith("delete."));
		const group = merge ? last.group : Symbol();
		typing.current = { time, head: cursor.head, kind, group };
		const ids = Array.from({ length: countSteps(text) }, newId);
		setState(previous => record(previous, { text, ids, cursor }, "Edit JSON", group, before));
	}

	function navigate(direction: Destination) {
		boundary();
		const next = travel(state, direction);
		setState(next);
		return next.current.text;
	}

	return {
		...state.current, commit, editJSON, navigate, boundary, newId,
		past: state.past, future: state.future,
		undo: state.past[0]?.label, redo: state.future[0]?.label,
		replace(text: string, label: string) {
			commit(text, label, Array.from({ length: countSteps(text) }, newId));
		},
		correct(text: string) {
			setState(previous => ({ ...previous, current: { text, ids: previous.current.ids } }));
		},
		// A new pointer gesture or focus starts a distinct edit, even on the same control.
		controls: {
			onPointerDownCapture: () => { gesture.current = Symbol(); },
			onFocusCapture: (event: React.FocusEvent) => {
				// A point pad already committed its first movement on pointerdown.
				if (event.target instanceof HTMLInputElement) gesture.current = Symbol();
			},
			onKeyDownCapture: (event: React.KeyboardEvent) => {
				const field = event.target instanceof HTMLInputElement && ["text", "number"].includes(event.target.type);
				if (!field && !event.repeat) gesture.current = Symbol();
			},
		},
	};
}
