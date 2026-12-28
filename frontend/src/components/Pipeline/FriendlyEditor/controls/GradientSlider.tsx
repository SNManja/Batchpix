import { NumberField } from "./NumberField";

type Props = {
	name: string; value: number; min: number; max: number; initial: number;
	gradient: string[]; onChange: (value: number) => void;
};

export function GradientSlider({ name, value, min, max, initial, gradient, onChange }: Props) {
	return <>
		<NumberField name={name} min={min} max={max} value={value} onChange={onChange} />
		<button type="button" aria-label={"Reset " + name} title={"Reset " + name} onClick={() => onChange(initial)}>↺</button>
		<input type="range" min={min} max={max} step={(max - min) / 200} aria-label={name + " slider"}
			value={value} style={{ backgroundImage: "linear-gradient(to right, " + gradient.join(",") + ")" }}
			onChange={e => onChange(e.target.valueAsNumber)}
			onDoubleClick={() => onChange(initial)} />
	</>;
}
