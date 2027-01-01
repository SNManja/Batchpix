import { formatGroups } from "../../../imageFormats";
import { useEditorTooltip } from "./useEditorTooltip";
import { LockIcon } from "../../ui/LockIcon";
import { LengthContext, readLength, resolvePixels } from "../../../imageDimensions";
import { useContext, useImperativeHandle, useState } from "react";
import { createFilterStep, displayParams, getFilterCategories, type Filter } from "../../../filterRegistry";
import { OutputSettings, type SettingsProps } from "./OutputSettings";
import type { Step } from "../../../hooks/usePipelineEditor";
import { ParameterFields } from "./ParameterFields";
import { useCardReorder } from "./useCardReorder";
import "./FriendlyEditor.css";

type Props = SettingsProps & {
	appendRef: React.Ref<(step: Step) => void>;
	section: "pipeline" | "config";
	toggleConfig: () => void;
	filters: Filter[];
	steps: Step[];
	formats: readonly string[];
	format: string;
	potentialNameConflict: boolean;
	onFormatChange: (format: string) => void;
	ids: number[];
	newId: () => number;
	onChange: (steps: Step[], label: string, ids?: number[]) => void;
};

function FilterCard({ step, filter, index, onEdit, onRemove, onDuplicate, grip, marker, single }: {
	step: Step;
	filter?: Filter;
	index: number;
	onEdit: (step: Step) => void;
	onRemove: () => void;
	onDuplicate: () => void;
	grip: React.ButtonHTMLAttributes<HTMLButtonElement>;
	marker?: string;
	single: boolean;
}) {
	const [expanded, setExpanded] = useState(true);
	const enabled = step.enabled !== false;
	const label = filter?.displayName ?? step.filter;
	const info = useEditorTooltip(filter?.description);
	const defaults = filter && createFilterStep(filter).params;
	const params = step.params ?? {};
	const [reset, setReset] = useState(0);
	const extra = Object.keys(params).filter(key => !Object.hasOwn(defaults ?? {}, key));

	return (
		<section className="friendly-card" data-drop={marker} data-enabled={enabled}>
			<header>
				<button {...grip} className="friendly-grip" disabled={single}
					aria-label={"Move " + label} aria-keyshortcuts="ArrowUp ArrowDown"
					title="Drag to reorder or use the up and down arrows">
					<svg viewBox="0 0 16 20" aria-hidden="true" fill="currentColor">
						{[4, 10, 16].map(y => (
							<g key={y}><circle cx="5" cy={y} r="1.5" /><circle cx="11" cy={y} r="1.5" /></g>
						))}
					</svg>
				</button>
				<button className="friendly-title" {...info.trigger} aria-expanded={expanded}
					onClick={() => { info.hide(); setExpanded(!expanded); }}>
					<svg className="friendly-chevron" viewBox="0 0 16 16" aria-hidden="true">
						<path d="m6 4 4 4-4 4" />
					</svg>
					<span className="friendly-index">{String(index + 1).padStart(2, "0")}</span>
					<strong>{label}</strong>
					<small>{filter?.category}</small>
				</button>
				{info.tooltip}
				<button type="button" aria-label={label + " enabled"} aria-pressed={enabled}
					title={enabled ? "Disable filter" : "Enable filter"}
					onClick={() => onEdit({ ...step, enabled: !enabled })}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						{enabled ? <>
							<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
							<circle cx="12" cy="12" r="3" />
						</> : <path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3 4M6 7C3.4 9.2 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5-1.3M10 10a3 3 0 0 0 4 4" />}
					</svg>
				</button>
				{defaults && !!filter?.params.length && (
					<button title="Reset parameters" aria-label={"Reset " + label}
						onClick={() => { setReset(n => n+1); onEdit({ ...step, params: { ...params, ...defaults } }); }}>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6" />
						</svg>
					</button>
				)}
				<button title="Duplicate filter" aria-label={"Duplicate " + label} onClick={onDuplicate}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<rect x="8" y="8" width="12" height="12" rx="2" />
						<path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1" />
					</svg>
				</button>
				<button title="Remove filter" aria-label={"Remove " + label} onClick={onRemove}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="m6 6 12 12M18 6 6 18" />
					</svg>
				</button>
			</header>
			<div hidden={!expanded}>
				<div className="friendly-fields">
					{!filter ? <p>Unknown filter. Edit in JSON.</p> : <>
						{!filter.params.length && <p>{filter.description}</p>}
						<ParameterFields key={reset} fields={displayParams(filter)} params={params}
							onChange={next => onEdit({ ...step, params: next })} />
						{!!extra.length && <p>Edit in JSON: {extra.join(", ")}</p>}
					</>}
				</div>
			</div>
		</section>
	);
}

export function FriendlyEditor({
	appendRef, ids, newId, section, toggleConfig, config, onConfigChange, steps, filters, onChange, formats, format, potentialNameConflict, onFormatChange,
}: Props) {
	const [choice, setChoice] = useState(filters.find(f => f.name === "blur") ?? filters[0]);
	const choiceInfo = useEditorTooltip(choice.description);
	const [announcement, setAnnouncement] = useState("");
	const { list, handle, marker } = useCardReorder(move);
	const categories = getFilterCategories(filters);
	const lengths = useContext(LengthContext);
	// Convolution steps sample every nth pixel. Each subsequent step sees the smaller image.
	let size = lengths?.size;
	const inputs = steps.map(step => {
		const input = size;
		if (!size || !lengths || step.enabled === false || step.params?.stride === undefined) return input;
		const rule = filters.find(f => f.name === step.filter)?.params.find(p => p.restriction.stride)?.restriction;
		if (!rule) return input;
		const length = readLength(step.params.stride, rule);
		if (!length) return input;
		const scale = lengths.engine.lengthScale(size.width, size.height, length.unit);
		const { effective: stride } = resolvePixels(length.value * scale, rule);
		size = { width: Math.ceil(size.width / stride), height: Math.ceil(size.height / stride) };
		return input;
	});

	function reveal(index: number) {
		requestAnimationFrame(() => list.current?.children[index]?.firstElementChild?.scrollIntoView({ block: "nearest" }));
	}

	function nameOf(step: Step) {
		return filters.find(filter => filter.name === step.filter)?.displayName ?? step.filter;
	}

	function describeEdit(step: Step, next: Step) {
		const name = nameOf(step);
		if (next.enabled !== step.enabled) return (next.enabled ? "Enable " : "Disable ") + name;
		const keys = Object.keys(next.params ?? {}).filter(key => next.params?.[key] !== step.params?.[key]);
		return keys.length === 1 ? name + " · " + keys[0] : "Edit " + name;
	}

	function insert(index: number, step: Step, label = "Add " + nameOf(step)) {
		onChange([...steps.slice(0, index), step, ...steps.slice(index)], label,
			[...ids.slice(0, index), newId(), ...ids.slice(index)]);
		reveal(index);
	}

	useImperativeHandle(appendRef, () => step => insert(steps.length, step));

	function move(from: number, to: number) {
		if (to < 0 || to >= steps.length || from === to) return;
		const ordered = steps.map((step, i) => ({ step, id: ids[i] }));
		const [item] = ordered.splice(from, 1);
		ordered.splice(to, 0, item);
		const label = nameOf(item.step);
		onChange(ordered.map(item => item.step), "Move " + label, ordered.map(item => item.id));
		setAnnouncement(`${label} moved to position ${to + 1} of ${steps.length}`);
		reveal(to);
	}

	return (
		<div className="friendly-editor">
			<span className="friendly-announcement" role="status">{announcement}</span>
			<div id="filter-stack" hidden={section !== "pipeline"}>
				<div className="friendly-add">
					<select aria-label="Filter" value={choice.name} {...choiceInfo.trigger}
						onMouseDown={choiceInfo.hide}
						onChange={event => setChoice(filters.find(f => f.name === event.target.value) ?? choice)}>
						{categories.map(category => (
							<optgroup key={category} label={category}>
								{filters.filter(f => f.category === category).map(f => <option key={f.name} value={f.name} title={f.description}>{f.displayName}</option>)}
							</optgroup>
						))}
					</select>
					{choiceInfo.tooltip}
					<button className="btn btn-secondary" onClick={() => insert(steps.length, createFilterStep(choice))}>+ Add filter</button>
				</div>
				<div className="friendly-list" ref={list}>
					{!steps.length && (
						<div className="friendly-empty">
							<strong>{format === "auto" ? "Build your pipeline" : "Convert without filters"}</strong>
							<p>{potentialNameConflict
								? "Add a filter to process these images in their original formats."
								: format === "auto"
									? "Add a filter or choose an output format below to convert your images."
									: `Click Process to convert the batch to .${format}, or add a filter above.`}</p>
						</div>
					)}
					{steps.map((step, index) => (
						<LengthContext.Provider key={ids[index]} value={lengths && { ...lengths, size: inputs[index] }}>
							<FilterCard index={index} step={step}
								grip={handle(index)} marker={marker(index)} single={steps.length === 1}
								onDuplicate={() => insert(index + 1, structuredClone(step), "Duplicate " + nameOf(step))}
								filter={filters.find(f => f.name === step.filter)}
								onEdit={next => onChange(steps.map((s, i) => i === index ? next : s),
									describeEdit(step, next))}
								onRemove={() => {
									onChange(steps.filter((_, i) => i !== index), "Remove " + nameOf(step), ids.filter((_, i) => i !== index));
								}}
							/>
						</LengthContext.Provider>
					))}
				</div>
			</div>
			<button className="section-toggle config-toggle" aria-controls="output-settings"
				aria-expanded={section === "config"} onClick={toggleConfig}>Config</button>
			<div id="output-settings" hidden={section !== "config"}>
				<OutputSettings config={config} onConfigChange={onConfigChange} format={format} />
			</div>
			<div className="friendly-output"
				tabIndex={potentialNameConflict ? 0 : undefined}
				role={potentialNameConflict ? "group" : undefined}
				aria-label={potentialNameConflict ? "Output format" : undefined}
				aria-describedby={potentialNameConflict ? "format-conflict" : undefined}>
				<label>
					<span>{potentialNameConflict && <LockIcon />}Output format</span>
					<select value={format} disabled={potentialNameConflict}
						aria-describedby={potentialNameConflict ? "format-conflict" : undefined}
						onChange={event => onFormatChange(event.target.value)}>
						<option value="auto">Auto (original format)</option>
						{Object.entries(formatGroups).map(([label, extensions]) => {
							const supported = extensions.filter(ext => formats.includes(ext));
							return supported.length > 0 && (
								<optgroup key={label} label={label}>
									{supported.map(ext => <option key={ext} value={ext}>.{ext}</option>)}
								</optgroup>
							);
						})}
					</select>
				</label>
				{potentialNameConflict && (
					<span role="tooltip" id="format-conflict">
						Two images have the same name but different extensions. Auto keeps both files.
					</span>
				)}
			</div>
		</div>
	);
}
