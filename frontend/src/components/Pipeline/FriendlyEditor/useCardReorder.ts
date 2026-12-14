import { useEffect, useRef, useState, type PointerEvent } from "react";

type Drag = { from: number; to: number };

export function useCardReorder(move: (from: number, to: number) => void) {
	const list = useRef<HTMLDivElement>(null);
	const [drag, setDrag] = useState<Drag | null>(null);
	const pointer = useRef<{ id: number; y: number; start: number } | null>(null);

	function cancel() {
		pointer.current = null;
		setDrag(null);
	}

	// Measure in viewport coordinates so the drop position follows edge scrolling.
	function destination(from: number, y: number) {
		const cards = list.current!.children;
		let slot = 0;
		for (const card of cards) {
			const rect = card.getBoundingClientRect();
			if (y < rect.top + rect.height / 2) break;
			slot++;
		}
		return slot > from ? slot - 1 : slot;
	}

	const from = drag?.from;
	useEffect(() => {
		if (from === undefined) return;
		const source = from;
		let frame: number;
		function tick() {
			const container = list.current;
			const p = pointer.current;
			if (!container || !p) return;
			const { top, bottom } = container.getBoundingClientRect();
			const speed = Math.min(12, Math.max(0, p.y - bottom + 40))
				- Math.min(12, Math.max(0, top + 40 - p.y));
			if (speed) container.scrollTop += speed;
			const to = destination(source, p.y);
			setDrag(previous => previous?.to === to ? previous : { from: source, to });
			frame = requestAnimationFrame(tick);
		}
		function escape(event: KeyboardEvent) {
			if (event.key === "Escape") cancel();
		}
		frame = requestAnimationFrame(tick);
		window.addEventListener("keydown", escape);
		window.addEventListener("blur", cancel);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("keydown", escape);
			window.removeEventListener("blur", cancel);
		};
	}, [from]);

	function handle(index: number) {
		return {
			onPointerDown(event: PointerEvent<HTMLButtonElement>) {
				if (event.button !== 0 || !event.isPrimary || pointer.current) return;
				event.currentTarget.setPointerCapture(event.pointerId);
				pointer.current = { id: event.pointerId, y: event.clientY, start: event.clientY };
			},
			onPointerMove(event: PointerEvent<HTMLButtonElement>) {
				const p = pointer.current;
				if (!p || p.id !== event.pointerId) return;
				p.y = event.clientY;
				if (!drag && Math.abs(p.y - p.start) >= 4) setDrag({ from: index, to: index });
			},
			onPointerUp(event: PointerEvent<HTMLButtonElement>) {
				if (pointer.current?.id !== event.pointerId) return;
				const to = drag ? destination(index, event.clientY) : index;
				cancel();
				if (to !== index) move(index, to);
			},
			onLostPointerCapture: cancel,
			onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
				if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
				event.preventDefault();
				if (!pointer.current) move(index, index + (event.key === "ArrowUp" ? -1 : 1));
			},
		};
	}

	function marker(index: number) {
		if (!drag) return;
		if (index === drag.from) return "moving";
		if (index === drag.to) return drag.to > drag.from ? "after" : "before";
	}

	return { list, handle, marker };
}
