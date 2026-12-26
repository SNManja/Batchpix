import { useEffect, useRef, useState } from "react";
import type { ExportPrompt } from "../../hooks/useExport";
import type { Decision } from "../../export/folderPlan";
import "./ConflictDialog.css";

function metadata(file: { size: number; lastModified: number }) {
	return file.size.toLocaleString() + " bytes · " + new Date(file.lastModified).toLocaleString();
}

type Props = { prompt: ExportPrompt; onClose: () => void; onRetry: () => void };

export function ConflictDialog({ prompt, onClose, onRetry }: Props) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [choices, setChoices] = useState<Decision[] | null>(null);
	const [applyAll, setApplyAll] = useState(false);
	useEffect(() => {
		const node = dialog.current!;
		node.showModal();
		return () => node.close();
	}, []);

	function cancel() {
		if (prompt.type === "conflicts") prompt.finish(null);
		else onClose();
	}

	const review = prompt.type === "conflicts" ? prompt.review : null;
	const conflicts = review?.conflicts ?? [];
	const current = choices && conflicts[choices.length];
	const remaining = conflicts.length - (choices?.length ?? 0);
	function decide(action: Decision) {
		if (prompt.type !== "conflicts") return;
		if (choices && remaining > 1 && !applyAll) setChoices([...choices, action]);
		else prompt.finish([...(choices ?? []), ...Array<Decision>(remaining).fill(action)]);
	}

	return (
		<dialog ref={dialog} className="conflict-dialog" aria-labelledby="conflict-title"
			onCancel={event => { event.preventDefault(); cancel(); }}>
			<div className="conflict-heading">
				<h2 id="conflict-title">{!review ? "Choose another folder" : !conflicts.length ? "Folder changed" : current ? "File already exists" : "File conflicts"}</h2>
				<button aria-label="Close" className="btn btn-secondary" onClick={cancel}>×</button>
			</div>
			{prompt.type === "blocked" && <p>{prompt.message} No files were written.</p>}
			{review && <div aria-live="polite">
				{review.changed && <p className="conflict-warning">The folder changed. Review the destinations again.</p>}
				{!conflicts.length ? <p>All {review.total} files will be created in <strong>{review.folder}</strong>.</p> : current && choices ? <>
					<p>{review.folder} · Conflict {choices.length + 1} of {conflicts.length}</p>
					<strong>{current.path}</strong>
					<dl>
						<dt>Existing</dt><dd>{metadata(current.existing)}</dd>
						<dt>New</dt><dd>{metadata(current.incoming)}</dd>
						<dt>Keep both</dt><dd>{current.alternative}</dd>
					</dl>
					{remaining > 1 && <label>
						<input type="checkbox" checked={applyAll} onChange={e => setApplyAll(e.target.checked)} />
						Apply to all remaining conflicts
					</label>}
				</> : <>
					<p><strong>{conflicts.length} of {review.total}</strong> files already exist in <strong>{review.folder}</strong>.</p>
					<ul>{conflicts.map(c => <li key={c.path}>{c.path}</li>)}</ul>
				</>}
				{conflicts.length > 0 && <p className="conflict-warning">Replacing files overwrites their contents. Nothing is written until review is complete.</p>}
			</div>}
			<div className="conflict-actions">
				<button className="btn btn-secondary" onClick={cancel}>Cancel</button>
				{!review ? <button className="btn btn-white" onClick={onRetry}>Choose another folder</button>
					: !conflicts.length ? <button className="btn btn-white" onClick={() => decide("skip")}>Continue</button>
					: current ? <>
						<button className="btn btn-secondary" onClick={() => decide("skip")}>Skip</button>
						<button className="btn btn-white" onClick={() => decide("rename")}>Keep both</button>
						<button className="btn replace" onClick={() => decide("replace")}>Replace</button>
					</> : <>
						<button className="btn btn-secondary" onClick={() => decide("skip")}>Skip existing</button>
						<button className="btn btn-white" onClick={() => setChoices([])}>Ask for each file</button>
						<button className="btn replace" onClick={() => decide("replace")}>Replace all</button>
					</>}
			</div>
		</dialog>
	);
}
