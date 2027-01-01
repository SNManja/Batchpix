import { useContext } from "react";
import type { Parameter } from "../../../../filterRegistry";
import { LengthContext, readLength, resolvePixels } from "../../../../imageDimensions";
import { Knob } from "../Knob";
import { ParameterLabel } from "../ParameterLabel";

const labels: Record<string, string> = {
	px: "px", percentMin: "% min", percentMax: "% max",
	percentWidth: "% width", percentHeight: "% height", percentDiagonal: "% diag",
};

type Props = { param: Parameter; value: unknown; initial: number; onChange: (value: unknown) => void };

export function LengthControl({ param, value, initial, onChange }: Props) {
	const context = useContext(LengthContext);
	const { name, restriction: rule } = param;
	const { min, max, units, continuous, oddOnly } = rule;
	const raw = readLength(value, rule);
	if (!raw || !units || min === undefined || max === undefined)
		return <p>Check {name} and its unit in JSON.</p>;

	const { unit, value: amount } = raw;
	const size = context?.size;
	const pixels = unit === "px";
	const signed = min < 0;
	const factor = (unit: string) => size ? context.engine.lengthScale(size.width, size.height, unit) : 1;
	const scale = factor(unit);
	const { effective, limited } = resolvePixels(amount * scale, rule);
	const compact = (n: number) => Number(n.toPrecision(10));
	const step = pixels && !continuous ? (oddOnly ? 2 : 1) : undefined;

	function changeUnit(next: string) {
		// Without dimensions there is no equivalent scale. Use the registry default or 1%.
		if (next === "px") onChange(size ? compact(effective) : initial);
		else {
			const converted = size ? compact(effective / factor(next)) : pixels ? Math.sign(amount) : amount;
			onChange({ value: converted, unit: next });
		}
	}

	return <div className="friendly-number length-control">
		<ParameterLabel param={param} numeric />
		<Knob key={unit} name={name} value={amount} initial={pixels ? initial : size ? compact(initial / scale) : 1}
			min={pixels ? min : signed ? undefined : Number.MIN_VALUE} dialMin={pixels ? min : signed ? undefined : 0.001}
			max={pixels ? max : undefined} step={step} endless={rule.stride}
			onChange={next => onChange(pixels ? next : { value: next, unit })} />
		<select aria-label={name + " unit"} value={unit} onChange={event => changeUnit(event.target.value)}
			title={size ? "Convert using this image" : "Without an image, switching between px and % uses the default size"}>
			{units.map(u => <option key={u} value={u}>{labels[u] ?? u}</option>)}
		</select>
		{!pixels && size && <output aria-label={name + " in pixels"} title={size.width + " × " + size.height}>
			{compact(effective)} px{limited && (effective === min ? " (min)" : " (max)")}
		</output>}
	</div>;
}
