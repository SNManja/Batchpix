import { useEditorTooltip } from "./useEditorTooltip";
import { LockIcon } from "../../ui/LockIcon";
import { useRef, useState } from "react";
import { createFilterStep, getFilterCategories, type Filter } from "../../../filterRegistry";
import { OutputSettings, type SettingsProps } from "./OutputSettings";
import type { Step } from "../../../hooks/usePipelineEditor";
import { ParameterControl } from "./ParameterControl";
import { useCardReorder } from "./useCardReorder";
import { ColorPair } from "./controls/ColorControl";
import { isColor } from "./controls/color";
import "./FriendlyEditor.css";

type Props = SettingsProps & {
	section: "pipeline" | "config";
	toggleConfig: () => void;
	filters: Filter[];
	steps: Step[];
	formats: readonly string[];
	format: string;
	potentialNameConflict: boolean;
	onFormatChange: (format: string) => void;
	onChange: (steps: Step[]) => void;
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
	const label = filter?.displayName ?? step.filter;
	const info = useEditorTooltip(filter?.description);
	const defaults = filter && createFilterStep(filter).params;
	const params = step.params ?? {};
	const values = { ...defaults, ...params };
	const extra = Object.keys(params).filter(key => !Object.hasOwn(defaults ?? {}, key));

	return (
		<section className="friendly-card" data-drop={marker}>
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
				{defaults && !!filter?.params.length && (
					<button title="Reset parameters" aria-label={"Reset " + label}
						onClick={() => onEdit({ ...step, params: { ...params, ...defaults } })}>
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
			{expanded && (
				<div className="friendly-fields">
					{!filter ? <p>Unknown filter. Edit in JSON.</p> : (
						<>
							{!filter.params.length && <p>{filter.description}</p>}
							{[...filter.params].sort((a, b) => Number(!!b.pairWith) - Number(!!a.pairWith)).map(param => (
								<ParameterControl key={param.name} param={param} initial={defaults?.[param.name]}
									value={values[param.name]}
									onChange={value => onEdit({ ...step, params: { ...params, [param.name]: value } })}
								/>
							))}
							{filter.params.map(first => {
								if (!first.pairWith) return null;
								const second = filter.params.find(p => p.name === first.pairWith);
								if (!second || first === second) return null;
								const start = values[first.name], end = values[second.name];
								if (!isColor(first, start) || !isColor(second, end)) return null;
								return <ColorPair key={first.name} start={start} end={end}
									onSwap={() => onEdit({ ...step, params: {
										...params, [first.name]: end, [second.name]: start,
									} })} />;
							})}
							{!!extra.length && <p>Edit in JSON: {extra.join(", ")}</p>}
						</>
					)}
				</div>
			)}
		</section>
	);
}

export function FriendlyEditor({
	section, toggleConfig, config, onConfigChange, steps, filters, onChange, formats, format, potentialNameConflict, onFormatChange,
}: Props) {
	const [choice, setChoice] = useState(filters.find(f => f.name === "blur") ?? filters[0]);
	const choiceInfo = useEditorTooltip(choice.description);
	// UI-only identities keep expansion and focus attached to each card, even for identical filters.
	const [ids, setIds] = useState(() => steps.map((_, i) => i));
	const nextId = useRef(steps.length);
	const [announcement, setAnnouncement] = useState("");
	const { list, handle, marker } = useCardReorder(move);
	const categories = getFilterCategories(filters);

	function reveal(index: number) {
		requestAnimationFrame(() => list.current?.children[index]?.firstElementChild?.scrollIntoView({ block: "nearest" }));
	}

	function insert(index: number, step: Step) {
		setIds([...ids.slice(0, index), nextId.current++, ...ids.slice(index)]);
		onChange([...steps.slice(0, index), step, ...steps.slice(index)]);
		reveal(index);
	}

	function move(from: number, to: number) {
		if (to < 0 || to >= steps.length || from === to) return;
		const ordered = steps.map((step, i) => ({ step, id: ids[i] }));
		const [item] = ordered.splice(from, 1);
		ordered.splice(to, 0, item);
		setIds(ordered.map(item => item.id));
		onChange(ordered.map(item => item.step));
		const label = filters.find(f => f.name === item.step.filter)?.displayName ?? item.step.filter;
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
						<FilterCard key={ids[index]} index={index} step={step}
							grip={handle(index)} marker={marker(index)} single={steps.length === 1}
							onDuplicate={() => insert(index + 1, structuredClone(step))}
							filter={filters.find(f => f.name === step.filter)}
							onEdit={next => onChange(steps.map((s, i) => i === index ? next : s))}
							onRemove={() => {
								setIds(ids.filter((_, i) => i !== index));
								onChange(steps.filter((_, i) => i !== index));
							}}
						/>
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
						{formats.map(ext => ext === "jpeg" && formats.includes("jpg") && format !== "jpeg"
							? null : <option key={ext} value={ext}>.{ext}</option>)}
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
