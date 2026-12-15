import { useEffect, useId, useState, type HTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function useEditorTooltip(content: ReactNode) {
	const id = useId();
	const [pending, setPending] = useState<HTMLElement | null>(null);
	const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
	function show(target: HTMLElement) {
		const box = target.getBoundingClientRect();
		setPosition({
			left: Math.max(8, Math.min(innerWidth - 260, box.left + box.width / 2 - 126)),
			...(box.top > 195 ? { bottom: innerHeight - box.top + 8 } : { top: box.bottom + 8 }),
		});
	}
	function hide() {
		setPending(null);
		setPosition(null);
	}

	useEffect(() => {
		if (!position && !pending) return;
		const timer = pending ? window.setTimeout(() => {
			setPending(null);
			show(pending);
		}, 500) : undefined;
		window.addEventListener("scroll", hide, true);
		window.addEventListener("resize", hide);
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener("scroll", hide, true);
			window.removeEventListener("resize", hide);
		};
	}, [pending, position]);

	const trigger: HTMLAttributes<HTMLElement> = {
		"aria-describedby": position && content ? id : undefined,
		onMouseEnter: event => setPending(event.currentTarget),
		onMouseLeave: hide,
		onFocus: event => {
			if (!event.currentTarget.matches(":focus-visible")) return;
			setPending(null);
			show(event.currentTarget);
		},
		onBlur: hide,
		onKeyDown: event => { if (event.key === "Escape") hide(); },
	};
	const tooltip = position && content ? createPortal(
		<div className="editor-tip" id={id} role="tooltip" style={position}>
			{content}
		</div>, document.body) : null;
	return { trigger, tooltip, show, hide };
}
