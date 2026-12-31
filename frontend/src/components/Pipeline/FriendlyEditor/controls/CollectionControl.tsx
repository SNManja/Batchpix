import { useState, type PointerEvent } from "react";
import type { Parameter, Rule } from "../../../../filterRegistry";
import { ParameterLabel } from "../ParameterLabel";
import { ColorControl } from "./ColorControl";
import { NumberField } from "./NumberField";
import { fromHex, toHex } from "./color";
import palettes from "./palettes.json";
import "./CollectionControl.css";

type Stop = { position: number; color: number[] };
type Props = {
	param: Parameter;
	value: unknown[];
	initial: unknown[];
	nearest: boolean;
	onChange: (items: unknown[]) => void;
};
const isRGB = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 &&
	v.every(x => Number.isFinite(x) && x >= 0 && x <= 1);
const rgbRule = (r?: Rule) => r?.length === 3 && r.elementType === "float" &&
	r.elementRestriction?.min === 0 && r.elementRestriction.max === 1;

function isGradient(items: unknown[]): items is Stop[] {
	return items.length >= 2 && items.every((s, i) => s && typeof s === "object" &&
		"color" in s && isRGB(s.color) && "position" in s && typeof s.position === "number" &&
		s.position >= 0 && s.position <= 1 &&
		(!i || Math.fround(s.position) > Math.fround((items[i-1] as Stop).position)));
}

function sample(stops: Stop[], position: number, nearest: boolean) {
	const i = stops.findIndex(stop => stop.position >= position);
	if (i < 0) return stops[stops.length - 1].color;
	if (!i) return stops[0].color;
	const a = stops[i-1], b = stops[i];
	const t = (position - a.position) / (b.position - a.position);
	if (nearest) return t < .5 ? a.color : b.color;
	return a.color.map((channel, j) => channel * (1 - t) + b.color[j] * t);
}

function Gradient({ stops, nearest, onChange, min, max }: {
	stops: Stop[]; nearest: boolean; onChange: (items: Stop[]) => void; min: number; max: number;
}) {
	const [selected, select] = useState(0);
	const active = Math.min(selected, stops.length - 1);
	const current = stops[active];
	const full = stops.length >= max;
	const swatches = stops.map(({ color, position }, i) => {
		const hex = toHex(color);
		if (!nearest) return hex + " " + position * 100 + "%";
		const start = i ? (stops[i-1].position + position) * 50 : 0;
		const end = i + 1 < stops.length ? (position + stops[i+1].position) * 50 : 100;
		return hex + " " + start + "% " + end + "%";
	});
	function move(i: number, x: number) {
		const position = Math.min(1, Math.max(0, x));
		if ((i && Math.fround(position) <= Math.fround(stops[i-1].position)) ||
			(i+1 < stops.length && Math.fround(position) >= Math.fround(stops[i+1].position))) return;
		onChange(stops.map((s, j) => i === j ? { ...s, position } : s));
	}
	function add(position: number) {
		if (full || stops.some(s => Math.fround(s.position) === Math.fround(position))) return;
		const next = [...stops, { position, color: sample(stops, position, nearest) }].sort((a,b) => a.position-b.position);
		select(next.findIndex(s => s.position === position));
		onChange(next);
	}
	function largestGap() {
		const edges = [0, ...stops.map(s => s.position), 1];
		let best = 0;
		for (let i = 1; i < edges.length - 1; i++)
			if (edges[i+1]-edges[i] > edges[best+1]-edges[best]) best = i;
		return (edges[best]+edges[best+1])/2;
	}
	function pointer(e: PointerEvent<HTMLButtonElement>) {
		const rect = e.currentTarget.parentElement!.getBoundingClientRect();
		return Math.round((e.clientX - rect.left) / rect.width * 10000) / 10000;
	}
	return <>
		<div className="gradient-track">
			<button type="button" className="gradient-bar" aria-label="Insert gradient stop" disabled={full}
				style={{ background: "linear-gradient(to right in srgb-linear, " + swatches.join(",") + ")" }}
				onClick={e => {
					const r = e.currentTarget.getBoundingClientRect();
					add(e.detail ? Math.max(0, Math.min(1, (e.clientX-r.left)/r.width)) : largestGap());
				}} />
			{stops.map((s, i) => <button type="button" key={i} role="slider" aria-label={"Stop " + (i+1)}
				aria-valuemin={0} aria-valuemax={1} aria-valuenow={s.position}
				className="gradient-pin" data-active={i === active}
				style={{ left: s.position * 100 + "%", background: toHex(s.color) }}
				onFocus={() => select(i)}
				onPointerDown={e => { select(i); e.currentTarget.setPointerCapture(e.pointerId); }}
				onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(i, pointer(e)); }}
				onKeyDown={e => {
					const step = e.shiftKey ? .001 : .01;
					if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
						e.preventDefault();
						move(i, s.position + (e.key === "ArrowLeft" ? -step : step));
					}
				}} />)}
		</div>
		<div className="friendly-hint" key={active}>
			<label>Position <NumberField name="Stop position" value={current.position} min={0} max={1}
				onChange={x => move(active,x)} /></label>
			<ColorControl name="Stop" value={current.color}
				onChange={color => onChange(stops.map((s,i) => i === active ? { ...s, color } : s))} />
		</div>
		<div className="collection-actions">
			<select aria-label="Selected stop" value={active} onChange={e => select(Number(e.target.value))}>
				{stops.map((s,i) => <option key={i} value={i}>{i+1} · {(100*s.position).toFixed(2)}%</option>)}
			</select>
			<button type="button" disabled={full} onClick={() => add(largestGap())}>+ Stop</button>
			<button type="button" disabled={stops.length <= min}
				onClick={() => onChange(stops.filter((_,i) => i !== active))}>Remove stop</button>
		</div>
	</>;
}

