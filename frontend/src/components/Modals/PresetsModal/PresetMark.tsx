import { memo } from "react";

// Hash each property independently, including for consecutive numeric IDs.
function hash(value: string) {
	let n = 2166136261;
	for (let i = 0; i < value.length; i++) {
		n = Math.imul(n ^ value.charCodeAt(i), 16777619);
	}
	n = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
	n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
	return (n ^ (n >>> 16)) >>> 0;
}

function waves(index: number, frequency: number) {
	return Array.from({ length: 31 }, (_, j) => {
		const x = j * 3 - 17;
		const y = 28 + (index - 6.5) * 6
			+ 9 * Math.sin(x / frequency + index * 0.19)
			+ 3 * Math.cos(x / 5 + index * 0.42);
		return `${x},${y.toFixed(2)}`;
	}).join(" ");
}

function polygon(sides: number, radius: number) {
	return Array.from({ length: sides }, (_, j) => {
		const angle = (2 * Math.PI * j) / sides;
		const x = 28 + radius * Math.cos(angle);
		const y = 28 + radius * Math.sin(angle);
		return `${x.toFixed(2)},${y.toFixed(2)}`;
	}).join(" ");
}

type PresetMarkProps = { id: string; className?: string };

export const PresetMark = memo(function PresetMark({ id, className }: PresetMarkProps) {
	const family = hash(`shape:${id}`) % 3;
	const hue = hash(`hue:${id}`) % 360;
	const angle = hash(`angle:${id}`) % 180;
	const twist = 3 + hash(`twist:${id}`) % 7;
	const sides = 3 + hash(`sides:${id}`) % 6;

	return (
		<svg className={className} viewBox="0 0 56 56" aria-hidden="true">
			<rect width="56" height="56" fill={`hsl(${hue} 34% 19%)`} />
			<g transform={`rotate(${angle} 28 28)`} fill="none">
				{Array.from({ length: 14 }, (_, i) => {
					const stroke = `hsl(${hue + i * 5} 80% 75%)`;
					if (family === 1) {
						return <polyline key={i} stroke={stroke} points={waves(i, twist + 3)} />;
					}

					const props = {
						stroke,
						opacity: 1 - i * 0.035,
						transform: `rotate(${i * twist} 28 28)`,
					};
					return family === 2 ? (
						<polygon key={i} {...props} points={polygon(sides, 5 + i * 2)} />
					) : (
						<ellipse key={i} {...props} cx={18 + i * 1.8} cy="28"
							rx={8 + i * 1.5} ry={13 + i * 1.8} />
					);
				})}
			</g>
		</svg>
	);
});
