import { useEffect, useRef, useState } from "react";
import type { ShowToast } from "../../../hooks/useToast";
import { createFilterStep, displayParams, getFilterCategories, type Filter, type Parameter } from "../../../filterRegistry";
import "./HelpModal.css";

function ParameterRow({ param }: { param: Parameter }) {
	if (param.type === "group" || param.type === "selector") {
		const selected = (param.defaultValue as {type?: string}).type;
		return <div className="help-param help-composite">
			<strong>{param.description}</strong> {!param.flat && <code>{param.name}</code>}
			{Object.values(param.params ?? {}).map(child => <ParameterRow key={child.name} param={child} />)}
			{param.options?.map(option => <div key={option.id}>
				<p><code>{option.id}</code> {selected === option.id && "(default)"} {option.description}</p>
				{Object.values(option.params).map(child => <ParameterRow key={child.name} param={child} />)}
			</div>)}
		</div>;
	}
	const { elementType, length, elementRestriction } = param.restriction;
	const rule = elementRestriction ?? param.restriction;
	return (
		<div className="help-param">
			<div className="help-line">
				<code>{param.name}</code>
				<span>{elementType ? elementType + "[" + (length ?? "") + "]" : param.type}</span>
				<span className="help-default">Default <code>{JSON.stringify(param.defaultValue)}</code></span>
			</div>
			<p>{param.description}</p>
			{rule.units && <p>
				Use pixels or a percentage of the image entering this step, e.g. <code>{JSON.stringify({ value: 1.5, unit: "percentMin" })}</code>.{" "}
				{rule.continuous ? "Fractional pixels are supported." : rule.oddOnly ?
					"Relative sizes round to the nearest odd pixel count, with ties rounded up." :
					"Relative sizes round to the nearest pixel."}{" "}
				{rule.min != null && rule.min < 0 ? "Negative values reverse the direction." : "Percentages must be positive."}{" "}
				The limits below apply in pixels. Units {rule.units.join(", ")}.
			</p>}
			{rule.mode !== "none" && (
				<div className="help-rules">
					<span>{rule.mode}</span>
					{param.restriction.minLength != null && <span>Min items {param.restriction.minLength}</span>}
					{param.restriction.maxLength != null && <span>Max items {param.restriction.maxLength}</span>}
					{rule.min != null && <span>≥ {rule.min}</span>}
					{rule.max != null && <span>≤ {rule.max}</span>}
					{rule.step != null && <span>Step {rule.step}</span>}
					{rule.oddOnly && <span>Odd only</span>}
					{rule.allowedValues?.map(value => <code key={value}>{value}</code>)}
				</div>
			)}
		</div>
	);
}

function FilterCard({ filter, showToast, onAdd }: { filter: Filter } & Actions) {
	async function copy() {
		try {
			await navigator.clipboard.writeText(JSON.stringify(createFilterStep(filter), null, 2));
			showToast({ type: "success", title: "Filter copied", message: filter.displayName });
		} catch {
			showToast({ type: "error", title: "Could not copy filter", message: "Check clipboard permissions and try again." });
		}
	}

	return (
		<article className="help-card" tabIndex={0} aria-label={filter.displayName}>
			<div className="help-line">
				<h3>{filter.displayName}</h3>
				<code>{filter.name}</code>
				<span className="help-category">{filter.category}</span>
				<div className="help-actions">
					<button className="btn btn-secondary" onClick={copy} title="Copy this filter with default values">Copy JSON</button>
					<button className="btn btn-primary" onClick={() => onAdd(filter)}>+ Add to pipeline</button>
				</div>
			</div>
			<p>{filter.description}</p>
			<h4>{filter.params.length ? "Parameters (" + filter.params.length + ")" : "No parameters"}</h4>
			{displayParams(filter).map(param => <ParameterRow key={param.name} param={param} />)}
		</article>
	);
}

function Reference({ filters, showToast, onAdd }: { filters: Filter[] } & Actions) {
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("");
	const [selected, setSelected] = useState("blur");
	const categories = getFilterCategories(filters);
	const search = query.trim().toLowerCase();
	const matches = filters.filter(filter =>
		(!category || filter.category === category) &&
		(filter.name.toLowerCase().includes(search) || filter.displayName.toLowerCase().includes(search))
	);
	const current = matches.find(filter => filter.name === selected) ?? matches[0];

	return (
		<>
			<div className="help-tools">
				<input type="search" aria-label="Search filters" placeholder="Search filters…" value={query}
					onChange={event => setQuery(event.target.value)} />
				<select aria-label="Category" value={category} onChange={event => setCategory(event.target.value)}>
					<option value="">All categories ({filters.length})</option>
					{categories.map(item => (
						<option key={item} value={item}>{item} ({filters.filter(f => f.category === item).length})</option>
					))}
				</select>
			</div>
			{current ? (
				<div className="help-body">
					<nav aria-label="Filters" key={`search:${category}:${query}`}>
						{matches.map(filter => (
							<button key={filter.name} aria-pressed={current === filter}
								onClick={() => setSelected(filter.name)}>{filter.displayName}</button>
						))}
					</nav>
					<FilterCard key={current.name} filter={current} onAdd={onAdd} showToast={showToast} />
				</div>
			) : (
				<div className="help-empty">
					<p>No matching filters</p>
					<button className="btn btn-secondary" onClick={() => { setQuery(""); setCategory(""); }}>Clear filters</button>
				</div>
			)}
		</>
	);
}

type Actions = { showToast: ShowToast; onAdd: (filter: Filter) => void };

type Props = {
	filters: Filter[] | null;
	onClose: () => void;
	onAdd: (filter: Filter) => boolean;
	showToast: ShowToast;
};

export function HelpModal({ filters, onClose, onAdd, showToast }: Props) {
	const [error, setError] = useState(false);
	function add(filter: Filter) {
		if (!onAdd(filter)) {
			setError(true);
			return;
		}
		onClose();
		showToast({ type: "success", title: "Added to pipeline", message: filter.displayName });
	}

	const dialog = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const previous = document.activeElement;
		const root = dialog.current!;
		root.querySelector<HTMLElement>("input, .help-empty button")?.focus();
		function trapFocus(event: KeyboardEvent) {
			if (event.key !== "Tab") return;
			const items = root.querySelectorAll<HTMLElement>("button, input, select, [tabindex='0']");
			const first = items[0];
			const last = items[items.length - 1];
			if (document.activeElement === (event.shiftKey ? first : last)) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus();
			}
		}
		root.addEventListener("keydown", trapFocus);
		return () => {
			root.removeEventListener("keydown", trapFocus);
			if (previous instanceof HTMLElement) previous.focus();
		};
	}, []);

	return (
		<div className="help-overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
			<div ref={dialog} className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
				<header className="help-line">
					<h2 id="help-title">Filter reference</h2>
					<button className="btn btn-secondary" aria-label="Close help" onClick={onClose}>×</button>
				</header>
				{error && <p role="alert">Fix the pipeline array in the JSON editor before adding a filter.</p>}
				{filters ? <Reference onAdd={add} filters={filters} showToast={showToast} /> : (
					<div className="help-empty" role="alert">
						<p>Could not load the filter reference. Close and reopen Help to retry.</p>
						<button className="btn btn-secondary" onClick={onClose}>Close</button>
					</div>
				)}
			</div>
		</div>
	);
}
