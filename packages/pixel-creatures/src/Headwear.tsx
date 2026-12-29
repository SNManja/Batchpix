export function Headwear({ name, detail }: { name: string; detail: string }) {
	const border = { stroke: "#291f40", strokeWidth: 2, paintOrder: "stroke" };
	switch (name) {
		case "Party hat":
			return (
				<>
					<path {...border} fill="#e52336" d="M11 11V9h1V7h1V5h1V3h3v2h1v2h1v2h1v2z" />
					<path fill="#fffaf3" d="M13 5h5v1h-5zM12 8h7v1h-7zM11 10h9v1h-9z" />
					<path fill="#fffaf3" {...border} d="M14 1h3v2h-3z" />
				</>
			);
		case "Fedora":
			return (
				<>
					<path {...border} fill="#5f5369" d="M6 9h4V4h1V3h4v1h3V3h4v2h1v4h4v2H6z" />
					<path fill="#30283d" d="M11 9V7h11V5h1v4zM6 10h21v1H6z" />
					<path fill={detail} d="M10 7h13v2H10z" />
					<path fill="#998c9c" d="M11 4h3v1h-3z" />
				</>
			);
		case "Baseball cap":
			return (
				<>
					<path {...border} fill="#e53e42" d="M7 11V7h1V5h2V4h3V3h2V2h3v1h2v1h2v1h2v2h1v4z" />
					<path
						fill="#ab263c"
						d="M7 11V7h1V5h2v4h3v2zM15 3h3v1h-3zM13 5h1V4h1v1h-1v2h-1zM12 7h1v3h-1z"
					/>
					<path fill="#ff7864" d="M10 5h2v1h-2zM16 4h3v1h-3z" />
					<path fill="#fff5d9" d="M15 5h2v1h1v2h-1v1h-2V8h-1V6h1z" />
					<path {...border} fill="#9c213a" d="M8 10h16v1h2v2h-3v-1H9v1H6v-2h2z" />
					<path fill="#ff6050" d="M8 10h16v1H8zM6 11h2v1H6zM24 11h2v1h-2z" />
				</>
			);
		case "Cowboy hat":
			return (
				<>
					<path {...border} fill="#bd6c36" d="M4 7h2v2h4V5h1V3h4v2h2V3h4v2h1v4h4V7h2v4h-3v1H7v-1H4z" />
					<path fill="#713827" d="M10 8h12v2H10zM7 11h18v1H7z" />
					<path fill="#efac55" d="M11 4h2v3h-2zM5 9h2v1H5zM25 9h2v1h-2z" />
					<path fill={detail} d="M15 8h2v2h-2z" />
				</>
			);
		case "Santa":
			return (
				<>
					<path {...border} fill="#e62f40" d="M8 9V6h2V4h3V2h9v1h2v2h2v4h-3V7h-2v2z" />
					<path fill="#9e1c3d" d="M19 5h2v2h2v2h-4zM10 7h9v1h-9z" />
					<path fill="#ff7968" d="M12 5h2V4h3v1h-2v1h-3z" />
					<path {...border} fill="#fff" d="M7 8h15v3H7zM24 8h3v3h-3z" />
					<path fill="#d6e1f5" d="M7 10h15v1H7zM24 10h3v1h-3z" />
				</>
			);
		case "Reindeer":
			return (
				<>
					<path
						{...border}
						fill="#99532d"
						d="M6 3h2v2h2V1h2v4h1V3h1v4h-2v2h-2V7H8V6H6zM26 3h-2v2h-2V1h-2v4h-1V3h-1v4h2v2h2V7h2V6h2z"
					/>
					<path fill="#edab61" d="M10 1h1v5h-1zM20 1h1v5h-1z" />
					<path {...border} fill="#e73544" d="M6 12V9h3V8h14v1h3v3h-2v-2H8v2z" />
					<path fill={detail} d="M9 8h2v2H9zM21 8h2v2h-2z" />
				</>
			);
		case "Wizard":
		case "Witch":
			return (
				<>
					<path
						{...border}
						fill={name === "Wizard" ? "#3547bd" : "#403057"}
						d="M6 9h5V7h1V5h2V3h2V1h6v2h-3v2h1v2h1v2h5v2H6z"
					/>
					{name === "Wizard" ? (
						<path
							fill="#ffdf49"
							d="M16 3h1v1h1v1h-1v1h-1V5h-1V4h1zM13 7h1v1h-1zM18 8h2v1h-2zM20 1h1v1h-1z"
						/>
					) : (
						<>
							<path fill={detail} d="M12 7h9v2h-9z" />
							<path fill="#ffbd3a" d="M15 6h4v3h-4z" />
							<path fill="#322039" d="M16 7h2v1h-2z" />
						</>
					)}
					<path fill="#21193366" d="M6 10h20v1H6z" />
				</>
			);
		case "Pirate":
			return (
				<>
					<path {...border} fill="#30293e" d="M6 5h3v1h2V4h2V2h6v2h2v2h2V5h3v4h-2v2H8V9H6z" />
					<path fill="#ffbe43" d="M6 5h2v2h3v1H8V7H6zM26 5h-2v2h-3v1h3V7h2z" />
					<path fill="#fff9d9" d="M14 4h4v1h1v2h-1v1h-4V7h-1V5h1z" />
					<path fill="#261a32" d="M14 5h1v1h-1zM17 5h1v1h-1z" />
					<path fill={detail} d="M8 10h16v1H8z" />
				</>
			);
		case "Chef":
			return (
				<>
					<path {...border} fill="#fffdf7" d="M9 11V8H7V4h2V3h4V1h6v2h4v1h2v4h-2v3z" />
					<path
						fill="#c3d1e6"
						d="M7 6h2v1h3v1H7zM11 5h1v2h-1zM19 5h1v3h-1zM23 6h2v2h-4V7h2zM9 9h14v1H9z"
					/>
				</>
			);
		case "Soldier":
			return (
				<>
					<path {...border} fill="#71834b" d="M7 11V7h1V5h2V4h2V3h8v1h2v1h2v2h1v4z" />
					<path fill="#394d34" d="M8 6h4v2h2v1H9zM15 3h4v2h-2v1h-3V4h1zM20 6h4v2h-2v2h-3V8h1z" />
					<path fill="#caca80" d="M11 4h2v2h-2zM15 7h3v2h-3zM22 5h2v1h-2z" />
					<path fill="#303d39" d="M7 10h18v1H7z" />
				</>
			);
		case "Construction":
			return (
				<>
					<path {...border} fill="#ffbf14" d="M6 9h2V6h2V4h4V2h4v2h4v2h2v3h2v2H6z" />
					<path fill="#da7325" d="M8 8h16v1H8zM13 4h1v4h-1zM18 4h1v4h-1zM6 10h20v1H6z" />
					<path fill="#fff188" d="M10 5h2v2h-2zM15 3h1v4h-1z" />
				</>
			);
		case "Top hat":
			return (
				<>
					<path {...border} fill="#302b43" d="M6 9h5V4h-1V1h12v3h-1v5h5v2H6z" />
					<path fill="#605572" d="M11 2h2v2h-2zM12 4h1v3h-1zM7 9h18v1H7z" />
					<path fill={detail} d="M11 7h10v2H11z" />
				</>
			);
		case "Princess":
			return (
				<>
					<path {...border} fill="#c3d6eb" d="M7 10V6h2v2h2V4h2v2h1V4h1V2h2v2h1v2h1V4h2v4h2V6h2v4z" />
					<path fill={detail} d="M14 6h4v2h-4zM15 5h2v4h-2zM8 8h1v1H8zM23 8h1v1h-1z" />
					<path fill="white" d="M15 5h1v2h-1zM11 4h1v2h-1zM19 4h1v2h-1zM10 9h12v1H10z" />
				</>
			);
		case "Propeller":
			return (
				<>
					<path {...border} fill={detail} d="M10 1h4v1h4V1h4v2h-5v2h-2V3h-5z" />
					<path {...border} fill="#f24544" d="M8 10V8h2V6h3V5h6v1h3v2h2v2z" />
					<path fill="#ffd243" d="M14 5h4v5h-4z" />
					<path fill="#398ede" d="M20 6h2v2h2v2h-4z" />
					<path {...border} fill="#32ac70" d="M8 10h17v1H8z" />
				</>
			);
		case "Graduation":
			return (
				<>
					<path {...border} fill="#282739" d="M6 4h3V3h4V2h6v1h4v1h3v2h-4v4H10V6H6z" />
					<path fill="#575272" d="M6 4h6v1h8V4h6v1h-4v1h-3v1h-6V6h-3V5H6z" />
					<path fill={detail} d="M16 4h8v5h1v3h-3V9h1V5h-7z" />
				</>
			);
		case "Jester":
			return (
				<>
					<path {...border} fill="#eb354c" d="M7 7V4h4v1h2v2h1V4h1V2h3v2h1v3h1V5h2V4h3v3h-2v4H9V7z" />
					<path fill="#7545c6" d="M18 11V7h2V5h2V4h3v3h-2v4z" />
					<path fill="#ffcd35" d="M14 4h5v4h-1v3h-4zM6 7h3v2H6zM23 7h3v2h-3zM15 1h3v2h-3z" />
					<path fill={detail} d="M9 10h14v1H9z" />
				</>
			);
		case "Beanie":
			return (
				<>
					<path {...border} fill="#4666b0" d="M8 10V7h2V5h2V4h8v1h2v2h2v3z" />
					<path {...border} fill={detail} d="M14 1h4v3h-4zM7 9h18v2H7z" />
					<path fill="#24244060" d="M11 6h1v3h-1zM15 5h1v4h-1zM19 6h1v3h-1zM8 10h16v1H8z" />
					<path fill="#fff9db" d="M14 1h2v1h-2zM19 9h3v2h-3z" />
				</>
			);
		case "Ninja":
			return (
				<>
					<path {...border} fill={detail} d="M7 8h15V6h2V4h3V2h3v3h-2v2h-3v1h3v1h2v2h-4v-1h-2v1H7z" />
					<path fill="#24183855" d="M7 10h17v1H7zM23 7h2v1h-2z" />
					<path fill="#ccd4df" d="M12 8h7v3h-7z" />
					<path fill="#454162" d="M14 9h3v1h-3z" />
				</>
			);
		case "Headphones":
			return (
				<>
					<path
						{...border}
						fill="#343144"
						d="M6 19v-9h1V7h2V5h3V4h8v1h3v2h2v3h1v9h-3v-7h1V9h-2V7h-3V6h-6v1h-3v2H8v3h1v7z"
					/>
					<path fill={detail} d="M6 13h2v5H6zM24 13h2v5h-2zM11 5h10v1H11z" />
					<path fill="#92859f" d="M7 10h1v2H7zM24 10h1v2h-1z" />
				</>
			);
		case "Straw hat":
			return (
				<>
					<path {...border} fill="#f8cd65" d="M6 9h4V6h1V4h2V3h6v1h2v2h1v3h4v2H6z" />
					<path fill="#bc792b" d="M7 10h18v1H7zM13 5h2v1h-2zM17 4h2v1h-2zM19 6h2v1h-2z" />
					<path fill={detail} d="M10 7h12v2H10z" />
				</>
			);
		case "UFO":
			return (
				<>
					<path fill="#88ff9999" d="M13 6h6v2h2v2H11V8h2z" />
					<path {...border} fill="#6ce7e0" d="M11 5V3h2V1h6v2h2v2z" />
					<path fill="#efffff" d="M13 2h2v1h-2z" />
					<path {...border} fill="#74718c" d="M7 5h3V4h12v1h3v1h-3v1H10V6H7z" />
					<path fill={detail} d="M10 5h2v1h-2zM15 5h2v1h-2zM20 5h2v1h-2z" />
				</>
			);
		case "Fried egg":
			return (
				<>
					<path {...border} fill="#fffbec" d="M8 7h2V5h3V4h6v1h3v2h2v2h-3v1h-5V9h-3v1H9V9H8z" />
					<path fill="#ff9d08" d="M13 8V6h1V5h4v1h1v2z" />
					<path fill="#ffeb55" d="M14 5h3v1h-3zM13 6h3v1h-3z" />
				</>
			);
		case "Plunger":
			return (
				<>
					<path {...border} fill="#cf9052" d="M15 7V1h2v6z" />
					<path {...border} fill="#d62e42" d="M10 10V9h2V7h2V6h4v1h2v2h2v1z" />
					<path fill="#ff8978" d="M13 7h2v1h-2z" />
					<path fill="#942638" d="M10 9h12v1H10z" />
				</>
			);
		case "Fish":
			return (
				<>
					<path
						{...border}
						fill="#63c7dd"
						d="M7 7h1V5h3V4h5V2h3v2h-1v1h2v1h2V5h2V4h2v6h-2V9h-2V8h-2v1h-3v1h-6V9H8z"
					/>
					<path fill="#f1ffee" d="M9 6h3v2H9zM11 9h6v1h-6z" />
					<path fill="#201d3a" d="M10 6h1v1h-1zM8 8h2v1H8z" />
					<path fill={detail} d="M16 2h3v2h-3zM15 7h3v1h-1v1h-2zM24 5h2v4h-2z" />
				</>
			);
		case "Brain":
			return (
				<>
					<path {...border} fill="#ff96b1" d="M9 9V5h2V3h3V2h4v1h3v2h2v4h-2v1H11V9z" />
					<path
						fill="#bb426c"
						d="M15 3h1v3h1v4h-1V7h-1zM11 4h1v2h2v1h-3zM9 8h3v1H9zM18 5h2V4h1v2h-3zM19 7h4v1h-3v1h-1z"
					/>
					<path fill="#ffe0d8" d="M12 3h2v1h-2zM17 3h2v1h-2zM10 6h1v1h-1z" />
				</>
			);
		default:
			return null;
	}
}
