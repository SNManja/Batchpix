import { useRef, useState } from "react";
import type { Parameter } from "../../../filterRegistry";
import ToggleSwitch from "../../ui/ToggleSwitch";
import { ParameterControl } from "./ParameterControl";
import { ColorPair } from "./controls/ColorControl";
import { isColor } from "./controls/color";
import "./ParameterFields.css";

type Values = Record<string, unknown>;
type Change = (values: Values) => void;
type CompositeProps = { param: Parameter; value: Values; onChange: Change };

function isObject(value: unknown): value is Values {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function defaults(fields: Parameter[]): Values {
	return Object.fromEntries(fields.map(p => [p.name, p.defaultValue]));
}

function changes(param: Parameter, value: unknown): number {
	if (value === undefined) return 0;
	if (param.type === "group" && isObject(value))
		return Object.values(param.params ?? {}).reduce((n, p) => n + changes(p, value[p.name]), 0);
	if (param.type === "selector" && isObject(value) && isObject(param.defaultValue)) {
		if (value.type !== param.defaultValue.type) return 1;
		const fields = param.options?.find(o => o.id === value.type)?.params ?? {};
		const params = isObject(value.params) ? value.params : {};
		return Object.values(fields).reduce((n, p) => n + changes(p, params[p.name]), 0);
	}
	return Number(JSON.stringify(value) !== JSON.stringify(param.defaultValue));
}

function GroupControl({ param, value, onChange }: CompositeProps) {
	const [open, setOpen] = useState(param.uiHint !== "collapsible");
	const [revision, setRevision] = useState(0);
	const fields = Object.values(param.params ?? {});
	const count = changes(param, value);
	const title = param.description;
	return <div className="param-group">
		<div className="param-group-heading">
			<button type="button" className="param-group-title" aria-expanded={open}
				onClick={() => setOpen(!open)}>{title}</button>
			{count > 0 && <span className="param-count" aria-label={count + " modified"}>{count}</span>}
			<button type="button" className="param-reset" aria-label={"Reset " + title} title={"Reset " + title}
				onClick={() => { setRevision(n => n + 1); onChange(defaults(fields)); }}>↺</button>
		</div>
		<div hidden={!open}>
			<div className="friendly-fields">
				<ParameterFields key={revision} fields={fields} params={value} onChange={onChange} />
			</div>
		</div>
	</div>;
}

function SelectorControl({ param, value, onChange }: CompositeProps) {
	const options = param.options ?? [];
	const current = options.find(option => option.id === value.type);
	const hasFields = current && Object.keys(current.params).length > 0;
	const [open, setOpen] = useState(true);
	// Drafts belong to this instance only. Only the active branch reaches the pipeline.
	const drafts = useRef(new Map<string, Values>());
	const params = isObject(value.params) ? value.params : {};
	function choose(id: string) {
		const next = options.find(option => option.id === id);
		if (!next || next === current) return;
		if (current) drafts.current.set(current.id, params);
		setOpen(true);
		onChange({ type: id, params: drafts.current.get(id) ?? defaults(Object.values(next.params)) });
	}
	const title = param.description;
	return <div className="param-selector">
		<div className="param-select-heading">
			{hasFields ? <button type="button" className="param-group-title" aria-expanded={open}
				onClick={() => setOpen(!open)}>{title}</button> : <strong>{title}</strong>}
			{param.uiHint === "segmented" ?
				<div className="param-segments" role="group" aria-label={title}>
					{options.map(option => <button type="button" key={option.id}
						aria-pressed={current === option} onClick={() => choose(option.id)}>{option.displayName}</button>)}
				</div>
				: param.uiHint === "toggle" && options.length === 2 ?
					<ToggleSwitch label={title} checked={current === options[1]} onChange={on => choose(options[on ? 1 : 0].id)} />
					: <select aria-label={title} value={current?.id ?? ""} onChange={event => choose(event.target.value)}>
						{!current && <option value="" disabled>Choose an option</option>}
						{options.map(o => <option key={o.id} value={o.id}>{o.displayName}</option>)}
					</select>}
		</div>
		{current?.description && (!hasFields || open) && <p>{current.description}</p>}
		{hasFields && <div hidden={!open}>
			<div className="friendly-fields">
				<ParameterFields key={current.id} fields={Object.values(current.params)} params={params}
					onChange={next => onChange({ type: current.id, params: next })} />
			</div>
		</div>}
	</div>;
}

export function ParameterFields({ fields, params, onChange }: { fields: Parameter[]; params: Values; onChange: Change }) {
	const values = { ...defaults(fields), ...params };
	return <>
		{[...fields].sort((a,b) => Number(!!b.pairWith) - Number(!!a.pairWith)).map(param => {
			const value = values[param.name];
			const edit = (next: unknown) => onChange({ ...params, [param.name]: next });
			if (param.type === "group" && param.flat) {
				const subset = Object.fromEntries(Object.keys(param.params ?? {}).filter(k => Object.hasOwn(params,k))
					.map(k => [k, params[k]]));
				return <GroupControl key={param.name} param={param} value={subset}
					onChange={patch => onChange({ ...params, ...patch })} />;
			}
			if (param.type === "group" || param.type === "selector") {
				if (!isObject(value)) return <p key={param.name}>Check {param.name} in JSON.</p>;
				const Control = param.type === "group" ? GroupControl : SelectorControl;
				return <Control key={param.name} param={param} value={value} onChange={edit} />;
			}
			return <ParameterControl key={param.name} param={param} initial={param.defaultValue}
				value={value} interpolation={isObject(values.interpolation) ? values.interpolation.type : undefined} onChange={edit} />;
		})}
		{fields.map(first => {
			if (!first.pairWith) return null;
			const second = fields.find(p => p.name === first.pairWith);
			if (!second || first === second) return null;
			const start = values[first.name], end = values[second.name];
			if (!isColor(first, start) || !isColor(second, end)) return null;
			return <ColorPair key={first.name} start={start} end={end}
				onSwap={() => onChange({ ...params, [first.name]: end, [second.name]: start })} />;
		})}
	</>;
}
