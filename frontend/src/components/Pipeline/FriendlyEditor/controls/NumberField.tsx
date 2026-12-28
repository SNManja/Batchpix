import { useState } from "react";

type Props = {
	name: string; value: number; min: number; max: number; step?: number;
	onChange: (value: number) => void;
};

export function NumberField({ name, value, min, max, step, onChange }: Props) {
	const [draft, setDraft] = useState<string | null>(null);
	return <input type="number" aria-label={name} min={min} max={max} step={step ?? "any"}
		value={draft ?? value} required onBlur={() => setDraft(null)}
		onChange={e => {
			const input = e.currentTarget;
			setDraft(input.value);
			if (input.validity.valid && input.valueAsNumber !== value) onChange(input.valueAsNumber);
		}}
		onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}
