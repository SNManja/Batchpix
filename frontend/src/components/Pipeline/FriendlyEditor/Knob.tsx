import { useRef, useState } from "react";

type Props = {
	name: string;
	value: number;
	initial: number;
	min?: number;
	max?: number;
	step?: number;
	// Allow a continuous dial to stop before zero without limiting precise manual input.
	dialMin?: number;
	endless?: boolean;
	onChange: (next: number) => void;
};

// Show compact registry defaults only when they round-trip to the same C++ float.
function displayDefault(value: number) {
	const compact = Number(value.toPrecision(7));
	return Math.fround(compact) === value ? compact : value;
}

export function Knob({ name, value, initial, min, max, step, dialMin = min, endless, onChange }: Props) {
	const [draft, setDraft] = useState<string | null>(null);
	const drag = useRef<{ x: number; y: number; position: number } | null>(null);
	const bounded = !endless && min != null && max != null && max > min;
	const unit = step ?? (bounded ? (max - min) / 100 : 0.01);
	const base = min ?? 0;
	const clamp = (n: number) => Math.max(dialMin ?? -Infinity, Math.min(max ?? Infinity, n));
	// An endless dial makes one revolution per 24 integer steps or two float units.
	const turns = (value - base) / (step ? step * 24 : 2);
	const fraction = bounded ? (clamp(value) - min) / (max - min) : turns - Math.floor(turns);
	const angle = bounded ? -135 + 270 * fraction : 360 * fraction;

	function update(n: number) {
		const snapped = step ? base + Math.round((n - base) / step) * step : n;
		const next = clamp(Number(snapped.toPrecision(12)));
		if (Number.isFinite(next) && next !== value) onChange(next);
	}

	return (
		<div className="dial">
			<div className="dial-face" role="spinbutton" tabIndex={0}
				aria-label={name + " dial"} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
				aria-description="Drag vertically or use arrow keys. Shift adjusts more slowly. Double-click or press Home to reset."
				onDoubleClick={() => onChange(initial)}
				onPointerDown={event => {
					if (event.button !== 0 || !event.isPrimary) return;
					event.currentTarget.setPointerCapture(event.pointerId);
					drag.current = { x: event.clientX, y: event.clientY, position: value };
				}}
				onLostPointerCapture={() => { drag.current = null; }}
				onPointerMove={event => {
					const d = drag.current;
					if (!d || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
					const distance = event.clientX - d.x + d.y - event.clientY;
					const sensitivity = unit / (step ? 8 : 1.5);
					d.position = clamp(d.position + distance * sensitivity / (event.shiftKey ? 10 : 1));
					d.x = event.clientX;
					d.y = event.clientY;
					update(d.position);
				}}
				onKeyDown={event => {
					const delta = unit / (event.shiftKey && !step ? 10 : 1);
					switch (event.key) {
						case "ArrowRight": case "ArrowUp": update(value + delta); break;
						case "ArrowLeft": case "ArrowDown": update(value - delta); break;
						case "Home": onChange(initial); break;
						default: return;
					}
					event.preventDefault();
				}}>
				<svg viewBox="0 0 64 64" aria-hidden="true">
					<g transform={bounded ? "rotate(135 32 32)" : "rotate(-90 32 32)"}
						fill="none" strokeWidth="3" strokeLinecap="round">
						<circle cx="32" cy="32" r="27" pathLength="100" stroke="var(--border)"
							strokeDasharray={bounded ? "75 100" : undefined} />
						<circle cx="32" cy="32" r="27" pathLength="100" stroke="currentColor"
							strokeDasharray={String(fraction * (bounded ? 75 : 100)) + " 100"} />
					</g>
					<circle cx="32" cy="32" r="21" fill="var(--panel-strong)" />
					<path d="M32 16v8" stroke="currentColor" strokeLinecap="round" strokeWidth="3"
						transform={`rotate(${angle} 32 32)`} />
				</svg>
			</div>
			<input type="number" aria-label={name} value={draft ?? (value === initial ? displayDefault(value) : value)} required
				min={min} max={max} step={step ?? "any"}
				onChange={event => {
					const input = event.currentTarget;
					setDraft(input.value);
					if (input.validity.valid) onChange(input.valueAsNumber);
				}}
				onBlur={() => setDraft(null)}
				onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
			/>
		</div>
	);
}
