import { colors, type Avatar } from "./model";

const cuts = [
	"M7 14V7H10V5H22V7H25V14H22V10H10V14Z",
	"M6 16V8H8V5H12V4H21V6H24V8H26V16H23V12H20V9H18V12H9V16Z",
	"M6 16V12H4V8H6V5H10V3H14V4H18V2H22V5H26V8H28V12H26V16H22V10H18V12H14V10H10V16Z",
	"M12 10V6H14V2H19V4H21V8H19V11H15V10Z",
	"M6 22V9H8V6H11V4H21V6H24V9H26V22H22V12H19V9H17V11H13V13H10V22Z",
	"",
	"M7 15V8H9V5H13V2H15V4H21V2H24V6H26V9H23V14H21V10H16V12H11V10H10V15Z",
	"M6 14V10H3V5H5V3H10V5H22V3H27V5H29V10H26V14H22V12H17V9H15V12H10V14Z",
];
const mouths = [
	"M13 20h2v1h3v-1h1v2h-6z",
	"M13 20h6v3h-6z",
	"M15 20h2v3h-2z",
	"M14 21h4v1h-4z",
	"M9 18h2v3h2v-2h6v2h2v-3h2v5h-3v2h-8v-2H9z",
];
const ink = "#251f32";
export function Portrait({ value: v }: { value: Avatar }) {
	const hair = colors.dye[v.dye],
		skin = colors.skin[v.skin];
	return (
		<svg viewBox="0 0 32 32" shapeRendering="crispEdges" aria-hidden="true">
			<rect width="32" height="32" fill={colors.bg[v.bg]} />
			<path fill={ink} d="M3 32v-3h3v-2h5v-5h10v5h5v2h3v3" />
			<path fill={colors.shirt[v.shirt]} d="M5 32v-2h3v-2h4v1h2v1h4v-1h2v-1h4v2h3v2" />
			<path fill={skin} d="M13 23h6v5h-6z" />
			<path fill="#0004" d="M13 23h6v4h-6z" />
			<path
				fill={skin}
				stroke={ink}
				strokeWidth="1"
				d="M8 15V9h2V7h3V6h6v1h3v2h2v6h2v4h-2v1h-1v2h-2v2h-3v1h-4v-1h-3v-2H9v-2H8v-1H6v-4Z"
			/>
			<path fill="#68273733" d="M9 12h2v9h2v2h5v1h-6v-2h-2v-3H9zM15 17h1v1h2v1h-3z" />
			<path d={cuts[v.hair]} fill={hair} stroke={ink} strokeWidth="1" />
			{v.hair !== 5 && (
				<path fill="#ffffff47" d={v.hair === 3 ? "M15 3h3v1h-3z" : "M10 6h5v1h-5zM8 7h2v1H8z"} />
			)}
			{[11, 19].map((x) => (
				<g key={x} transform={`translate(${x} 14)`} fill={ink}>
					{v.eyes === 2 || (v.eyes === 3 && x === 19) ? (
						<path d="M0 2h1V1h2v1h1v1H3V2H1v1H0z" />
					) : (
						<>
							<rect x="1" y={v.eyes === 1 ? 2 : 0} width="2" height={v.eyes === 1 ? 1 : 3} />
							{v.eyes === 0 && <rect x="1" width="1" height="1" fill="white" />}
							{v.eyes === 4 && <path d={x === 11 ? "M0 -1h2v1h2v1H2V0H0z" : "M0 0h2v-1h2v1H2v1H0z"} />}
						</>
					)}
				</g>
			))}
			<path fill={v.mouth === 4 ? hair : ink} d={mouths[v.mouth]} />
			{v.mouth === 1 && <path fill="white" d="M14 20h4v1h-4z" />}
			{v.mouth === 4 && <path fill={skin} d="M14 21h4v1h-4z" />}
			{
				[
					null,
					<path fill="#ffffff26" stroke={ink} d="M9 13h6v5H9zM17 13h6v5h-6zM15 14h2" />,
					<path fill={ink} d="M8 13h16v2h-1v3h-5v-1h-1v-2h-2v2h-1v1H9v-3H8z" />,
					<g fill={ink}>
						<path fill="none" stroke={ink} strokeWidth="2" d="M5 16V9h2V6h3V4h12v2h3v3h2v7" />
						<path d="M3 14h5v7H3zM24 14h5v7h-5z" />
						<path fill="#6dcaf9" d="M4 15h2v5H4zM26 15h2v5h-2z" />
					</g>,
					<path fill="#ec526c99" d="M10 18h4v2h-4zM19 18h4v2h-4z" />,
					<path fill="#ffdf60" stroke={ink} d="M24 18h2v4h-2z" />,
				][v.extra]
			}
		</svg>
	);
}
