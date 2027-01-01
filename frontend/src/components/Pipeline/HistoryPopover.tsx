import { useId, useLayoutEffect, useRef, useState } from "react";
import type { History } from "../../features/history/history";
import "./HistoryPopover.css";

type Props = Pick<History, "past" | "future"> & { onSelect: (index: number) => void };

export function HistoryPopover({ past, future, onSelect }: Props) {
	const id = useId();
	const trigger = useRef<HTMLButtonElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const list = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const current = past.length;
	const last = current + future.length;

	useLayoutEffect(() => {
		if (!open) return;
		const popup = panel.current!;
		const button = trigger.current!;
		function position() {
			const rect = button.getBoundingClientRect();
			const left = Math.max(8, Math.min(rect.right - popup.offsetWidth / 2, window.innerWidth - popup.offsetWidth - 8));
			popup.style.left = left + "px";
			popup.style.top = rect.bottom + 6 + "px";
			popup.style.maxHeight = Math.min(360, window.innerHeight - rect.bottom - 14) + "px";
		}
		position();
		list.current?.focus({ preventScroll: true });
		const observer = new ResizeObserver(position);
		observer.observe(button.closest(".panel-header")!);
		window.addEventListener("resize", position);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", position);
		};
	}, [open]);

	useLayoutEffect(() => {
		if (open) list.current?.children[current]?.scrollIntoView({ block: "nearest" });
	}, [open, current]);

	// Each label describes the transition into a state, including after an undo.
	const labels = open ? ["Starting point", ...past.map(entry => entry.label).reverse(), ...future.map(entry => entry.label)] : [];
	return <>
		<button type="button" ref={trigger} className="btn pipeline-tool" popoverTarget={id}
			aria-label="History" title="History" aria-haspopup="listbox" aria-expanded={open}>
			<svg viewBox="0 0 20 20" aria-hidden="true">
				<path d="M2 3v5h5M2.4 8a7.7 7.7 0 1 1 .6 6M10 5.5V10l3 2" />
			</svg>
		</button>
		<div ref={panel} id={id} className="pipeline-history" popover="auto"
			onBeforeToggle={event => setOpen(event.newState === "open")}
			onKeyDown={event => {
				if (event.key === "Escape") {
					event.stopPropagation();
					event.preventDefault();
					panel.current?.hidePopover();
					trigger.current?.focus();
					return;
				}
				if (event.key === "Tab") {
					panel.current?.hidePopover();
					return;
				}
				const index = ({ ArrowUp: current - 1, ArrowDown: current + 1, Home: 0, End: last } as Record<string, number>)[event.key];
				if (index === undefined) return;
				event.preventDefault();
				event.stopPropagation();
				if (index >= 0 && index <= last) onSelect(index);
			}}>
			<div className="history-heading">History <span>{current + 1} / {last + 1}</span></div>
			<div ref={list} role="listbox" aria-label="Pipeline history" tabIndex={0}
				aria-activedescendant={id + "-" + current}>
				{labels.map((label, index) => (
					<div role="option" id={id + "-" + index} key={index} aria-selected={index === current}
						data-future={index > current} onClick={() => onSelect(index)}>
						<span aria-hidden="true">{index === current ? "●" : index}</span>{label}
					</div>
				))}
			</div>
		</div>
	</>;
}
