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
		default:
			return null;
	}
}
