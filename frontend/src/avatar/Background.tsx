import { colors, scenes, type Scene } from "./model";

// Layer horizontal color bands from the horizon down, on the portrait's 32px grid.
function bands(...rows: [number, string][]) {
	return rows.map(([y, fill]) => <rect key={y} y={y} width="32" height={32 - y} fill={fill} />);
}
function cloud(x: number, y: number) {
	return (
		<g transform={`translate(${x} ${y})`}>
			<path fill="#fffce8" d="M0 4V2h2V1h2V0h4v1h1v2h3v1z" />
			<path fill="#c6eaff" d="M1 4h10v1H1z" />
		</g>
	);
}
const stars = (
	<path
		fill="#fff9cb"
		d="M2 2h1v1H2zM8 7h1v1H8zM18 3h1v1h-1zM29 12h1v1h-1zM2 21h1v1H2zM12 1h1v1h-1zM30 25h1v1h-1zM3 11h1v-1h1v1h1v1H5v1H4v-1H3zM23 7h1V6h1v1h1v1h-1v1h-1V8h-1z"
	/>
);
const sun = <path fill="#fff7af" d="M24 2h4v1h1v1h1v4h-1v1h-1v1h-4V9h-1V8h-1V4h1V3h1z" />;
const waves = (
	<path
		fill="#d4fff5"
		d="M0 17h4v1H0zM25 20h6v1h-6zM27 16h4v1h-4zM1 22h6v1H1zM0 24h8v1h16v-1h5v-1h3v3H0z"
	/>
);
function burst(x: number, y: number, fill: string) {
	return (
		<g transform={`translate(${x} ${y})`}>
			{[0, 90, 180, 270].map((angle) => (
				<path
					key={angle}
					transform={`rotate(${angle})`}
					fill={fill}
					d="M0 -6h1v2H0zM0 -3h1v2H0zM2 -3h1v1H2zM3 -4h1v1H3zM5 -4h1v1H5z"
				/>
			))}
			<path fill="#fffacd" d="M-1 -1h2v2h-2z" />
		</g>
	);
}
const art: Record<Scene, React.ReactNode> = {
	Flames: (
		<>
			{bands([0, "#281632"], [9, "#5a1b37"], [17, "#af2033"])}
			<path fill="#ef3826" d="M0 7h2v5h2v4h2v-6h2V6h2V3h1v7h2v8h9v-6h3V9h2V6h2v9h2V8h1v24H0z" />
			<path fill="#ff891e" d="M0 15h2v4h2v4h2v-7h3v9h14v-6h3v-6h2v7h2v-3h2v15H0z" />
			<path
				fill="#ffe453"
				d="M0 23h1v3h2v3h3v-4h2v5h16v-3h3v-5h2v6h2v-4h1v8H0zM4 6h1v2H4zM22 3h1v2h-1zM15 6h1v1h-1zM29 1h1v2h-1z"
			/>
		</>
	),
	Underwater: (
		<>
			{bands(
				[0, "#69f5e1"],
				[2, "#28c9d3"],
				[6, "#159cc7"],
				[12, "#1077ad"],
				[21, "#14518c"],
				[28, "#18386b"],
			)}
			<path
				fill="#b9fff888"
				d="M0 1h6v1H0zM8 2h6v1H8zM18 1h7v1h-7zM27 3h5v1h-5zM8 3h3v2H9v2H7v2H5V7h1V5h2zM20 3h2v2h-2v2h-2V5h2z"
			/>
			<path
				fill="#acfff4"
				d="M2 10h3v3H2zM3 11v1h1v-1zM4 6h1v1H4zM27 7h3v3h-3zM28 8v1h1V8zM29 15h1v1h-1zM15 4h1v1h-1z"
			/>
			<path fill="#20c48b" d="M2 32v-7H0v-4h1v2h1v-6h2v5h2v2H4v8zM28 32v-9h1v-5h2v8h-1v6z" />
			<path fill="#ff797b" d="M0 30h4v-3h2v2h2v3H0zM24 32v-3h2v-4h1v3h3v-2h2v6z" />
		</>
	),
	Beach: (
		<>
			{bands(
				[0, "#56bbf2"],
				[9, "#98e0fe"],
				[15, "#197bc7"],
				[18, "#23c9d4"],
				[22, "#65eddb"],
				[25, "#f8cf7c"],
			)}
			{sun}
			{cloud(7, 4)}
			{waves}
			<path fill="#99532e" d="M0 27V13h1V8h2V6h2v7H3v14z" />
			<path fill="#197653" d="M0 4h4V2h4V1h4v2H9v2h2v1h2v2H9V7H6v3H4V7H2v2H0z" />
			<path fill="#fff3b4" d="M0 28h6v1H0zM3 30h2v1H3zM25 27h5v1h-5zM29 30h2v1h-2z" />
		</>
	),
	Clouds: (
		<>
			{bands([0, "#458ee9"], [6, "#58adff"], [13, "#78caff"], [22, "#a8e6ff"])}
			{cloud(-3, 4)}
			{cloud(13, 1)}
			{cloud(24, 10)}
			{cloud(-5, 17)}
			{cloud(22, 23)}
			{cloud(2, 27)}
		</>
	),
	Inferno: (
		<>
			{bands(
				[0, "#440f30"],
				[4, "#951432"],
				[8, "#e7342b"],
				[15, "#ff7432"],
				[24, "#b2162e"],
				[27, "#ff561b"],
			)}
			<path fill="#ffba39" d="M12 1h8v2h2v2h1v7H9V5h1V3h2zM1 28h10v1H1zM17 30h15v1H17zM24 26h6v1h-6z" />
			<path
				fill="#300e29"
				d="M0 2h2v5h2v4h2v6h4v9H0zM32 5h-2v4h-2v4h-2v4h-4v8h10zM0 30h4v1h5v1H0zM25 32v-1h3v-2h4v3z"
			/>
			<path fill="#ff5222" d="M1 13h2v4H2v4H1zM29 16h1v5h-1zM5 4h1v1H5zM26 6h1v1h-1z" />
		</>
	),
	"Rolling hills": (
		<>
			{bands([0, "#1760ca"], [5, "#2581e7"], [10, "#4ba5f3"], [14, "#93d8ff"], [19, "#439440"])}
			{cloud(-3, 5)}
			{cloud(19, 2)}
			{cloud(27, 11)}
			<path fill="#95d344" d="M0 15h8v1h5v1h4v2h4v2h6v2h5v9H0z" />
			<path fill="#69b42d" d="M0 19h6v1h6v2h4v2h7v2h9v6H0z" />
			<path fill="#337f3b" d="M0 29h6v-2h8v-2h8v-2h5v-1h5v10H0z" />
			<path fill="#c7ef55" d="M1 17h4v1H1zM2 21h1v1H2zM5 24h2v1H5zM27 28h2v1h-2z" />
		</>
	),
	Mountains: (
		<>
			{bands([0, "#feab93"], [5, "#ffd199"], [12, "#ffe2b7"], [21, "#586492"])}
			<path fill="#647ba9" d="M0 12h2V9h2V6h2V3h2v3h2v3h2v3h8v-2h2V7h2V4h2v3h2v3h2v3h2v13H0z" />
			<path
				fill="#f1fcff"
				d="M2 10V9h2V6h2V3h2v3h2v3h2v2H9V9H7v3H5V9H4v1zM20 12v-2h2V7h2V4h2v3h2v3h2v3h-2v-2h-3V9h-2v3z"
			/>
			<path fill="#344471" d="M0 15h2v2h3v2h3v3h14v-2h3v-2h3v-3h4v17H0z" />
			<path fill="#192e45" d="M0 27h2v-3H1v-2h1v-3h1v3h1v2H3v3h5v2h17v-4h2v-3h1v-3h1v3h1v3h2v7H0z" />
		</>
	),
	"Outer space": (
		<>
			{bands([0, "#151538"], [15, "#302161"], [25, "#54357f"])}
			{stars}
			<path fill="#ff8a80" d="M6 2h4v1h1v1h1v4h-2v1H6V8H5V7H4V4h2z" />
			<path fill="#ffdda6" d="M1 8h3V7h3V6h3V5h3V4h2v2h-2v1h-3v1H7v1H4v1H1z" />
			<path fill="#9760da" d="M0 29h5v1h4v2H0zM22 32v-2h4v-2h3v-1h3v5z" />
		</>
	),
	Fireworks: (
		<>
			{bands([0, "#161741"], [16, "#40206d"], [24, "#763979"])}
			{burst(6, 7, "#ff7696")}
			{burst(25, 6, "#ffdc57")}
			{burst(30, 19, "#6dffe2")}
			<path fill="#16142c" d="M0 23h3v3h3v-2h3v5h16v-5h3v2h2v-4h2v10H0z" />
			<path fill="#ffcb87" d="M1 25h1v1H1zM3 28h1v1H3zM27 29h1v1h-1zM30 27h1v1h-1z" />
		</>
	),
	Sunset: (
		<>
			{bands(
				[0, "#6432a5"],
				[4, "#af479a"],
				[8, "#ef6984"],
				[11, "#ffa66c"],
				[15, "#ffda75"],
				[18, "#7d438e"],
				[24, "#412868"],
			)}
			{sun}
			<path
				fill="#ff9b85"
				d="M0 6h8v1H0zM15 8h17v1H15zM24 19h7v1h-7zM27 22h5v1h-5zM2 23h8v1H2zM0 27h5v1H0zM18 30h10v1H18z"
			/>
		</>
	),
};
export function Background({ index }: { index: number | string }) {
	if (typeof index === "string") return <rect width="32" height="32" fill={index} />;
	return index < colors.bg.length ? (
		<rect width="32" height="32" fill={colors.bg[index]} />
	) : (
		art[scenes[index - colors.bg.length]]
	);
}
