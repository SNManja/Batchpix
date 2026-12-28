import { useRef } from "react";
import { NumberField } from "./NumberField";

type Props = { name: string; value: number; max: number; onChange: (value: number) => void };

export function SeedControl({ name, value, max, onChange }: Props) {
	const lastFixed = useRef(1);
	function roll() {
		const candidate = 1 + Math.floor(Math.random() * (max - 1));
		onChange(candidate >= value ? candidate + 1 : candidate);
	}
	return <>
		<select aria-label={name + " mode"} value={value ? "fixed" : "random"}
			onChange={() => {
				if (value) lastFixed.current = value;
				onChange(value ? 0 : lastFixed.current);
			}}>
			<option value="fixed">Fixed</option>
			<option value="random">Random</option>
		</select>
		{value === 0 ? <small>New each run</small> : <>
			<NumberField name={name} min={1} max={max} step={1} value={value} onChange={onChange} />
			<button type="button" title="Generate another fixed seed" aria-label="Generate another fixed seed"
				onClick={roll}>⚄</button>
		</>}
	</>;
}
