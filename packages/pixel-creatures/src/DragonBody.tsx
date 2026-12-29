export function DragonBody({ body, detail }: { body: string; detail: string }) {
	const outline = { stroke: "#291f40", strokeWidth: 2, paintOrder: "stroke" };
	return (
		<>
			{/* Tail curves up behind the folded wing. */}
			<path {...outline} fill={body} d="M13 24h11v-1h4v-3h1v-4h-2v-2h3v2h1v9h-2v2h-4v1H13z" />
			<path fill={detail} d="M29 20h2v2h-2zM27 24h2v2h-2z" />
			<path {...outline} fill={body} d="M5 28v-4h5v-5h10v-2h3v2h2v2h2v5h-2v2h-4v1H5z" />
			<path fill="#22143544" d="M13 22h10v2H13zM12 27h8v2h-8zM23 21h2v1h-2z" />
			<path
				{...outline}
				fill={body}
				d="M15 20v-8h4V9h2V7h2V5h4v2h-2v3h1v2h2v2h-2v3h1v3h-2v-1h-2v-1h-2v2z"
			/>
			<path fill={detail} d="M20 16v-5h2V9h1v4h-1v3zM23 14h2v3h-2z" />
			<path {...outline} fill={body} d="M3 29v-2h2v-2h7v4zM17 29v-2h2v-3h4v1h1v3h-2v1z" />
			<path fill="#fff0be" d="M3 28h2v1H3zM6 28h1v1H6zM17 28h2v1h-2zM20 28h1v1h-1z" />
		</>
	);
}