function Palette({ colors, onChange, min, max }: {
	colors: number[][]; onChange: (items: number[][]) => void; min: number; max: number;
}) {
	const [selected, select] = useState(0);
	const active = Math.min(selected, colors.length-1);
	return <>
		<div className="collection-actions">
			<select aria-label="Load palette" value="" onChange={e => {
				const choice = palettes[e.target.value as keyof typeof palettes];
				if (choice) { onChange(choice.map(fromHex)); select(0); }
			}}>
				<option value="" disabled>Load palette…</option>
				{Object.entries(palettes).map(([label, list]) =>
					<option key={label} disabled={list.length < min || list.length > max}>{label}</option>)}
			</select>
			<span>{colors.length} colors</span>
		</div>
		<div className="palette-grid">
			{colors.map((c,i) => <button type="button" key={i} style={{ background: toHex(c) }}
				aria-label={"Color " + (i+1)} title={toHex(c)} aria-pressed={active === i} onClick={() => select(i)} />)}
		</div>
		<div className="friendly-hint" key={active}>
			<ColorControl name="Palette" value={colors[active]}
				onChange={color => onChange(colors.map((c,i) => i === active ? color : c))} />
			<button type="button" disabled={colors.length >= max}
				onClick={() => { select(colors.length); onChange([...colors, [1,1,1]]); }}>+ Color</button>
			<button type="button" disabled={colors.length <= min}
				onClick={() => onChange(colors.filter((_,i) => i !== active))}>Remove color</button>
		</div>
	</>;
}

function Item({ value, onChange, label }: { value: unknown; onChange: (v: unknown) => void; label: string }) {
	const [draft, setDraft] = useState<string | null>(null);
	return <input aria-label={label} value={draft ?? JSON.stringify(value)} onBlur={() => setDraft(null)}
		onChange={e => {
			setDraft(e.target.value);
			try { onChange(JSON.parse(e.target.value)); } catch { /* incomplete JSON */ }
		}} />;
}

function Levels({ levels, onChange, min, max, lower, upper }: {
	levels: number[]; onChange: Props["onChange"]; min: number; max: number; lower: number; upper: number;
}) {
	// Split the widest gap, including unused space at either end.
	const edges = [lower, ...levels, upper];
	let gap = 0;
	for (let i = 1; i <= levels.length; ++i)
		if (edges[i+1] - edges[i] > edges[gap+1] - edges[gap]) gap = i;
	const midpoint = (edges[gap] + edges[gap+1]) / 2;
	return <>
		{levels.map((v,i) => <div className="collection-actions" key={i}>
			<span>{i+1}</span>
			<NumberField name={"Level " + (i+1)} value={v} min={edges[i]} max={edges[i+2]}
				onChange={next => {
					if (i > 0 && Math.fround(next) <= Math.fround(levels[i-1])) return;
					if (i+1 < levels.length && Math.fround(next) >= Math.fround(levels[i+1])) return;
					onChange(levels.map((x,j) => i === j ? next : x));
				}} />
			<button type="button" aria-label={"Remove level " + (i+1)} disabled={levels.length <= min}
				onClick={() => onChange(levels.filter((_,j) => i !== j))}>Remove</button>
		</div>)}
		<button type="button" disabled={levels.length >= max}
			onClick={() => onChange([...levels.slice(0,gap), midpoint, ...levels.slice(gap)])}>+ Level</button>
	</>;
}

export function CollectionControl({ param, value, initial, nearest, onChange }: Props) {
	const { minLength: min = 0, maxLength: max = Infinity, elementRestriction: item } = param.restriction;
	let editor;
	if (param.uiHint === "gradientEditor" && rgbRule(item?.fields?.color) && isGradient(value))
		editor = <Gradient stops={value} nearest={nearest} onChange={onChange} min={min} max={max} />;
	else if (param.uiHint === "palette" && rgbRule(item) && value.length && value.every(isRGB))
		editor = <Palette colors={value} onChange={onChange} min={min} max={max} />;
	else if (param.restriction.strictlyIncreasing === true && item?.min != null && item.max != null &&
		value.every((v): v is number => typeof v === "number"))
		editor = <Levels levels={value} onChange={onChange} min={min} max={max} lower={item.min} upper={item.max} />;
	else editor = <>
		{value.map((v,i) => <div key={i} className="collection-actions">
			<Item label={param.name + " " + (i+1)} value={v} onChange={next => onChange(value.map((x,j) => j === i ? next : x))} />
			<button type="button" disabled={value.length <= min} onClick={() => onChange(value.filter((_,j) => i !== j))}>Remove</button>
		</div>)}
		<button type="button" disabled={value.length >= max} onClick={() => onChange([...value, initial[0] ?? null])}>Add item</button>
	</>;
	return <div className="collection-control"><ParameterLabel param={param} numeric={false} />{editor}</div>;
}
