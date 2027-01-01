import { LengthControl } from "./controls/LengthControl";
import { CollectionControl } from "./controls/CollectionControl";
import type { Parameter } from "../../../filterRegistry";
import ToggleSwitch from "../../ui/ToggleSwitch";
import { Knob } from "./Knob";
import { ParameterLabel } from "./ParameterLabel";
import { hexPattern, isColor } from "./controls/color";
import { ColorControl } from "./controls/ColorControl";
import { GradientSlider } from "./controls/GradientSlider";
import { SeedControl } from "./controls/SeedControl";
import { Point2DControl } from "./controls/Point2DControl";

type Props = {
	interpolation?: unknown;
	param: Parameter;
	value: unknown;
	initial: unknown;
	onChange: (value: unknown) => void;
};

function isPoint(value: unknown): value is [number, number] {
	return Array.isArray(value) && value.length === 2 &&
		value.every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}

function hintedControl({ param, value, initial, onChange }: Props) {
	const { name, type, uiHint, gradient, restriction: rule } = param;
	if (uiHint === "point2D" && type === "array" && rule.length === 2 && rule.elementType === "float" &&
		rule.elementRestriction?.min === 0 && rule.elementRestriction.max === 1 && isPoint(initial) && isPoint(value))
		return <Point2DControl name={name} value={value} initial={initial} onChange={onChange} />;
	if (isColor(param, value)) return <ColorControl name={name} value={value} onChange={onChange} />;
	if (typeof value !== "number" || typeof initial !== "number") return null;
	const { min, max } = rule;
	if (uiHint === "seed" && type === "int" && min === 0 && !rule.oddOnly && (rule.step ?? 1) === 1) {
		const limit = max ?? 2147483647;
		if (Number.isInteger(limit) && limit > 1 && Number.isInteger(value) && value >= 0 && value <= limit)
			return <SeedControl name={name} value={value} max={limit} onChange={onChange} />;
	}
	if (uiHint === "gradientSlider" && type === "float" && typeof min === "number" &&
		typeof max === "number" && max > min && value >= min && value <= max &&
		Array.isArray(gradient) && gradient.length >= 2 && gradient.every(stop => hexPattern.test(stop))) {
		return <GradientSlider name={name} value={value} initial={initial} min={min} max={max}
			gradient={gradient} onChange={onChange} />;
	}
	return null;
}

export function ParameterControl({ param, value, initial, onChange, interpolation }: Props) {
	const { name, type, restriction: rule } = param;
	if (type === "length" && typeof initial === "number")
		return <LengthControl param={param} value={value} initial={initial} onChange={onChange} />;
	if (type === "array" && rule.minLength != null && Array.isArray(value) && Array.isArray(initial))
		return <CollectionControl param={param} value={value} initial={initial}
			nearest={interpolation === "nearest"} onChange={onChange} />;
	const controlByHint = hintedControl({ param, value, initial, onChange });
	if (controlByHint) return (
		<div className={"friendly-hint hint-" + param.uiHint}>
			<ParameterLabel param={param} numeric={false} />
			{controlByHint}
		</div>
	);
	const options = rule.allowedValues;
	if ((type === "int" || type === "float") && typeof value === "number" && typeof initial === "number") {
		return (
			<div className="friendly-number">
				<ParameterLabel param={param} numeric />
				<Knob name={name} value={value} initial={initial} min={rule.min} max={rule.max}
					step={rule.step ?? (rule.oddOnly ? 2 : type === "int" ? 1 : undefined)} onChange={onChange} />
			</div>
		);
	}
	const { elementType, elementRestriction: element, length, labels } = rule;
	if (type === "array" && element && elementType && Array.isArray(initial) && Array.isArray(value) &&
		initial.length === length && value.length === length) {
		const update = (index: number, next: unknown) => onChange(value.map((v, i) => i === index ? next : v));
		if (elementType === "int" || elementType === "float") {
			if (!value.every(v => typeof v === "number")) return <span>Edit {name} in Advanced</span>;
			return (
				<div className="friendly-array">
					<ParameterLabel param={param} numeric />
					{value.map((v, i) => {
						const label = labels?.[i] ?? String(i);
						return (
							<div key={i} data-channel={label}>{label}
								<Knob name={name + " " + label} value={v} initial={initial[i]}
									min={element.min} max={element.max}
									step={element.step ?? (element.oddOnly ? 2 : elementType === "int" ? 1 : undefined)}
									onChange={next => update(i, next)} />
							</div>
						);
					})}
				</div>
			);
		}
		return <div>{value.map((v, i) => (
			<ParameterControl key={i} param={{
				name: name + " " + (labels?.[i] ?? i), description: param.description,
				type: elementType, restriction: element, defaultValue: initial[i],
			}} initial={initial[i]} value={v} onChange={next => update(i, next)} />
		))}</div>;
	}

	function control() {
		if (type === "bool" && typeof value === "boolean") {
			return <ToggleSwitch title={name} checked={value} onChange={onChange} />;
		}
		if (options && typeof value === "string") {
			return (
				<select aria-label={name} value={value} onChange={event => onChange(event.target.value)}>
					{!options.includes(value) && <option disabled>{value}</option>}
					{options.map(option => <option key={option}>{option}</option>)}
				</select>
			);
		}
		if (type === "string" && typeof value === "string") {
			return <input aria-label={name} value={value} onChange={event => onChange(event.target.value)} />;
		}
		return <span>Edit in Advanced</span>;
	}

	return <div className="friendly-row"><ParameterLabel param={param} numeric={false} />{control()}</div>;
}
