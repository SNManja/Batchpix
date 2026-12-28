const palette = { X: "#261c37", o: "#fff9e8", r: "#f25779", p: "#ff9a92" };

// Each character is one cell on the 32 × 32 sprite. Merge the cells by color.
function pixels(rows: string[]) {
	return Object.entries(palette).map(([key, fill]) => {
		const d = rows
			.flatMap((row, y) => [...row].map((cell, x) => (cell === key ? `M${x} ${y}h1v1h-1z` : "")))
			.join("");
		return d ? <path key={key} fill={fill} d={d} /> : null;
	});
}

const eyes = [
	pixels([
		"..XXXX..........",
		".XooooX...XXXX..",
		"XooooooX.XooooX.",
		"XoooXXoX.XoXXoX.",
		"XoooXXoX.XoXXoX.",
		".XooooX...XXXX..",
		"..XXXX..........",
	]),
	pixels([
		"..........XXXXX.",
		".XXXXX..........",
		"................",
		"XXXXXXX..XXXXXXX",
		"XooXXoX..XooXXoX",
		".XoXXoX..XooXXoX",
		"..XXXX....XXXXX.",
	]),
	pixels([
		"....XX....XX....",
		"...XX......XX...",
		"................",
		".XXXXX....XXXXX.",
		"XoooooX..XoooooX",
		"XXXoooX..XoooXXX",
		".XXXXX....XXXXX.",
	]),
	pixels([
		"..XXXX..........",
		".XooooX.........",
		"XoXXoooX....XX..",
		"XoXXoooX......X.",
		"XooooooX..XXXXX.",
		".XooooX.........",
		"..XXXX..........",
	]),
	pixels([
		".....XXXXXX.....",
		"....XooooooX....",
		"...XoooooXXoX...",
		"...XoooooXXoX...",
		"...XooooooooX...",
		"....XooooooX....",
		".....XXXXXX.....",
	]),
];
const mouths = [
	pixels([".XXXXXXXXXX.", ".XooXXXoXXX.", ".XXXXXXX..."]),
	pixels(["X.........X.", "XXXXXXXXXXX.", ".XooXoXooX..", "..XXXXXXX..."]),
	pixels(["XXXXXXXXXXX.", "..XXXrrrX...", "....XrprX...", "....XrprX...", ".....XXX...."]),
	pixels(["...XXXXX....", "..XX...XXX..", ".XX......XX."]),
	pixels(["......XXX...", ".....XrrrX..", "......XXX..."]),
];
export function Face({ eyesIndex, mouthIndex }: { eyesIndex: number; mouthIndex: number }) {
	return (
		<>
			<g transform="translate(8 13)">{eyes[eyesIndex]}</g>
			<g transform="translate(10 21)">{mouths[mouthIndex]}</g>
		</>
	);
}
