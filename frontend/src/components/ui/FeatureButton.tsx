import { useId, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";

type Props = ComponentProps<"button"> & { available: boolean; explanation: string };

export function FeatureButton({ available, explanation, ...props }: Props) {
	if (available) return <button {...props} />;
	return <DemoHint className={props.className} message={explanation} locked>{props.children}</DemoHint>;
}

export function DemoHint({ message, className, children, locked }: {
	message: string;
	className?: string;
	children: React.ReactNode;
	locked?: boolean;
}) {
	const id = useId();
	const [anchor, setAnchor] = useState<DOMRect | null>(null);
	const hide = () => setAnchor(null);
	return (
		<button
			type="button"
			className={className}
			aria-disabled={locked}
			aria-describedby={anchor ? id : undefined}
			onMouseEnter={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
			onFocus={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
			onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
			onMouseLeave={hide}
			onBlur={hide}
			onKeyDown={(e) => { if (e.key === "Escape") hide(); }}
		>
			{locked && <svg className="demo-lock" viewBox="0 0 16 16" aria-hidden="true">
				<rect x="3" y="7" width="10" height="8" rx="2" />
				<path d="M5 7V5a3 3 0 0 1 6 0v2" />
			</svg>}
			{children}
			{anchor && createPortal(
				<span id={id} role="tooltip" className="demo-tip" style={{
					left: Math.max(8, Math.min(anchor.left, window.innerWidth - 288)),
					...(anchor.bottom + 110 < window.innerHeight
						? { top: anchor.bottom + 8 }
						: { bottom: window.innerHeight - anchor.top + 8 }),
				}}>{message}</span>, document.body,
			)}
		</button>
	);
}
