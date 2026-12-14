import type { ShowToast } from "../../../hooks/useToast";
import { useRef, useState } from "react";
import { fetchPresetPipeline } from "../../../api/presets";
import type { PresetListItem } from "./PresetModal";
import { PresetMark } from "./PresetMark";
import "./PresetModal.css";

type PresetCardProps = {
	preset: PresetListItem;
	showToast: ShowToast;
	onApply: (presetJson: string) => void;
};

export function PresetCard({ preset, onApply, showToast }: PresetCardProps) {
	const cachedJsonRef = useRef<string | null>(null);
	const [pending, setPending] = useState<"apply" | "copy" | null>(null);

	async function handleAction(action: "apply" | "copy") {
		if (pending) return;
		setPending(action);
		const copy = action === "copy";
		let json = cachedJsonRef.current;
		try {
			if (!json) {
				const pipeline = await fetchPresetPipeline(preset.id);
				json = JSON.stringify(pipeline, null, 2);
				cachedJsonRef.current = json;
			}
			if (copy) await navigator.clipboard.writeText(json);
			else onApply(json);

			showToast({
				type: "success",
				title: copy ? "Pipeline copied" : "Pipeline applied",
				message: preset.name,
			});
		} catch {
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
				<button type="button" className="btn btn-secondary"
					disabled={!!pending} onClick={() => handleAction("copy")}>
					<svg viewBox="0 0 20 20" aria-hidden="true">
						<rect x="7" y="7" width="10" height="10" rx="2" />
						<path d="M12 4V3.5A1.5 1.5 0 0 0 10.5 2.5h-6a2 2 0 0 0-2 2v6A1.5 1.5 0 0 0 4 12" />
					</svg>
					{pending === "copy" ? "Copying…" : "Copy JSON"}
				</button>
				<button type="button" className="btn btn-primary"
					disabled={!!pending} onClick={() => handleAction("apply")}>
					{pending === "apply" ? "Applying…" : "Apply"}
					<svg viewBox="0 0 20 20" aria-hidden="true">
						<path d="M3 10h13m-5-5 5 5-5 5" />
					</svg>
				</button>
			</div>
		</article>
	);
}
