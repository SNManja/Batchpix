const palette = {
	X: "#261c37",
	o: "#fff9e8",
	r: "#f25779",
	p: "#ff9a92",
	v: "#7754e9",
	b: "#61e6ff",
	y: "#ffdb43",
	g: "#9caec9",
	w: "#fff",
	l: "#24d875",
};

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

	<>
		<path
			fill={palette.X}
			d="M0 2h1V1h1V0h3v1h1v1h1v4H6v1H1V6H0zM8 2h1V1h1V0h4v1h1v1h1v4h-1v1h-1v1h-4V7H9V6H8z"
		/>
		<path fill={palette.o} d="M1 2h1V1h3v1h1v4H1zM9 2h1V1h4v1h1v4h-1v1h-4V6H9z" />
		<path fill="#c57d26" d="M2 3h4v3H2zM9 3h5v3H9z" />
		<path fill={palette.X} d="M3 3h3v3H3zM10 3h3v3h-3z" />
		<path fill="white" d="M3 3h1v1H3zM10 3h1v1h-1z" />
	</>,
	// Anime eyes
	pixels([
		"X.XXXX....XXXX.X",
		"XXXXXXX..XXXXXXX",
		"XowwXXo..oXXwwoX",
		"XowwXvo..ovXwwoX",
		"XovXXvo..ovXXvoX",
		"Xovbbwo..owbbvoX",
		".XbbboX..XobbbX.",
		"..XXXX....XXXX..",
	]),
	// Dead inside
	pixels([
		"................",
		"................",
		"................",
		"...XX......XX...",
		"...XX......XX...",
	]),
	// Dizzy
	pixels([
		".XXXXX....XXXXX.",
		"XoooooX..XoooooX",
		"XoXXXoX..XoXXXoX",
		"XoXoXoX..XoXoXoX",
		"XoooXoX..XoXoooX",
		"XXXXXoX..XoXXXXX",
		".ooooX....Xoooo.",
	]),
	// Rage
	pixels([
		"XX............XX",
		".XXX........XXX.",
		"X..XXX....XXX..X",
		"XXoooXXXXXXoooXX",
		".XooooX..XooooX.",
		"..XXXX....XXXX..",
	]),
	// Sleepy
	pixels([
		"................",
		".XXXXX....XXXXX.",
		"................",
		"XXXXXXX..XXXXXXX",
		"..XXX......XXX..",
		"................",
		".XXXX......XXXX.",
	]),
	// Heartbroken
	pixels([
		".XX.XX....XX.XX.",
		"XrrXrrX..XrrXrrX",
		"XrrrXrX..XrXrrrX",
		"XrrXrrX..XrrXrrX",
		".XrXrX....XrXrX.",
		"..XrX......XrX..",
		"...X........X...",
	]),
	// Starstruck
	pixels([
		"...X........X...",
		"..XyX......XyX..",
		"XXyyyXX..XXyyyXX",
		"XyyyyyX..XyyyyyX",
		".XyyyX....XyyyX.",
		".XyXyX....XyXyX.",
		"..X.X......X.X..",
	]),
	// KO
	pixels([
		"................",
		".XX..XX..XX..XX.",
		"..XXXX....XXXX..",
		"...XX......XX...",
		"..XXXX....XXXX..",
		".XX..XX..XX..XX.",
	]),
	// Suspicious
	pixels([
		"..........XXXXXX",
		".XXXXX..........",
		"................",
		"XXXXXXX..XXXXXXX",
		"..XoXXoX.XoXXoX.",
		"..XXXXX...XXXX..",
	]),
	// Unhinged
	pixels([
		"..XXXX..........",
		".XooooX.........",
		"XooooooX...XXX..",
		"XoXXoooX..XoooX.",
		"XoXXoooX..XoXoX.",
		"XooooooX...XXX..",
		".XooooX.........",
		"..XXXX..........",
	]),
	// Laser
	pixels([
		"................",
		"XX............XX",
		"XrXXXX....XXXXrX",
		"XrryrrX..XrryrrX",
		".XryyrX..XryyrX.",
		"..XXXX....XXXX..",
	]),
	// Crybaby
	pixels([
		"..XXXX....XXXX..",
		".XooooX..XooooX.",
		"XoXXooX..XooXXoX",
		"XoXXooX..XooXXoX",
		"XbbbbbX..XbbbbbX",
		".wbXwb....bwXbw.",
		".bb.wb....bw.bb.",
		".wb.bb....bb.bw.",
	]),
	// Happy
	pixels([
		"................",
		"...XX......XX...",
		"..XXXX....XXXX..",
		".XX..XX..XX..XX.",
		"XX....XXXX....XX",
	]),
	// Hypnotized
	pixels([
		".XXXXX....XXXXX.",
		"XvvvvvX..XvvvvvX",
		"XvXXXvX..XvXXXvX",
		"XvXwXvX..XvXwXvX",
		"XvvvXvX..XvXvvvX",
		"XXXXXvX..XvXXXXX",
		".vvvvX....Xvvvv.",
	]),
	// Money
	pixels([
		"..XlX......XlX..",
		"XlllllX..XlllllX",
		"XlXlXX...XlXlXX.",
		"XlllllX..XlllllX",
		".XXlXlX...XXlXlX",
		"XlllllX..XlllllX",
		"..XlX......XlX..",
	]),
	// Possessed
	pixels([
		"................",
		".XXXXX....XXXXX.",
		"XwwwwwX..XwwwwwX",
		"XwwwwwX..XwwwwwX",
		"XwwwwwX..XwwwwwX",
		".XXXXX....XXXXX.",
	]),
	// Reptile
	pixels([
		"..XXX......XXX..",
		".XyXyX....XyXyX.",
		"XyyXyyX..XyyXyyX",
		"XyyXyyX..XyyXyyX",
		"XyyXyyX..XyyXyyX",
		".XyXyX....XyXyX.",
		"..XXX......XXX..",
	]),
	// Shocked
	pixels([
		"..XXX......XXX..",
		".XoooX....XoooX.",
		"XoooooX..XoooooX",
		"XooXooX..XooXooX",
		"XoooooX..XoooooX",
		".XoooX....XoooX.",
		"..XXX......XXX..",
	]),
	// Robot
	pixels([
		"................",
		".XXXXXXXXXXXXXX.",
		"XggggggggggggggX",
		"XbXXbbbbbbbbXXbX",
		"XbbbbXXXXXXbbbbX",
		"XggggggggggggggX",
		".XXXXXXXXXXXXXX.",
	]),
	// Alien
	pixels([
		"XX............XX",
		"XowX........XwoX",
		"XwXXX......XXXwX",
		".XXXXX....XXXXX.",
		"..XXXXX..XXXXX..",
		"...XXXX..XXXX...",
		".....XX..XX.....",
	]),
	// Judgmental
	pixels([
		"...XXXX..XXXX...",
		"................",
		"XXXXXXX..XXXXXXX",
		"XoXXooX..XooXXoX",
		"XoooooX..XoooooX",
		".XXXXX....XXXXX.",
	]),
];
const mouths = [
	pixels([".XXXXXXXXXX.", ".XooXXXoXXX.", ".XXXXXXX..."]),
	pixels(["X.........X.", "XXXXXXXXXXX.", ".XooXoXooX..", "..XXXXXXX..."]),
	pixels(["XXXXXXXXXXX.", "..XXXrrrX...", "....XrprX...", "....XrprX...", ".....XXX...."]),
	pixels(["...XXXXX....", "..XX...XXX..", ".XX......XX."]),
	pixels(["......XXX...", ".....XrrrX..", "......XXX..."]),
	pixels(["..........XX", "X.......XXX.", ".XXXXXXX...."]),
	// Derp
	pixels([".XX......XX.", "...XXXXXXX..", "......XprrX.", ".......XprX.", "........XX.."]),
	// Zipped
	pixels(["............", "XXXXXXXXXXX.", "XgXgXgXgXoX.", "XXXXXXXXXgX.", "........XXX."]),
	// Vampire
	pixels(["XXXXXXXXXXXX", ".XooXXXXooX.", "..XoXrrXoX..", "..XoXXXXoX..", "...X....X..."]),
	// Braces
	pixels([".XXXXXXXXXX.", "XooooooooooX", "XgvgvgvgvgvX", "XooooooooooX", ".XXXXXXXXXX."]),
	// Buck teeth
	pixels(["XXXXXXXXXXXX", "..XooXXooX..", "..XooXXooX..", "..XooXXooX..", "..XXXXXXXX.."]),
	// Drool
	pixels(["...XXXXXX...", "..XXXXXXXX..", "..XXXXXXbX..", ".......XwX..", "........b..."]),
	// Nervous
	pixels(["..XXXXXXXX..", ".XooXooXooX.", ".XXXXXXXXXX.", ".XooXooXooX.", "..XXXXXXXX.."]),
	// Cat
	pixels([".....XX.....", "..X..XX..X..", "...XX..XX..."]),
	// Screaming
	pixels(["...XXXXXX...", "..XooooooX..", "..XXXXXXXX..", "..XXrrrrXX..", "...XXXXXX..."]),
	// Mustache
	pixels(["....XXXX....", "X.XXXXXXXX.X", "XXXXX..XXXXX", ".XX......XX.", "....XXXX...."]),
	// Missing tooth
	pixels(["XXXXXXXXXXXX", "XooooXXooooX", ".XoooXXoooX.", "..XXXXXXXX.."]),
	// Flat
	pixels(["............", "..XXXXXXXX.."]),
	// Bubblegum
	pixels([
		"..XXXXXXX...",
		"..X..XwprX..",
		"....XwwpprX.",
		"....XpppprX.",
		"....XppprrX.",
		".....XrrrX..",
		"......XXX...",
	]),
	// Pacifier
	pixels([
		"...XXXXXX...",
		"..XbbbbbbX..",
		"..XbbXXbbX..",
		"...XXyyXX...",
		"....XyyX....",
		".....XX.....",
	]),
	// Shark
	pixels(["XXXXXXXXXXXX", "XooXooXooXoX", ".XoXXoXXoXX.", ".XXoXXoXXoX.", "..XXXXXXXX.."]),
	// Stitched
	pixels(["..X..X..X...", "..X..X..X...", ".XXXXXXXXXX.", "...X..X..X..", "...X..X..X.."]),
	// Whistle
	pixels([".....XXX....", "....XrrrX...", "....XrXrX...", "....XrrrX...", ".....XXX...."]),
	// Rainbow
	pixels([
		"...XXXXXX...",
		"..XrylbvX...",
		"..XrylbvX...",
		"..XrylbvX...",
		"..XrylbvX...",
		"..XrylbvX...",
		"..XrylbvX...",
		"..XrylbvX...",
	]),
	// Disgusted
	<path fill="#000" d="M1 2V1h2V0h3v1h2v1h2V1h1v2H7V2H5V1H4v1z" />,
];

export function Face({
	eyesIndex,
	mouthIndex,
	raisedEyes = false,
}: {
	eyesIndex: number;
	mouthIndex: number;
	raisedEyes?: boolean;
}) {
	return (
		<>
			<g transform={raisedEyes ? "translate(8 12)" : "translate(8 13)"}>{eyes[eyesIndex]}</g>
			<g transform="translate(10 21)">{mouths[mouthIndex]}</g>
		</>
	);
}
