import { useEffect, useRef } from "react";
import { PresetMark } from "./PresetMark";
import type { PresetListItem } from "./PresetModal";

type Props = {
	preset: PresetListItem;
	deleting: boolean;
	onCancel: () => void;
	onConfirm: () => void;
};

export function DeletePresetDialog({ preset, deleting, onCancel, onConfirm }: Props) {
	const ref = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const dialog = ref.current!;
		dialog.showModal();
		return () => dialog.close();
	}, []);

	return (
		<dialog
			ref={ref}
			className="preset-delete"
			aria-labelledby="preset-delete-title"
			aria-describedby="preset-delete-description"
			aria-busy={deleting}
			onKeyDown={(event) => {
				// Escape belongs to the confirmation while the library is open.
				if (event.key === "Escape") event.stopPropagation();
			}}
			onCancel={(event) => {
				event.preventDefault();
				if (!deleting) onCancel();
			}}
		>
			<h3 id="preset-delete-title">Delete preset?</h3>
			<div className="preset-delete__item">
				<PresetMark id={preset.id} />
				<strong>{preset.name}</strong>
			</div>
			<p id="preset-delete-description">
				This will permanently remove the preset from My presets and Community.
				Your current pipeline will stay in the editor.
			</p>
			<div className="preset-delete__actions">
				<button type="button" className="btn" disabled={deleting} onClick={onCancel}>
					Cancel
				</button>
				<button type="button" className="btn preset-delete__confirm" disabled={deleting} onClick={onConfirm}>
					{deleting ? "Deleting…" : "Delete preset"}
				</button>
			</div>
		</dialog>
	);
}
