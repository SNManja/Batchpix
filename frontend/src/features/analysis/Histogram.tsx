import { memo, useState } from "react";
import { channels, rgb, type Channel, type Data } from "./data";

const colors = { redChannel: "#ff797d", greenChannel: "#60dc9f", blueChannel: "#66aaff",
	alpha: "#fb9aca", greyscale: "#d1d7e0", intensity: "#f8bc72", chroma: "#c499ff", value: "#63dfec" };

function curve(bins: number[], peak: number, log: boolean) {
	const scale = (n: number) => log ? Math.log1p(n) : n;
	const factor = 98 / scale(peak || 1);
	return "M0 100" + bins.map((n, i) => "V" + (100 - scale(n) * factor).toFixed(3) + "H" + (i + 1)).join("") + "V100Z";
}

const Bars = memo(function Bars({ bins, peak, log, color }: {
	bins: number[]; peak: number; log: boolean; color: string;
}) {
	return <path d={curve(bins, peak, log)} fill={color} fillOpacity=".48"
		stroke={color} strokeWidth="1" vectorEffect="non-scaling-stroke" style={{ mixBlendMode: "screen" }} />;
});

export function Histogram({ data, available }: { data?: Data["histograms"]; available: Channel[] }) {
	const [selection, select] = useState("");
	const [scale, setScale] = useState<boolean>();
	const [level, setLevel] = useState<number | null>(null);
	const [hidden, setHidden] = useState<Channel[]>([]);
	if (!data || !available.length) return null;
	const combined = rgb.every(key => data[key]);
	const selected = available.find(key => key === selection) ?? (combined ? "rgb" : available[0]);
	const active = selected === "rgb" ? rgb.filter(key => !hidden.includes(key)) : [selected];
	const peak = Math.max(0, ...active.map(key => Math.max(...data[key]!)));
	const total = data[active[0]]!.reduce((sum, n) => sum + n, 0);

	// An isolated spike can otherwise flatten most of the distribution.
	const log = scale ?? (peak > total * 0.15 && total > 256);
	return (
		<section className="analysis-hist" aria-label="Histogram">
			<div className="analysis-tools">
				<select aria-label="Histogram channel" value={selected} onChange={e => select(e.target.value)}>
					{combined && <option value="rgb">RGB</option>}
					{available.map(key => <option key={key} value={key}>{channels[key].title}</option>)}
				</select>
				{selected === "rgb" && rgb.map(key => (
					<button key={key} aria-pressed={!hidden.includes(key)} title={channels[key].title}
						disabled={active.length === 1 && active.includes(key)}
						style={{ color: colors[key] }} onClick={() => setHidden(hidden.includes(key)
							? hidden.filter(k => k !== key) : [...hidden, key])}>{channels[key].title[0]}</button>
				))}
				<span className="analysis-peak">{peak ? "Peak " + peak.toLocaleString() + " px" : "No visible pixels"}</span>
				<select aria-label="Histogram scale" value={log ? "log" : "linear"} onChange={e => setScale(e.target.value === "log")}>
					<option value="linear">Linear</option><option value="log">Log</option>
				</select>
			</div>
			<div className="analysis-plot" onPointerMove={e => {
				const box = e.currentTarget.getBoundingClientRect();
				setLevel(Math.min(255, Math.max(0, Math.floor(256 * (e.clientX - box.left) / box.width))));
			}} onPointerLeave={() => setLevel(null)}>
				<svg viewBox="0 0 256 100" preserveAspectRatio="none" aria-hidden="true">
					<path d="M0 25H256M0 50H256M0 75H256M64 0V100M128 0V100M192 0V100"
						stroke="var(--border-soft)" vectorEffect="non-scaling-stroke" />
					{active.map(key => <Bars key={key} bins={data[key]!} peak={peak} log={log} color={colors[key]} />)}
				</svg>
				<input type="range" min="0" max="255" aria-label="Inspect intensity" value={level ?? 128}
					aria-valuetext={active.map(key => channels[key].title + " " + data[key]![level ?? 128] + " pixels").join(", ")}
					onFocus={() => setLevel(level ?? 128)} onBlur={() => setLevel(null)}
					onChange={e => setLevel(e.target.valueAsNumber)} />
				{level !== null && <div className="analysis-cursor" style={{ left: (level + 0.5) / 2.56 + "%" }}>
					<div role="tooltip" style={level > 127 ? { right: 6 } : { left: 6 }}>
						<strong>Level {level}</strong>
						{active.map(key => {
							const count = data[key]![level];
							return <div key={key} style={{ color: colors[key] }}>{channels[key].title} · {count.toLocaleString()} px · {(100 * count / (total || 1)).toFixed(2)}%</div>;
						})}
					</div>
				</div>}
			</div>
			<div className="analysis-axis">{[0, 64, 128, 192, 255].map(n => <span key={n}>{n}</span>)}</div>
		</section>
	);
}
