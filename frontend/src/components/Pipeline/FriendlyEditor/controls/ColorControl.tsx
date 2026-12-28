import { useState } from "react";
import { fromHex, hexPattern, toHex } from "./color";

type Props = { name: string; value: number[]; onChange: (value: number[]) => void };

export function ColorControl({ name, value, onChange }: Props) {
	const [draft, setDraft] = useState<string | null>(null);
	const hex = toHex(value);
	function update(next: string) {
		if (hexPattern.test(next) && next.toLowerCase() !== hex) onChange(fromHex(next));
	}
	return <>
		<input type="color" aria-label={name + " color"} value={hex}
			onChange={e => update(e.target.value)} />
		<input type="text" aria-label={name + " HEX"} spellCheck={false} maxLength={7}
			value={draft ?? hex.toUpperCase()} aria-invalid={draft !== null && !hexPattern.test(draft)}
			onChange={e => { setDraft(e.target.value); update(e.target.value); }}
			onBlur={() => setDraft(null)}
			onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
	</>;
}

export function ColorPair({ start, end, onSwap }: { start: number[]; end: number[]; onSwap: () => void }) {
	return <div className="color-pair">
		<span style={{ background: "linear-gradient(to right, " + toHex(start) + ", " + toHex(end) + ")" }} />
		<button type="button" onClick={onSwap}>⇄ Swap colors</button>
	</div>;
}
