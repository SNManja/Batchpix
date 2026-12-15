import type { Parameter } from "../../../filterRegistry";
import { useEditorTooltip } from "./useEditorTooltip";

export function ParameterLabel({ param, numeric }: { param: Parameter; numeric: boolean }) {
	const { trigger, tooltip, show } = useEditorTooltip(
		<>
			{param.description}
			<span>Default {JSON.stringify(param.defaultValue)}</span>
			{numeric && <small>Drag up or down · Shift for precision · Double-click to reset</small>}
		</>,
	);
	return (
		<button className="parameter-label" type="button" {...trigger} onClick={e => show(e.currentTarget)}>
			{param.name}
			{tooltip}
		</button>
	);
}
