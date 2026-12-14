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
	if (name === "alpha" && Array.isArray(initial) && Array.isArray(value) && value.length === 3 &&
		value.every(channel => typeof channel === "number")) {
		return (
			<div className="friendly-rgb">
				<ParameterLabel param={param} numeric />
				{["R", "G", "B"].map((channel, i) => (
					<div key={channel} data-channel={channel}>{channel}
						<Knob name={name + " " + channel} value={value[i]} initial={initial[i]} min={0} max={1}
							onChange={next => onChange(value.map((v, j) => i === j ? next : v))} />
					</div>
				))}
			</div>
		);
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
		if (type === "string" && typeof value === "string" && name !== "alpha") {
			return <input aria-label={name} value={value} onChange={event => onChange(event.target.value)} />;
		}
		return <span>Edit in Advanced</span>;
	}

	return <div className="friendly-row"><ParameterLabel param={param} numeric={false} />{control()}</div>;
}
