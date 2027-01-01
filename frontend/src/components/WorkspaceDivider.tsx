import { useEffect, useRef } from "react";

function minWidth(workspace: HTMLElement) {
	return parseFloat(getComputedStyle(workspace).getPropertyValue("--pipeline-min-width"));
}

export default function WorkspaceDivider() {
	const divider = useRef<HTMLDivElement>(null);
	const offset = useRef(0);

	useEffect(() => {
		const element = divider.current!;
		const workspace = element.parentElement!;
		const panel = element.nextElementSibling!;
		element.setAttribute("aria-valuemin", String(minWidth(workspace)));
		const observer = new ResizeObserver(() => {
			if (!element.offsetWidth) return;
			const width = Math.round(panel.getBoundingClientRect().width);
			const max = Math.floor(workspace.clientWidth * 0.6);
			element.setAttribute("aria-valuemax", String(max));
			element.setAttribute("aria-valuenow", String(width));
			element.setAttribute("aria-valuetext", width + " pixels");
		});
		observer.observe(workspace);
		observer.observe(panel);
		return () => observer.disconnect();
	}, []);

	function resize(width?: number) {
		const workspace = divider.current!.parentElement!;
		if (width === undefined) {
			workspace.style.removeProperty("--pipeline-width");
			return;
		}
		const bounded = Math.max(minWidth(workspace), Math.min(width, Math.floor(workspace.clientWidth * 0.6)));
		workspace.style.setProperty("--pipeline-width", Math.round(bounded) + "px");
	}

	return (
		<div
			ref={divider}
			className="workspace-divider"
			role="separator"
			tabIndex={0}
			aria-label="Pipeline width"
			aria-controls="pipeline-panel"
			aria-orientation="vertical"
			title="Drag to resize pipeline · Double-click to reset"
			onPointerDown={event => {
				if (!event.isPrimary || event.button !== 0) return;
				const bar = event.currentTarget;
				offset.current = bar.getBoundingClientRect().right - event.clientX;
				bar.setPointerCapture(event.pointerId);
			}}
			onPointerMove={event => {
				const bar = event.currentTarget;
				if (!bar.hasPointerCapture(event.pointerId)) return;
				resize(bar.parentElement!.getBoundingClientRect().right - event.clientX - offset.current);
			}}
			onDoubleClick={() => resize()}
			onKeyDown={event => {
				const width = event.currentTarget.nextElementSibling!.getBoundingClientRect().width;
				const step = event.shiftKey ? 40 : 10;
				switch (event.key) {
					case "ArrowLeft": resize(width + step); break;
					case "ArrowRight": resize(width - step); break;
					case "Home": resize(0); break;
					case "End": resize(Infinity); break;
					case "Enter": resize(); break;
					default: return;
				}
				event.preventDefault();
			}}
		/>
	);
}
