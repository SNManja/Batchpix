import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import type { Parameter } from "../../../filterRegistry";

export function ParameterLabel({ param, numeric }: { param: Parameter; numeric: boolean }) {
	const id = useId();
	const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
	useEffect(() => {
		if (!position) return;
		const hide = () => setPosition(null);
		window.addEventListener("scroll", hide, true);
		window.addEventListener("resize", hide);
		return () => {
			window.removeEventListener("scroll", hide, true);
			window.removeEventListener("resize", hide);
		};
	}, [position]);

	function show(target: HTMLElement) {
		const box = target.getBoundingClientRect();
		setPosition({
			left: Math.max(8, Math.min(innerWidth - 260, box.left + box.width / 2 - 126)),
			...(box.top > 195 ? { bottom: innerHeight - box.top + 8 } : { top: box.bottom + 8 }),
		});
	}
	return (
		<button className="parameter-label" type="button"
			aria-describedby={position ? id : undefined}
			onMouseEnter={e => show(e.currentTarget)} onMouseLeave={() => setPosition(null)}
			onFocus={e => show(e.currentTarget)} onBlur={() => setPosition(null)}
			onClick={e => show(e.currentTarget)}
			onKeyDown={e => { if (e.key === "Escape") setPosition(null); }}>
			{param.name}
			{position && createPortal(
				<div className="parameter-tip" id={id} role="tooltip"
					style={position}>
					{param.description}
					<span>Default {JSON.stringify(param.defaultValue)}</span>
					{numeric && <small>Drag up or down · Shift for precision · Double-click to reset</small>}
				</div>, document.body)}
		</button>
	);
}
