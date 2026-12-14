import { useRef, useState } from "react";
import { createFilterStep, type Filter } from "../../../filterRegistry";
import type { Step } from "../../../hooks/usePipelineEditor";
import { ParameterControl } from "./ParameterControl";
import "./FriendlyEditor.css";

type Props = {
	filters: Filter[];
	steps: Step[];
	onChange: (steps: Step[]) => void;
};

function FilterCard({ step, filter, index, onEdit, onRemove }: {
	step: Step;
	filter?: Filter;
	index: number;
	onEdit: (step: Step) => void;
	onRemove: () => void;
}) {
	const [expanded, setExpanded] = useState(true);
	const defaults = filter && createFilterStep(filter).params;
	const params = step.params ?? {};
	const extra = Object.keys(params).filter(key => !Object.hasOwn(defaults ?? {}, key));

	return (
		<section className="friendly-card">
			<header>
				<button className="friendly-title" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
					<span>{String(index + 1).padStart(2, "0")}</span>
					<strong>{step.filter}</strong>
					<small>{filter?.category}</small>
					<span>{expanded ? "▾" : "▸"}</span>
				</button>
				<button aria-label={"Remove " + step.filter} onClick={onRemove}>×</button>
			</header>
			{expanded && (
				<div className="friendly-fields">
					{!filter ? <p>Unknown filter. Edit in Advanced.</p> : (
						<>
							{!filter.params.length && <p>{filter.description}</p>}
							{filter.params.map(param => (
								<div key={param.name} title={param.description}>
									<ParameterControl param={param}
										value={Object.hasOwn(params, param.name) ? params[param.name] : defaults?.[param.name]}
										onChange={value => onEdit({ ...step, params: { ...params, [param.name]: value } })}
									/>
								</div>
							))}
							{!!extra.length && <p>Edit in Advanced: {extra.join(", ")}</p>}
						</>
					)}
				</div>
			)}
		</section>
	);
}

export function FriendlyEditor({ steps, filters, onChange }: Props) {
	const [choice, setChoice] = useState(filters.find(f => f.name === "blur") ?? filters[0]);
	const list = useRef<HTMLDivElement>(null);
	const categories = [...new Set(filters.map(filter => filter.category))].sort();

	function add() {
		onChange([...steps, createFilterStep(choice)]);
		requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: "nearest" }));
	}

	return (
		<div className="friendly-editor">
			<div className="friendly-add">
				<select aria-label="Filter" value={choice.name}
					onChange={event => setChoice(filters.find(f => f.name === event.target.value) ?? choice)}>
					{categories.map(category => (
						<optgroup key={category} label={category}>
							{filters.filter(f => f.category === category).map(f => <option key={f.name}>{f.name}</option>)}
						</optgroup>
					))}
				</select>
				<button className="btn btn-secondary" onClick={add}>+ Add filter</button>
			</div>
			<div className="friendly-list" ref={list}>
				{!steps.length && (
					<div className="friendly-empty">
						<strong>Build your pipeline</strong>
						<p>Choose a filter above to get started.</p>
					</div>
				)}
				{steps.map((step, index) => (
					<FilterCard key={index + ":" + step.filter} index={index} step={step}
						filter={filters.find(f => f.name === step.filter)}
						onEdit={next => onChange(steps.map((s, i) => i === index ? next : s))}
						onRemove={() => onChange(steps.filter((_, i) => i !== index))}
					/>
				))}
			</div>

		</div>
	);
}
