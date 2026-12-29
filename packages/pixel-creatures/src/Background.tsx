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
function edges(children: React.ReactNode) {
	return (
		<>
			{children}
			<g transform="translate(32 0) scale(-1 1)">{children}</g>
		</>
	);
}
const art: Record<Scene, React.ReactNode> = {
	Ice: (
		<>
			{bands([0, "#3977c6"], [12, "#63bbea"], [24, "#99efff"])}
			{[0, 1].map((i) => (
				<g key={i} transform={i ? "translate(32 0) scale(-1 1)" : undefined}>
					<path
						fill="#b4f6ff"
						d="M0 0h14v2h-3v3H9v6H8v3H7V7H5V5H3v6H2v6H1v2H0zM0 32V21h1v4h2v-6h1v-4h1v4h1v9h4v4z"
					/>
					<path fill="#fff" d="M0 0h13v1H9v2H6v1H2v5H1v4H0zM7 5h1v5H7zM3 22h1v-3h1v6H4v3H3z" />
				</g>
			))}
			{stars}
		</>
	),
	Water: (
		<>
			{bands([0, "#1252a2"])}
			{Array.from({ length: 7 }, (_, i) => (
				<g key={i} transform={`translate(${i % 2 ? -5 : 0} ${i * 5 - 2})`}>
					{[0, 10, 20, 30].map((x) => (
						<g key={x} transform={`translate(${x} 0)`}>
							<path fill={i % 2 ? "#1183cc" : "#165eb5"} d="M0 3h2V2h1V1h1V0h4v1h1v2h1v6H0z" />
							<path fill="#52d8ec" d="M0 3h2V2h1V1h1V0h4v1H5v1H4v1H3v1H0zM6 3h2v1H6z" />
							<path fill="#efffff" d="M4 0h4v1h1v1H7V1H4z" />
						</g>
					))}
				</g>
			))}
		</>
	),
	Earth: (
		<>
			{bands([0, "#693d36"], [13, "#543039"], [25, "#382639"])}
			{[0, 8, 16, 24].map((y) => (
				<g key={y} transform={`translate(0 ${y})`}>
					<path fill="#995036" d="M0 1h4v2h6V1h6v2h8V1h5V0h3v6h-4v1h-6V5H10v2H3V5H0z" />
					<path fill="#d4864d" d="M0 1h4v1H0zM5 4h3v1H5zM25 2h3v2h-3zM29 0h3v1h-3z" />
					<path fill="#442a33" d="M1 4h2v2H1zM30 3h1v2h-1zM8 7h3v1H8z" />
				</g>
			))}
			<path fill="#76a638" d="M0 0h32v4h-2v2h-2V3h-5v2h-6V3H9v2H6v2H4V4H0z" />
			<path fill="#bada51" d="M0 0h32v1h-6v1h-7V1H8v2H6V2H0z" />
		</>
	),
	Plasma: (
		<>
			{bands([0, "#1e104b"], [11, "#46138a"], [23, "#290c61"])}
			{[0, 90, 180, 270].map((angle) => (
				<g key={angle} transform={`rotate(${angle} 16 16)`}>
					<path fill="#942ceb" d="M0 1h5v2h3v3h2v4h4v5h-4v-3H7V9H3V6H0z" />
					<path fill="#ff59e7" d="M0 2h4v2h2v3h3v4h3v2H8v-3H6V8H4V5H0zM6 6h4V4h2V3h2v2h-3v2H6z" />
					<path fill="#fff4ff" d="M0 3h3v1h2v4h3v2H7V9H4V5H2V4H0zM12 3h1v1h-1z" />
				</g>
			))}
			{stars}
		</>
	),
	Castle: (
		<>
			{bands([0, "#5855a7"], [5, "#cd80b5"], [10, "#ffbf99"], [17, "#605783"], [26, "#363059"])}
			{stars}
			{[0, 1].map((i) => (
				<g key={i} transform={i ? "translate(34 2) scale(-1 1)" : "translate(-2 2)"}>
					<path fill="#3b345a" d="M1 28V10H0V8h1V7h1V5h1V3h1V0h1v4h1v2h1v2h1v2H7v5h2v-2h2v2h6v13z" />
					<path fill="#f74559" d="M5 0h5v1h2v1H5zM1 8h1V7h1V5h1V4h1v3H4v2H1z" />
					<path fill="#a99cc7" d="M1 10h6v1H5v12H1zM7 16h6v6H7z" />
					<path fill="#655b91" d="M1 14h2v1H1zM3 18h2v1H3zM1 21h2v1H1z" />
					<path fill="#fff197" d="M3 12h1v2H3zM3 16h1v2H3zM8 17h1v2H8z" />
					<path fill="#233255" d="M0 20h2v3h3v2h5v7H0z" />
				</g>
			))}
		</>
	),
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
	"Enchanted forest": (
		<>
			{bands([0, "#112443"], [9, "#115054"], [20, "#227465"], [27, "#103444"])}
			{edges(
				<>
					<path fill="#241937" d="M0 0h4v6h2V4h3v2H7v3H4v14H2v3H0z" />
					<path fill="#268358" d="M0 0h12v2H9v2H5v2H0z" />
					<path fill="#b6f9bd" d="M1 24h2v6H1zM6 25h2v5H6z" />
					<path fill="#f45283" d="M0 25v-3h1v-1h2v1h1v3zM5 25v-2h4v2z" />
					<path fill="#ffeba0" d="M0 23h1v1H0zM2 22h1v1H2zM6 23h1v1H6z" />
				</>,
			)}
			{stars}
		</>
	),
	Cyberpunk: (
		<>
			{bands([0, "#251047"], [7, "#742399"], [15, "#ff55ab"])}
			<path fill="#161439" d="M0 32V6h2V1h1v5h3v10h2V9h4v12h10V8h2V5h3v8h1V3h4v29z" />
			<path
				fill="#05e7ff"
				d="M0 7h5v1H0zM1 9h3v1H1zM0 25h6v2H0zM29 4h2v7h-2zM24 7h2v1h-2zM28 19h4v1h-4zM28 22h4v1h-4z"
			/>
			<path fill="#ff409b" d="M1 12h4v10H1zM28 12h4v5h-4zM24 26h7v2h-7zM2 2h1v1H2z" />
			<path fill="#ffe1ff" d="M2 13h2v1H2zM2 15h1v2H2zM2 18h2v2H2zM29 13h1v3h-1z" />
		</>
	),
	Cemetery: (
		<>
			{bands([0, "#252347"], [7, "#574280"], [18, "#a084af"], [26, "#21182f"])}
			{sun}
			<path
				fill="#19172b"
				d="M1 4h2v1h2V4h2v2H5v1H3V6H1zM21 10h2v1h2v-1h2v2h-2v1h-2v-1h-2zM2 25V14h2v11zM0 17h6v2H0zM26 27v-7h1v-2h4v2h1v7z"
			/>
			<path fill="#716080" d="M27 26v-6h1v-1h2v1h1v6zM1 28h7v1H1zM23 30h7v1h-7z" />
			<path fill="#302445" d="M28 21h2v1h-2zM28 23h2v1h-2z" />
		</>
	),
	Desert: (
		<>
			{bands([0, "#5bcbef"], [10, "#ffe6ac"], [18, "#e68a42"], [24, "#ffce70"])}
			{sun}
			<path fill="#ffbd53" d="M0 18v-2h2v-3h2v-3h2V7h2v3h2v8zM23 18v-7h4v2h2v3h2v2z" />
			<path fill="#b25b30" d="M6 7h2v3h2v3h2v3h2v2H6zM27 13h2v3h2v2h-4zM0 28h7v1H0zM25 25h7v1h-7z" />
			<path fill="#28775b" d="M2 27V15h2v6h1v-3h1v5H4v4zM0 18h1v2h2v2H0zM28 30V19h2v5h1v-2h1v4h-2v4z" />
		</>
	),
	Japan: (
		<>
			{bands([0, "#ffd1db"], [12, "#ffecdb"], [24, "#9c7ac2"])}
			<path fill="#a6203b" d="M3 4h3v25H3zM26 4h3v25h-3zM1 4h30v2H1zM0 8h32v2H0z" />
			<path fill="#392334" d="M0 1h3v1h26V1h3v3H0zM3 25h3v4H3zM26 25h3v4h-3z" />
			{edges(<path fill="#f76daa" d="M0 11h3v2h2v2H2v2H0zM1 20h1v1H1zM0 28h4v-1h4v5H0zM6 6h2v1H6z" />)}
		</>
	),
	Swamp: (
		<>
			{bands([0, "#596e47"], [9, "#9bac65"], [19, "#245f58"], [25, "#164047"])}
			{edges(<path fill="#1b4035" d="M0 0h14v2h-3v3H9V3H7v6H6V4H3v9h1v4h2v3H0z" />)}
			<path fill="#9fce4b" d="M0 23h6v2H0zM0 28h7v2H0zM25 21h7v2h-7zM27 27h5v2h-5zM5 3h1v4H5z" />
			<path fill="#ff92bc" d="M0 26h1v1h1v-2h1v2h1v1H0zM28 25h1v1h1v-2h1v3h-3z" />
			{stars}
		</>
	),
	"Crystal cave": (
		<>
			{bands([0, "#160e36"], [10, "#342369"], [20, "#784bb8"], [28, "#302153"])}
			{edges(
				<>
					<path fill="#8653e9" d="M0 0h9v2H6v4H5v4H4V6H2V4H0zM0 30V16h1v-3h1v-3h1v3h1v3h1v14z" />
					<path fill="#edb8ff" d="M2 11h1v16H2zM1 14h1v5H1zM4 1h1v5H4z" />
					<path fill="#46cefc" d="M0 29v-6h2v3h2v-4h1v-3h1v8h2v2z" />
				</>,
			)}
			{stars}
		</>
	),
	Jurassic: (
		<>
			{bands([0, "#ef9472"], [9, "#f8c67b"], [19, "#558447"], [27, "#1c523a"])}
			<path fill="#6a4350" d="M19 19v-5h3v-4h2V7h5v4h1v4h2v4zM23 0h8v3h-3v2h-3V3h-2z" />
			<path fill="#ff5125" d="M24 7h5v4h1v4h-2v-4h-1V9h-2v3h-2V9h1z" />
			<path
				fill="#214936"
				d="M1 27V7h2v20zM0 4h3V2h4v2H4v1h4v2h2v2H7V7H3v2H0zM0 21h4v-3h2v6H0zM26 27v-6h2v2h1v-5h3v9z"
			/>
			<path fill="#9dc749" d="M0 26h4v2h2v2H2v-2H0zM28 30v-3h2v-2h2v4h-2v1z" />
		</>
	),
	Vaporwave: (
		<>
			{bands([0, "#45248b"], [6, "#a444ad"], [12, "#ff6bb0"], [19, "#281451"])}
			<path fill="#ffdc74" d="M21 5V3h2V2h5v1h2v2zM20 6h11v2H20zM21 9h9v1h-9zM23 11h5v1h-5z" />
			<path fill="#ee5cf7" d="M0 19h32v1H0zM0 22h32v1H0zM0 26h32v1H0zM0 31h32v1H0z" />
			{edges(<path fill="#58e7ff" d="M0 25v-2h2v-2h2v-2h2v2H4v2H2v2zM3 32v-3h2v-3h2v-3h2v3H7v3H5v3z" />)}
		</>
	),
	Matrix: (
		<>
			{bands([0, "#04110e"])}
			{Array.from({ length: 8 }, (_, x) => (
				<g key={x} transform={`translate(${4 * x} ${((x * 7) % 11) - 9})`}>
					{Array.from({ length: 10 }, (_, y) => (
						<path
							key={y}
							transform={`translate(0 ${y * 4})`}
							fill={["#147345", "#22da61", "#bcffce", "#084429", "#0d5231"][(x + y) % 5]}
							d={(x * 3 + y) % 3 === 0 ? "M1 0h1v3H1z" : "M0 0h3v3H0zM1 1v1h1V1z"}
						/>
					))}
				</g>
			))}
		</>
	),
	"Gaming room": (
		<>
			{bands([0, "#211939"], [6, "#3f2965"], [24, "#17152f"])}
			<path fill="#ec62ff" d="M0 2h32v1H0zM0 25h32v1H0z" />
			{edges(
				<>
					<path fill="#0e1027" d="M0 10h10v11H4v2h2v1H0v-1h2v-2H0zM1 5h6v3H1z" />
					<path fill="#2798d5" d="M0 11h9v8H0z" />
					<path fill="#743bdd" d="M0 14h2v2h2v1h4v2H0z" />
					<path fill="#62ffec" d="M1 12h3v1H1zM2 6h1v1H2zM0 20h5v1H0zM2 28h3v2H2z" />
				</>,
			)}
		</>
	),
	Apocalypse: (
		<>
			{bands([0, "#5d2136"], [7, "#b53835"], [14, "#ff6532"], [20, "#ffa240"])}
			{[0, 6, 22, 27].map((x, i) => (
				<g key={x} transform={`translate(${x} ${i % 2 ? 0 : 5})`}>
					<path fill="#ff8925" d="M0 7V5h1V4h1V3h1V2h1V1h1V0h1v4H5v2H4v2H0z" />
					<path fill="#fffba6" d="M1 7V5h2V4h1v2H3v1z" />
				</g>
			))}
			<path fill="#291a2d" d="M0 32V16h3v2h2v5h2v-3h15v3h4v-6h2v-3h3v7h1v11z" />
			<path fill="#ff5536" d="M1 19h1v2H1zM3 24h1v2H3zM28 18h1v3h-1zM30 24h1v1h-1zM0 29h4v2H0z" />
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
