import type { useToast } from "../../hooks/useToast";
import "./Toast.css";

type ToastStackProps = Pick<ReturnType<typeof useToast>, "toasts" | "dismiss">;

export function ToastStack({ toasts, dismiss }: ToastStackProps) {
	return (
		<div className="toast-stack" aria-live="polite" aria-relevant="additions">
			{toasts.map(({ id, type, title, message }) => (
				<div
					key={id}
					className="toast"
					data-type={type}
					onAnimationEnd={(event) => {
						if (event.target === event.currentTarget) dismiss(id);
					}}
				>
					<svg className="toast-icon" viewBox="0 0 24 24" aria-hidden="true">
						<circle cx="12" cy="12" r="9" />
						{type === "success" ? (
							<path d="m8 12 3 3 5-6" />
						) : type === "info" ? (
							<path d="M12 11v5M12 8h.01" />
						) : (
							<path d="M12 8v5M12 16h.01" />
						)}
					</svg>
					<div className="toast-copy">
						<strong>{title}</strong>
						<div>{message}</div>
					</div>
					<button
						type="button"
						className="toast-close"
						aria-label={`Dismiss: ${title}`}
						onClick={() => dismiss(id)}
					>
						<svg viewBox="0 0 16 16" aria-hidden="true">
							<path d="m4 4 8 8M12 4l-8 8" />
						</svg>
					</button>
				</div>
			))}
		</div>
	);
}
