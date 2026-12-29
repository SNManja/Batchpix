import { useEffect, useRef, useState } from "react";
import type { CollisionChoice } from "../../storage/LocalFolder";
import "./ConflictDialog.css";

type Props = {
	path: string;
	decide(choice: CollisionChoice, applyAll: boolean): void;
	cancel(): void;
};

export function OutputConflictDialog({ path, decide, cancel }: Props) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [all, setAll] = useState(false);
	useEffect(() => {
		const node = dialog.current!;
		node.showModal();
		return () => node.close();
	}, []);
	return (
		<dialog
			ref={dialog}
			className="conflict-dialog"
			aria-labelledby="output-conflict"
			onCancel={(event) => {
				event.preventDefault();
				cancel();
			}}
		>
			<div className="conflict-heading">
				<h2 id="output-conflict">Replace existing file?</h2>
			</div>
			<p>
				<strong>{path}</strong> already exists in the output folder.
			</p>
			<p className="conflict-warning">Replace overwrites this file. Keep both saves a numbered copy.</p>
			<label>
				<input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
				Apply to remaining conflicts in this run
			</label>
			<div className="conflict-actions">
				<button className="btn btn-secondary" onClick={cancel}>
					Cancel run
				</button>
				<button className="btn btn-white" onClick={() => decide("rename", all)}>
					Keep both
				</button>
				<button className="btn replace" onClick={() => decide("overwrite", all)}>
					Replace
				</button>
			</div>
		</dialog>
	);
}
