import { useContext } from "react";
import type { Parameter } from "../../../../filterRegistry";
import { LengthContext } from "../../../../imageDimensions";
import { Knob } from "../Knob";
import { ParameterLabel } from "../ParameterLabel";

const labels: Record<string, string> = {
	px: "px", percentMin: "% min", percentMax: "% max",
	percentWidth: "% width", percentHeight: "% height", percentDiagonal: "% diag",
};

type Props = { param: Parameter; value: unknown; initial: number; onChange: (value: unknown) => void };

export function LengthControl({ param, value, initial, onChange }: Props) {
	const context = useContext(LengthContext);
	const { name, restriction: { min, max, units } } = param;
	const raw = typeof value === "number" ? { value, unit: "px" } : value;
	if (!raw || typeof raw !== "object" || !("unit" in raw) || !("value" in raw) ||
		typeof raw.unit !== "string" || !units?.includes(raw.unit) || typeof raw.value !== "number" ||
		!Number.isFinite(raw.value) || raw.value <= 0 || Object.keys(raw).length !== 2 ||
		min === undefined || max === undefined ||
		(raw.unit === "px" && (!Number.isInteger(raw.value) || raw.value < min || raw.value > max)))
		return <p>Check {name} and its unit in JSON.</p>;

	const { unit, value: amount } = raw;
	const size = context?.size;
	const pixels = unit === "px";
	const factor = (unit: string) => size ? context.engine.lengthScale(size.width, size.height, unit) : 1;
	const clamp = (px: number) => Math.min(max, Math.max(min, Math.round(px)));
	const scale = factor(unit);
	const rounded = Math.round(amount * scale);
	const effective = clamp(rounded);

	function changeUnit(next: string) {
		// Without dimensions there is no equivalent scale. Use the registry default or 1%.
		if (next === "px") onChange(size ? effective : initial);
		else {
			const converted = size ? Number((effective / factor(next)).toPrecision(9)) : pixels ? 1 : amount;
			onChange({ value: converted, unit: next });
		}
	}

	return <div className="friendly-number length-control">
		<ParameterLabel param={param} numeric />
		<Knob key={unit} name={name} value={amount} initial={pixels ? initial : size ? Number((initial / scale).toPrecision(9)) : 1}
			min={pixels ? min : Number.MIN_VALUE} dialMin={pixels ? min : 0.001}
			max={pixels ? max : undefined} step={pixels ? 1 : undefined}
			onChange={next => onChange(pixels ? next : { value: next, unit })} />
		<select aria-label={name + " unit"} value={unit} onChange={event => changeUnit(event.target.value)}
			title={size ? "Convert using this image" : "Without an image, switching between px and % uses the default size"}>
			{units.map(u => <option key={u} value={u}>{labels[u] ?? u}</option>)}
		</select>
		{!pixels && size && <output aria-label={name + " in pixels"} title={size.width + " × " + size.height}>
			{effective} px{rounded !== effective && (rounded < effective ? " (min)" : " (max)")}
		</output>}
	</div>;
}
