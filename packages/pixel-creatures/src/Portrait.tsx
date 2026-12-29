import { Background } from "./Background";
import { Face } from "./Face";
import { Headwear } from "./Headwear";
import { DragonBody } from "./DragonBody";
import { renderSpecies, catalog, colorValue, type Avatar } from "./model";

const ink = "#291f40";
const cream = "#fff6da";

// Draw once on the left and mirror around the middle of the pixel grid.
function Pair({ children }: { children: React.ReactNode }) {
	return (
		<>
			{children}
			<g transform="translate(32 0) scale(-1 1)">{children}</g>
		</>
	);
}

export function Portrait({ value: v, size }: { value: Avatar; size?: number }) {
	const body = colorValue("body", v.body),
		detail = colorValue("accent", v.accent);
	const species = v.species;
	// The fill covers the inner half of the stroke, leaving a one-cell border.
	const outline = { stroke: ink, strokeWidth: 2, paintOrder: "stroke" };
	// Keep species-specific shapes behind the shared eyes and mouth.
	const name = renderSpecies[species];
	const isLowHead = name === "Dragon" || name === "Giraffe" || name === "Gecko";
	const headX = name === "Dragon" ? -5 : name === "Gecko" ? -3 : 0;
	const accessory = catalog.extra[v.extra];
	// On the raised heads, leave room above the eyes for tall hats that cannot move up.
	const shortHats = ["Fedora", "Cowboy hat", "Baseball cap", "Soldier", "Straw hat", "Headphones"];
	const tallHats = [
		"Party hat",
		"Santa",
		"Reindeer",
		"Wizard",
		"Witch",
		"Pirate",
		"Chef",
		"Construction",
		"Top hat",
		"Propeller",
		"Jester",
		"Beanie",
		"Ninja",
	];
	const headY = !isLowHead
		? 0
		: tallHats.includes(accessory)
			? -1
			: shortHats.includes(accessory)
				? -2
				: -3;
	const hatY =
		isLowHead && (shortHats.includes(accessory) || ["Star", "Flower", "Crown"].includes(accessory))
			? -2
			: 0;
	const silhouettes: Record<string, string> = {
		Gecko: "M5 21v-4h1v-4h1v-2h2V9h5v1h2V9h2V8h2V6h3v2h1v2h1v3h1v6h-1v2h-2v2h-2v2H10v-1H7v-1H6v-2z",
		Penguin: "M6 26V14h1v-4h2V8h3V6h8v2h3v2h2v4h1v12h-2v2H8v-2z",
		Bear: "M5 22V13h2v-3h3V8h12v2h3v3h2v9h-2v3h-3v2H10v-2H7v-3z",
		Giraffe: "M7 20v-7h2v-3h3V8h8v2h3v3h2v7h-2v4h-2v2H11v-2H9v-4z",
		Frog: "M4 18h2v-6h1V9h2V8h5v2h4V8h5v1h2v3h1v6h2v5h-3v2h-3v2H10v-2H7v-2H4z",
		Gorilla: "M5 23V13h2V9h3V6h12v3h3v4h2v10h-3v3H8v-3z",
		Capybara: "M6 23V12h2V9h3V7h10v2h3v3h2v11h-2v4H8v-4z",
		Chicken: "M6 22v-7h2v-5h3V7h10v3h3v5h2v7h-2v2h-2v2H10v-2H8v-2z",
	};
	const behind: Record<string, React.ReactNode> = {
		Pup: (
			<>
				<path fill={body} d="M11 12V8H5v2H3v4H1v8h2v2h4v-3h2v-7h2z" />
				<path stroke="none" fill="#4d243a88" d="M11 12V8H5v2H3v4H1v8h2v2h4v-3h2v-7h2z" />
				<path stroke="none" fill={body} d="M4 12h2v2H5v4H3v-4h1z" />
			</>
		),
		Dragon: <path d="M12 13V8h-2V5H7v5H6v5h2v3h4z" />,
		Bear: (
			<>
				<path d="M5 5h6v1h2v6h-2v2H5v-2H3V7h2z" />
				<path stroke="none" fill="#62393d" d="M6 7h4v4H6z" />
			</>
		),
		Giraffe: (
			<>
				<path d="M11 14H6v-2H4V9h4v1h3zM11 12V6h-1V4h4v3h-1v5z" />
				<path stroke="none" fill="#67352f" d="M10 4h4v3h-4zM6 10h2v2H6z" />
			</>
		),
		Penguin: (
			<>
				<path d="M8 16H6v2H4v3H2v5h2v-1h2v-2h3z" />
				<path fill="#ff9d32" d="M8 27h6v3H6v-2h2z" />
			</>
		),
		Monkey: (
			<>
				<path d="M3 11h6v2h2v6H9v2H3v-2H1v-6h2z" />
				<path fill="#ffaf92" stroke="none" d="M3 14h4v5H4v-1H3z" />
			</>
		),
		Chicken: (
			<>
				<path fill="#ee3a3d" d="M9 9V5h2V3h2v3h1V2h2v8z" />
				<path fill="#ffb431" d="M10 24v4H7v2h7v-6z" />
			</>
		),
		Mosquito: (
			<>
				<path fill="#d0faff" d="M8 18H5v-2H3v-3H1V6h3v2h2v3h2z" />
				<path
					fill={ink}
					stroke="none"
					d="M2 9h1v3H2zM3 12h2v2H3zM12 10V6H9V4H6V2h4v2h2v2h2v4zM1 24v-4h2v-2h6v2H4v2H3v2zM4 30v-5h2v-3h4v2H8v2H6v4z"
				/>
			</>
		),
		Frog: <path d="M9 27H4v-2H2v-4h4v2h4zM7 26h6v3H4v-1h3z" />,
		Gorilla: (
			<>
				<path d="M8 12H4v2H3v4h5zM9 17H4v2H2v9h7v-3h2z" />
				<path fill="#443954" stroke="none" d="M2 24h6v5H2z" />
			</>
		),
		Tiger: (
			<>
				<path d="M5 5h6v2h2v5H5v-2H3V7h2z" />
				<path fill={cream} stroke="none" d="M6 7h4v4H6z" />
			</>
		),
		Capybara: (
			<>
				<path d="M7 6h4v1h1v5H7V9H6V7h1z" />
				<path fill="#5a3840" stroke="none" d="M8 7h2v3H8z" />
			</>
		),
		Raccoon: (
			<>
				<path fill={ink} d="M5 4h2v1h2v2h3v4H6V9H5z" />
				<path fill={cream} stroke="none" d="M6 6h1v1h2v2H6z" />
			</>
		),
	};
	const markings: Record<string, React.ReactNode> = {
		Pup: (
			<>
				<path fill={cream} d="M10 20h3v-2h3v8h-5v-2H9v-3h1z" />
				<path fill={ink} d="M13 18h3v3h-1v-1h-2zM10 20h1v1h-1zM12 19h1v1h-1z" />
				<path fill="#d54844" d="M10 26h6v2h-6z" />
				<path fill="#ffdc68" d="M14 27h2v2h-2z" />
			</>
		),
		Bear: (
			<>
				<path fill="#e9b879" d="M10 21h1v-2h5v7h-5v-1h-1z" />
				<path fill={ink} d="M14 19h2v2h-2z" />
			</>
		),
		Penguin: (
			<>
				<path fill="#fff9e8" d="M8 24V14h1v-2h2v-1h2v1h2v2h1v13h-6v-1H9v-2z" />
				<path fill="#ffa431" d="M10 21h2v-1h4v5h-2v-1h-2v-1h-2z" />
			</>
		),
		Gecko: (
			<>
				<path fill={detail} d="M6 19h2v1H6zM8 20h1v1H8zM10 18h1v1h-1z" />
				<path fill={ink} d="M14 19h1v1h-1z" />
			</>
		),
		Giraffe: (
			<>
				<path fill="#99502e" d="M10 11h3v2h-3zM7 17h2v3H7zM14 9h2v2h-2z" />
				<path fill="#ffcd8e" d="M9 20h2v-1h5v7h-5v-2H9z" />
				<path fill="#633234" d="M11 20h2v1h-2z" />
			</>
		),
		Monkey: (
			<>
				<path fill="#ffca9e" d="M7 15h1v-3h2v-1h4v1h2v13h-5v-1H9v-4H7z" />
				<path fill="#e87b72" d="M8 19h3v2H8z" />
			</>
		),
		Chicken: (
			<>
				<path fill="#ec3545" d="M13 22h3v6h-3v-1h-1v-3h1z" />
				<path fill="#ffad24" d="M9 21h3v-1h4v5h-2v-1h-3v-1H9z" />
			</>
		),
		Mosquito: <path fill={ink} d="M11 25h5v1h-5zM11 27h5v1h-5z" />,
		Frog: (
			<>
				<path fill={cream} d="M6 21h10v6h-6v-2H8v-2H6z" />
				<path fill={ink} d="M13 19h1v1h-1z" />
				<path fill={detail} d="M8 11h2v2H8zM5 19h2v1H5z" />
			</>
		),
		Gorilla: (
			<>
				<path fill="#443954" d="M7 11h9v14h-5v-1H8v-3H6v-8h1z" />
				<path fill="#9d8b95" d="M9 20h7v5h-5v-1H9z" />
				<path fill={ink} d="M8 10h4v1h4v2h-5v-1H8zM13 19h2v2h-2zM3 26h1v3H3zM6 26h1v3H6z" />
			</>
		),
		Tiger: (
			<>
				<path fill={cream} d="M8 20h8v5h-5v-1H9v-2H8z" />
				<path
					fill={ink}
					d="M14 8h2v4h-2zM10 9h2v2h1v1h-2v-1h-1zM6 14h3v2H6zM6 18h4v1H8v1H6zM7 22h3v1H7zM14 19h2v2h-1v-1h-1z"
				/>
			</>
		),
		Capybara: (
			<>
				<path fill="#cb9369" d="M8 20h2v-1h6v7h-6v-1H8z" />
				<path fill={ink} d="M12 19h2v2h-2z" />
				<path fill="#b98059" d="M8 12h3v1H8zM8 17h2v2H8z" />
			</>
		),
		Raccoon: (
			<>
				<path fill={cream} d="M6 14h2v-2h5v2h2v4h1v7h-5v-2H8v-2H6z" />
				<path fill={ink} d="M6 15h2v-2h5v1h2v5h-2v1H8v-1H6zM14 19h2v2h-2z" />
			</>
		),
	};
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 32 32"
			shapeRendering="crispEdges"
			aria-hidden="true"
		>
			<Background index={v.bg} />
			<path fill="#20104044" d="M6 28h20v2H6z" />
			{name === "Dragon" && <DragonBody body={body} detail={detail} />}
			{name === "Gecko" && (
				<>
					{/* The tail coils back into the space above the hind leg. */}
					<path
						fill={body}
						{...outline}
						d="M16 24h3v2h2v1h5v-1h2v-5h-1v-1h-3v1h-1v2h2v-1h1v3h-4v-1h-1v-4h1v-2h2v-1h4v1h2v2h1v7h-2v2h-2v1h-8v-1h-3z"
					/>
					<path fill={detail} d="M28 18h2v2h-2zM28 23h3v2h-3zM25 27h2v3h-2z" />
					<path fill={body} {...outline} d="M9 20h9v2h2v2h1v4H9z" />
					<path fill="#fffac980" d="M10 22h6v2h1v3h-7z" />
					<path
						fill={body}
						{...outline}
						d="M9 23h2v5h-1v2H6v-1h1v-1h2zM17 25h2v-1h2v1h1v3h-2v2h-5v-1h1v-1h1z"
					/>
					<path fill={detail} d="M7 28h1v2H7zM16 28h1v2h-1zM18 26h2v1h-2z" />
				</>
			)}
			{name === "Giraffe" && (
				<>
					<path {...outline} fill={body} d="M12 20h8v7h4v1h3v2h2v4H9v-4h2v-2h1z" />
					<path
						fill="#99502e"
						d="M12 24h3v3h-3zM17 26h3v3h-3zM13 30h3v3h-3zM22 28h3v3h-3zM27 31h2v2h-2z"
					/>
					<path fill="#fff5bf88" d="M12 27h1v3h-1v2H9v-2h2v-2h1z" />
				</>
			)}
			<g transform={`translate(${headX} ${headY})`}>
				{name === "Monkey" && <path fill={body} {...outline} d="M12 10V7h2V4h2v1h2v2h2v3z" />}
				<Pair>
					<g {...outline} fill={body}>
						{[
							<path fill={detail} d="M8 13H6V9H3v5h2v2H1v3h4v1H3v4h3v-2h3V13z" />,
							<path fill={detail} d="M12 12V8H8V6H6V3H4v7h2v3h3v2H12z" />,
							<path d="M8 13V5h1V2h4v2h1v9H8z" />,
							<path d="M9 19H6v-3H2v9h2v-2h2v2h4H9zM8 14V5h2v2h2v2h2v4H8z" />,
							<path d="M6 15V6h2V4h2v2h2v2h2v5H6z" />,
							<path d="M8 25H3v-3H2v4h2v2h8V25z" />,
							null,
							<path fill={detail} d="M10 14H7v-2H5v-2H2v8h2v2H2v5h2v2h4v-3h3V14z" />,
							null,
							<path d="M12 21H7v3H4v-2H2v5h2v2h5v-2h4V21z" />,
						][species] ?? behind[name]}
					</g>
					{species === 2 && <path fill={detail} d="M10 5h2v6h-2z" />}
					{species === 7 && (
						<path fill={ink} d="M12 10V6H9V4H6V2h4v2h2v2h2v4zM3 14h2v3H3zM4 22h2v2H4z" />
					)}
					{[3, 4, 8].includes(species) && <path fill={detail} d="M8 8h2v2h1v2H8z" />}
					{!["Slime", "Frog", "Chicken", "Mosquito", "Dragon", "Gecko", "Giraffe", "Penguin"].includes(
						name,
					) && <path {...outline} fill={body} d="M9 24h6v4h-1v1H9z" />}
				</Pair>
				<path
					{...outline}
					fill={body}
					d={
						silhouettes[name] ??
						(species === 5
							? "M5 26v-6h2v-6h2v-3h3V9h8v2h3v3h2v6h2v6h-2v2H7v-2Z"
							: species === 9
								? "M6 20v-7h2v-3h2V8h3V7h6v1h3v2h2v3h2v7h-2v4h-3v2H11v-2H8v-4Z"
								: "M6 21v-7h1v-3h3V9h3V8h6v1h3v2h3v3h1v7h-2v3h-2v2H10v-2H8v-3Z")
					}
				/>
				<path fill="#28134c30" d="M7 19h1v3h2v1h12v-1h2v-3h1v2h-2v3h-2v1H11v-1H9v-3H7z" />
				<path fill={cream} d="M12 25h8v1h-8z" />
				<path fill="white" opacity=".45" d="M10 11h3v1h-3zM9 12h1v1H9z" />
				<Pair>
					{species === 4 && <path fill={ink} d="M4 19h4v1H4zM4 22h3v1H4z" />}
					{species === 9 ? (
						<path fill={body} {...outline} d="M11 24v4h2v1h2v-5" />
					) : (
						!["Gorilla", "Slime", "Mosquito", "Dragon", "Gecko", "Giraffe", "Penguin"].includes(
							name,
						) && <path fill={body} {...outline} d="M7 22v3h1v1h3v-3" />
					)}
					{
						[
							null,
							<path fill={detail} d="M8 18h1v1H8zM10 21h1v1h-1zM12 20h1v1h-1z" />,
							<path fill={detail} d="M12 10h2v3h-2zM7 15h1v2H7z" />,
							<path fill={detail} d="M13 10h2v1h1v3h-1v-1h-1v-1h-1z" />,
							<path fill={detail} d="M11 10h3v2h-3zM7 13h2v2H7z" />,
						][v.pattern]
					}
				</Pair>
				<Pair>{markings[name]}</Pair>
				{name === "Pup" && <path fill="#48243c55" d="M17 11h6v2h2v6h-2v1h-5v-2h-1z" />}
				{name === "Gecko" && <path fill={detail} d="M15 11h2v-1h2V9h2V7h2v3h-2v1h-2v1h-4z" />}
				<Face eyesIndex={v.eyes} mouthIndex={v.mouth} raisedEyes={name === "Pup" || name === "Bear"} />
				{name === "Mosquito" && (
					<path fill={ink} d="M16 22h2v2h2v1h2v1h2v1h2v1h3v1h-5v-1h-2v-1h-2v-1h-2v-1h-2z" />
				)}
				{name === "Monkey" && (
					<g>
						<path fill="#ee762b" {...outline} d="M23 21h5v2h2v4h-2v3h-6v-3h-2v-4h3z" />
						<path fill="#ffdb9d" d="M22 23h6v4h-6z" />
						<path fill={ink} d="M23 24h1v1h-1zM26 24h1v1h-1zM24 26h2v1h-2z" />
						<path fill={body} {...outline} d="M18 26h4v2h-4z" />
					</g>
				)}
			</g>
			<g transform={`translate(${headX} ${hatY})`}>
				{[
					null,
					<g {...outline} fill="#99ef72">
						<path d="M16 9V6h-3V5h-2V2h4v1h1v2h2V3h4v3h-2v1h-4z" />
						<path fill="#439060" stroke="none" d="M16 8V6h1v2z" />
					</g>,
					<path fill="#ffdb50" {...outline} d="M11 9V4h2v2h2V3h2v3h2V4h2v5Z" />,
					<path fill="#ffe44d" {...outline} d="M22 8h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />,
					<>
						<path fill="#ff79a8" {...outline} d="M20 6h3v2h2v3h-2v2h-3v-2h-2V8h2z" />
						<path fill="#ffdc63" d="M20 8h3v3h-3z" />
					</>,
					<path fill="#ffed82" d="M11 1h10v1h2v3h-2v1H11V5H9V2h2zM12 2v1h-1v1h1v1h8V4h1V3h-1V2z" />,
				][v.extra] ?? <Headwear name={catalog.extra[v.extra]} detail={detail} />}
			</g>
		</svg>
	);
}
