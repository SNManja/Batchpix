import type { ShowToast } from "../../../hooks/useToast";
import { useEffect, useRef, useState } from "react";
import { fetchPresetPipeline } from "../../../api/presets";
import type { PresetListItem } from "./PresetModal";
import { PresetMark } from "./PresetMark";
import "./PresetModal.css";

type Action = "apply" | "copy";

type PresetCardProps = {
	preset: PresetListItem;
	showToast: ShowToast;
	onDelete?: (preset: PresetListItem) => void;
	onApply: (presetJson: string) => void;
};

export function PresetCard({ preset, onApply, onDelete, showToast }: PresetCardProps) {
	const cachedJsonRef = useRef<string | null>(null);
	const [pending, setPending] = useState<Action | null>(null);
	const [completed, setCompleted] = useState<Action | null>(null);
	const resetTimer = useRef<number | undefined>(undefined);

	useEffect(() => () => window.clearTimeout(resetTimer.current), []);

	async function handleAction(action: Action) {
		if (pending) return;
		setPending(action);
		const copy = action === "copy";
		let json = preset.localJson ?? cachedJsonRef.current;
		try {
			if (!json) {
				const pipeline = await fetchPresetPipeline(preset.id);
				json = JSON.stringify(pipeline, null, 2);
				cachedJsonRef.current = json;
			}
			if (copy) await navigator.clipboard.writeText(json);
			else onApply(json);

			window.clearTimeout(resetTimer.current);
			setCompleted(action);
			resetTimer.current = window.setTimeout(() => setCompleted(null), 1600);
			showToast({
				type: "success",
				title: copy ? "Pipeline copied" : "Pipeline applied",
				message: preset.name,
			});
		} catch {
			setCompleted(null);
			showToast({
				type: "error",
				title: !json
					? "Couldn’t load preset"
					: copy ? "Couldn’t copy pipeline" : "Couldn’t apply pipeline",
				message: !json ? `Try loading ${preset.name} again.` : copy
					? "Check clipboard permissions and try again."
					: "The editor is unavailable. Try again.",
			});
		} finally {
			setPending(null);
		}
	}

	return (
		<article className="preset-card" aria-busy={pending !== null}>
			<PresetMark id={preset.id} className="preset-card__mark" />
			<div className="preset-card__info">
				<h3 className="preset-card__name">{preset.name}</h3>
				{preset.description && (
					<p className="preset-card__description">{preset.description}</p>
				)}
				<p className="preset-card__meta">By {preset.creator_name || "Unknown creator"}</p>
			</div>
			<div className="preset-card__actions">
				{(["copy", "apply"] as const).map((action) => (
					<button
						key={action}
						type="button"
						className={action === "copy" ? "btn btn-secondary" : "btn btn-primary"}
						aria-disabled={pending !== null}
						aria-busy={pending === action}
						onClick={() => handleAction(action)}
					>
						{action === "apply" && "Apply"}
						<ActionIcon action={action} completed={completed === action} />
						{action === "copy" && "Copy JSON"}
					</button>
				))}
				{onDelete && (
					<button
						type="button"
						className="btn preset-card__delete"
						aria-label={`Delete ${preset.name}`}
						title="Delete preset"
						disabled={pending !== null}
						onClick={() => onDelete(preset)}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7" />
						</svg>
					</button>
				)}
			</div>
		</article>
	);
}

function ActionIcon({ action, completed }: { action: Action; completed: boolean }) {
	return (
		<svg viewBox="0 0 20 20" aria-hidden="true">
			{completed ? (
				<path className="preset-card__check" d="m3.5 10 4.5 4.5 8.5-9" />
			) : action === "copy" ? (
				<>
					<rect x="7" y="7" width="10" height="10" rx="2" />
					<path d="M12 4V3.5A1.5 1.5 0 0 0 10.5 2.5h-6a2 2 0 0 0-2 2v6A1.5 1.5 0 0 0 4 12" />
				</>
			) : (
				<path d="M3 10h13m-5-5 5 5-5 5" />
			)}
			<path className="preset-card__progress" d="M17 10a7 7 0 1 1-7-7" />
		</svg>
	);
}
