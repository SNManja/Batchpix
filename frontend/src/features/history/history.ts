export type Cursor = { anchor: number; head: number };
export type Snapshot = { text: string; ids: number[]; cursor?: Cursor };
type Entry = { value: Snapshot; label: string };
export type History = {
	past: Entry[];
	current: Snapshot;
	future: Entry[];
	group?: symbol;
};

export function initialHistory(current: Snapshot): History {
	return { past: [], current, future: [] };
}

// Approximate UTF-16 storage plus card identities. The live document is never evicted.
function push(stack: Entry[], entry: Entry) {
	const next = [entry, ...stack];
	let budget = 8 * 1024 * 1024;
	for (let i = 0; i < next.length; i++) {
		const { text, ids } = next[i].value;
		budget -= text.length * 2 + ids.length * 8;
		if (budget < 0 || i === 100) return next.slice(0, i);
	}
	return next;
}

export function record(state: History, current: Snapshot, label: string, group?: symbol, before?: Cursor): History {
	if (current.text === state.current.text) return state;
	const previous = before ? { ...state.current, cursor: before } : state.current;
	const merge = group && state.group === group;
	const past = merge ? state.past : push(state.past, { value: previous, label });
	if (merge && past[0]?.value.text === current.text) {
		return { past: past.slice(1), current, future: [] };
	}
	return { past, current, future: [], group };
}

export type Destination = "undo" | "redo" | number;

// Numeric destinations are chronological positions, including the oldest retained state.
// Only the final snapshot is published to React and Live Preview.
export function travel(state: History, destination: Destination): History {
	const offset = destination === "undo" ? -1 : destination === "redo" ? 1 : destination - state.past.length;
	if (!Number.isInteger(offset) || offset < -state.past.length || offset > state.future.length) return state;
	let next = state;
	for (let i = 0; i < Math.abs(offset); i++) next = moveOne(next, offset < 0);
	return next;
}

function moveOne(state: History, undo: boolean): History {
	const [entry, ...rest] = undo ? state.past : state.future;
	if (!entry) return state;
	const opposite = push(undo ? state.future : state.past, { value: state.current, label: entry.label });
	return { current: entry.value, past: undo ? rest : opposite, future: undo ? opposite : rest };
}
