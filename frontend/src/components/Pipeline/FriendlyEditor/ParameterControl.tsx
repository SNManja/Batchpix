import type { Parameter } from "../../../filterRegistry";
import ToggleSwitch from "../../ui/ToggleSwitch";
import { Knob } from "./Knob";
import { ParameterLabel } from "./ParameterLabel";

type Props = {
	param: Parameter;
	value: unknown;
	initial: unknown;
	onChange: (value: unknown) => void;
};

export function ParameterControl({ param, value, initial, onChange }: Props) {
	const { name, type, restriction: rule } = param;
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
