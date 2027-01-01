import { imageFormats } from "../../../imageFormats";
import { modes } from "../../../features/analysis/data";
import { ColorControl } from "./controls/ColorControl";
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
	const background = config.background_color;
	const validColor = Array.isArray(background) && background.length === 3 &&
		background.every(v => Number.isFinite(v) && v >= 0 && v <= 1);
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
			{imageFormats.encoders.map(({ name, extensions, quality, compression, modeField }) => {
				if (format !== "auto" && !extensions.includes(format)) return null;
				const mode = modeField ? config[modeField] ?? compression[0] : compression[0];
				const value = quality && config[quality.field];
				const effective = typeof value === "number" ? value : quality?.default;
				return <fieldset key={name}>
					<legend>{name} {modeField ? "compression" : "quality"}</legend>
					{modeField && <label className="codec-mode">Mode
						<select aria-label={name + " mode"} value={mode}
							onChange={e => onConfigChange({ [modeField]: e.target.value as OutputConfig[typeof modeField] })}>
							{compression.map(option => <option key={option} value={option}>
								{option[0].toUpperCase() + option.slice(1)}
							</option>)}
						</select>
					</label>}
					{quality && mode === "lossy" && <label className="codec-quality">Quality
						<input type="range" aria-label={name + " quality"} min={quality.min} max={quality.max}
							value={effective} onChange={e => onConfigChange({ [quality.field]: e.target.valueAsNumber })} />
						<output>{effective}</output>
					</label>}
					<p>{mode === "lossless" ? "Preserves the processed pixels exactly." :
						"Higher values preserve more detail and usually increase file size."}
						{format === "auto" && ` Applies only to ${name} files.`}</p>
				</fieldset>;
			})}
			<fieldset>
				<legend>Background color</legend>
				<div className="output-background">
					<ColorControl name="Background" value={validColor ? background : [1, 1, 1]}
						onChange={background_color => onConfigChange({ background_color })} />
					<button type="button" disabled={background === undefined}
						onClick={() => onConfigChange({ background_color: undefined })}>Reset</button>
				</div>
				{background !== undefined && !validColor &&
					<p role="alert">Use three linear RGB values from 0 to 1, or reset to white.</p>}
				<p>{imageFormats.alphaNames} keep transparency. Other formats fill transparent areas with this color.</p>
			</fieldset>
			<fieldset>
				<legend>{schema.title}</legend>
				<label><input type="checkbox" checked={plots.length > 0} onChange={e =>
					updatePlots(e.target.checked ? ["greyscale"] : [])} />
					{schema.properties.histograms.title}</label>
				<p>View charts in Analysis and save frequencies in stats/*.json.</p>
				{plots.length > 0 && <ChannelOptions label="Histogram channels" selected={plots} onChange={updatePlots} />}
				<label className="metrics-toggle"><input type="checkbox" checked={metrics.length > 0} onChange={e =>
					updateMetrics(e.target.checked ? ["greyscale"] : [])} />
					{schema.properties.descriptive.title}</label>
				<p>{schema.properties.descriptive.description}</p>
				{metrics.length > 0 && <ChannelOptions label="Metric channels" selected={metrics} onChange={updateMetrics} />}
				{(plots.length > 0 || metrics.length > 0) && <>
					<label className="analysis-mode">{schema.properties.alpha_mode.title}
						<select aria-label={schema.properties.alpha_mode.title} value={stats?.alpha_mode ?? schema.properties.alpha_mode.default}
							onChange={e => onConfigChange({ statistics: { ...stats, alpha_mode: e.target.value } })}>
							{schema.properties.alpha_mode.enum.map(key => <option key={key} value={key}>{modes[key]}</option>)}
						</select>
					</label>
					<p>Applies to color channels. Alpha always measures opacity before compositing.</p>
				</>}
			</fieldset>
		</>
	);
}
