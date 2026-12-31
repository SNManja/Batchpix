import { useEffect, useState } from "react";
import { channels, labels, modes, names, readAnalysis, type Data, type Channel } from "./data";
import { Histogram } from "./Histogram";
import "./analysis.css";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function Metrics({ data, available }: { data?: Data; available: Channel[] }) {
	const [selection, select] = useState("");
	if (!data || !available.length) return null;
	const channel = available.find(key => key === selection) ?? available[0];
	const values = data.metrics[channel];
	const opacity = channel === "alpha" && data.opacity;
	const rows = values && (Object.keys(labels) as (keyof typeof labels)[]).map(key => (
		<div key={key} title={labels[key][1]}>
			<dt>{labels[key][0]}</dt>
			<dd>{values[key] === null ? "—" : number.format(values[key])}{key === "entropy" && " bits"}</dd>
		</div>
	));
	return (
		<section className="analysis-metrics" aria-label="Metrics">
			<div className="analysis-tools">
				<strong>Metrics</strong>
				<select aria-label="Metrics channel" value={channel} onChange={e => select(e.target.value)}>
					{available.map(key => <option key={key} value={key}>{channels[key].title}</option>)}
				</select>
			</div>
			{!values || !rows ? <p>No visible pixels to measure.</p> : <>
				{opacity && <dl>
					<div><dt>Effective coverage</dt><dd>{number.format(100 * opacity.coverage)}%</dd></div>
					<div><dt>Transparent</dt><dd>{number.format(opacity.transparent)} px</dd></div>
					<div><dt>Semitransparent</dt><dd>{number.format(opacity.semitransparent)} px</dd></div>
					<div><dt>Opaque</dt><dd>{number.format(opacity.opaque)} px</dd></div>
				</dl>}
				<dl>{rows.slice(0, 6)}</dl>
				<details>
					<summary>More metrics</summary>
					<dl>{rows.slice(6)}
						{Object.entries(values.percentiles).map(([key, n]) =>
							<div key={key}><dt>Percentile {key}</dt><dd>{number.format(n)}</dd></div>)}
					</dl>
				</details>
			</>}
		</section>
	);
}

type Props = {
	source?: FileSystemFileHandle;
	name: string | null;
	temporary: boolean;
	originalOnly: boolean;
};

export function AnalysisPanel({ source, name, temporary, originalOnly }: Props) {
	const [open, setOpen] = useState(false);
	const [expanded, expand] = useState(false);
	const [loaded, setLoaded] = useState<{ source: FileSystemFileHandle; data?: Data }>();
	const visible = open && !temporary && !originalOnly ? source : undefined;

	useEffect(() => {
		if (!visible) return;
		let cancelled = false;
		void readAnalysis(visible).then(data => {
			if (!cancelled) setLoaded({ source: visible, data });
		}, () => {
			if (!cancelled) setLoaded({ source: visible });
		});
		return () => { cancelled = true; };
	}, [visible]);

	const data = visible && loaded?.source === visible ? loaded.data : undefined;
	const plots = names.filter(key => data?.histograms[key]);
	const metrics = names.filter(key => data?.metrics[key] !== undefined);
	const hasColor = [...plots, ...metrics].some(key => key !== "alpha");
	const message = temporary ? "Process the batch to see analysis for this preview."
		: originalOnly ? "Switch to Processed to see analysis for this image."
		: !source ? "Select Histograms or Descriptive metrics in Config, then click Process."
		: loaded?.source !== source ? "Loading analysis…"
		: !data ? "Could not read the statistics file. Process again to refresh it."
		: "No channels selected. Choose a channel in Config and process again.";

	return (
		<section className="analysis-panel" data-large={expanded} aria-label="Image analysis">
			<header>
				<button className="analysis-toggle" aria-expanded={open} aria-controls="analysis-body"
					onClick={() => setOpen(!open)}>
					<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
						<path d="m6 4 4 4-4 4" />
					</svg>Analysis
				</button>
				{source && !temporary && !originalOnly && <span title={name ?? ""}>Processed · {data && hasColor ? modes[data.mode] + " · " : ""}{name}</span>}
				{open && data && <button className="analysis-expand" aria-label={expanded ? "Shrink analysis" : "Expand analysis"}
					onClick={() => expand(!expanded)}>
					<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
						<path d={expanded ? "M1 6h5V1M15 10h-5v5M6 6 1 1m9 9 5 5" : "M1 6V1h5M15 10v5h-5M1 1l5 5m4 4 5 5"} />
					</svg>
				</button>}
			</header>
			<div id="analysis-body" hidden={!open}>
				<div className="analysis-content">
					<Histogram data={data?.histograms} available={plots} />
					<Metrics data={data} available={metrics} />
				</div>
				{!plots.length && !metrics.length && <p role="status">{message}</p>}
			</div>
		</section>
	);
}
