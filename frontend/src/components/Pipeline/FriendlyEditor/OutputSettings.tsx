import schema from "../../../../../engine/schemas/analysis.schema.json";
import type { HistogramName, OutputConfig } from "../../../hooks/usePipelineEditor";

export type SettingsProps = {
	config: OutputConfig;
	onConfigChange: (patch: OutputConfig) => void;
	format: string;
};

const channels = schema.properties.histograms.properties;
const names = Object.keys(channels) as HistogramName[];

function ChannelOptions({ label, selected, onChange }: {
	label: string;
	selected: HistogramName[];
	onChange: (next: HistogramName[]) => void;
}) {
	return (
		<div className="histogram-options" role="group" aria-label={label}>
			{names.map(key => (
				<label key={key} title={channels[key].description}>
					<input type="checkbox" checked={selected.includes(key)} onChange={e =>
						onChange(e.target.checked ? [...selected, key] : selected.filter(name => name !== key))} />
					{channels[key].title}
				</label>
			))}
		</div>
	);
}

export function OutputSettings({ config, onConfigChange, format }: SettingsProps) {
	const prefix = typeof config.output_prefix === "string" ? config.output_prefix : "";
	const suffix = typeof config.output_suffix === "string" ? config.output_suffix : "";
	const stats = config.statistics;
	const plots = names.filter(key => stats?.histograms?.[key] === true);
	const summary = stats?.descriptive;
	const metrics = Array.isArray(summary?.channels) ? summary.channels : [];

	function updatePlots(next: HistogramName[]) {
		const histograms = next.length ? Object.fromEntries(next.map(key => [key, true])) : undefined;
		onConfigChange({ statistics: histograms || summary ? { ...stats, histograms } : undefined });
	}

	function updateMetrics(next: HistogramName[]) {
		const descriptive = next.length ? { ...summary, channels: next } : undefined;
		onConfigChange({ statistics: descriptive || plots.length ? { ...stats, descriptive } : undefined });
	}

	const invalid = /[/\\]/.test(prefix + suffix);

	return (
		<>
			<fieldset>
				<legend>File naming</legend>
				<div className="name-parts">
					<label>Prefix<input value={prefix} placeholder="web_" onChange={e =>
						onConfigChange({ output_prefix: e.target.value || undefined })} /></label>
					<label>Suffix<input value={suffix} placeholder="_edited" onChange={e =>
						onConfigChange({ output_suffix: e.target.value || undefined })} /></label>
				</div>
				{invalid ? <p role="alert">Remove slashes from the file name.</p> :
					<p>Example <code>{prefix}photo{suffix}.{format === "auto" ? "jpg" : format}</code></p>}
			</fieldset>
			<fieldset>
				<legend>{schema.title}</legend>
				<label><input type="checkbox" checked={plots.length > 0} onChange={e =>
					updatePlots(e.target.checked ? ["greyscale"] : [])} />
					{schema.properties.histograms.title}</label>
				<p>View charts in Analysis and save pixel counts in stats/*.json.</p>
				{plots.length > 0 && <ChannelOptions label="Histogram channels" selected={plots} onChange={updatePlots} />}
				<label className="metrics-toggle"><input type="checkbox" checked={metrics.length > 0} onChange={e =>
					updateMetrics(e.target.checked ? ["greyscale"] : [])} />
					{schema.properties.descriptive.title}</label>
				<p>{schema.properties.descriptive.description}</p>
				{metrics.length > 0 && <ChannelOptions label="Metric channels" selected={metrics} onChange={updateMetrics} />}
			</fieldset>
		</>
	);
}
