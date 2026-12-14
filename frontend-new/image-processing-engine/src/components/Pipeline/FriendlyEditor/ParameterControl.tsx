import { useState } from "react";
import type { Parameter } from "../../../filterRegistry";
import ToggleSwitch from "../../ui/ToggleSwitch";

type Props = {
	param: Parameter;
	value: unknown;
	onChange: (value: unknown) => void;
};

function NumberField({ name, value, min, max, step, onChange }: {
	name: string;
	value: number;
	min?: number;
	max?: number;
	step: number | "any";
	onChange: (value: number) => void;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	return (
		<input type="number" aria-label={name} value={draft ?? value} required
			min={min} max={max} step={step}
			onChange={event => {
				const input = event.currentTarget;
				setDraft(input.value);
				if (input.validity.valid) onChange(input.valueAsNumber);
			}}
			onBlur={() => setDraft(null)}
			onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
		/>
	);
}

export function ParameterControl({ param, value, onChange }: Props) {
	const { name, type, restriction: rule } = param;
	const options = rule.allowedValues;

	if (type === "bool" && typeof value === "boolean") {
		return <ToggleSwitch label={name} checked={value} onChange={onChange} />;
	}

	function control() {
		if (name === "alpha" && Array.isArray(value) && value.length === 3 &&
			value.every(channel => typeof channel === "number")) {
			return (
				<div className="friendly-rgb">
					{["R", "G", "B"].map((channel, i) => (
						<label key={channel}>{channel}
							<NumberField name={name + " " + channel} value={value[i]} min={0} max={1}
								step="any" onChange={next => onChange(value.map((v, j) => i === j ? next : v))} />
						</label>
					))}
				</div>
			);
		}
		if (options && typeof value === "string") {
			return (
				<select aria-label={name} value={value} onChange={event => onChange(event.target.value)}>
					{!options.includes(value) && <option disabled>{value}</option>}
					{options.map(option => <option key={option}>{option}</option>)}
				</select>
			);
		}
		if ((type === "int" || type === "float") && typeof value === "number") {
			return <NumberField name={name} value={value} min={rule.min} max={rule.max}
				step={rule.step ?? (rule.oddOnly ? 2 : type === "int" ? 1 : "any")} onChange={onChange} />;
		}
		if (type === "string" && typeof value === "string" && name !== "alpha") {
			return <input aria-label={name} value={value} onChange={event => onChange(event.target.value)} />;
		}
		return <span>Edit in Advanced</span>;
	}

	return <div className="friendly-row"><span>{name}</span>{control()}</div>;
}
