import type { PointerEvent } from "react";
import { NumberField } from "./NumberField";
import "./Point2DControl.css";

type Point = [number, number];
type Props = {
	name: string;
	value: Point;
	initial: Point;
	onChange: (next: Point) => void;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const snap = (v: number) => Math.round(clamp(v) * 1000) / 1000;

export function Point2DControl({ name, value, initial, onChange }: Props) {
	const [x, y] = value;
	function move(event: PointerEvent<HTMLDivElement>) {
		const rect = event.currentTarget.getBoundingClientRect();
		const nextX = snap((event.clientX - rect.left) / rect.width);
		const nextY = snap((event.clientY - rect.top) / rect.height);
		if (nextX !== x || nextY !== y) onChange([nextX, nextY]);
	}
	return <>
		<button type="button" title={"Reset " + name} aria-label={"Reset " + name}
			onClick={() => onChange(initial)}>↺</button>
		<div className="point-pad" role="group" tabIndex={0} aria-label={name + " pad"}
			aria-description="Drag or use arrow keys. Shift for precision. Double-click or press Home to reset."
			onPointerDown={event => {
				if (!event.isPrimary || event.button !== 0) return;
				event.currentTarget.setPointerCapture(event.pointerId);
				move(event);
			}}
			onPointerMove={event => {
				if (event.isPrimary && event.currentTarget.hasPointerCapture(event.pointerId)) move(event);
			}}
			onDoubleClick={() => onChange(initial)}
			onKeyDown={event => {
				const step = event.shiftKey ? 0.001 : 0.01;
				switch (event.key) {
					case "ArrowLeft": onChange([snap(x - step), y]); break;
					case "ArrowRight": onChange([snap(x + step), y]); break;
					case "ArrowUp": onChange([x, snap(y - step)]); break;
					case "ArrowDown": onChange([x, snap(y + step)]); break;
					case "Home": onChange(initial); break;
					default: return;
				}
				event.preventDefault();
			}}>
			<span className="point-x" style={{ left: x * 100 + "%" }} />
			<span className="point-y" style={{ top: y * 100 + "%" }} />
			<span className="point-handle" style={{ left: x * 100 + "%", top: y * 100 + "%" }} />
		</div>
		<div className="point-coordinates">
			<label>X <NumberField name={name + " X"} min={0} max={1} value={x}
				onChange={next => onChange([next, y])} /></label>
			<label>Y <NumberField name={name + " Y"} min={0} max={1} value={y}
				onChange={next => onChange([x, next])} /></label>
		</div>
	</>;
}
