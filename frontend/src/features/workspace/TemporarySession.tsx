import { useRef, useState } from "react";
import { useWorkspaceOwnership } from "./WorkspaceCoordinator";

export type EnableAutosave = (choice: "restore" | "keep") => Promise<void>;

export function TemporarySession({ busy, enable }: { busy: boolean; enable: EnableAutosave }) {
	const owner = useWorkspaceOwnership();
	const dialog = useRef<HTMLDialogElement>(null);
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);
	if (owner) return null;

	async function choose(choice: "restore" | "keep") {
		setPending(true);
		setFailed(false);
		try {
			await enable(choice);
		} catch {
			setFailed(true);
		} finally {
			setPending(false);
		}
	}

	return (
		<>
			<div className="temporary-session">
				<span role="status">Temporary session</span>
				<button className="btn btn-secondary" disabled={busy} onClick={() => dialog.current?.showModal()}>
					Enable autosave
				</button>
			</div>
			<dialog ref={dialog} className="download-dialog source-dialog" aria-labelledby="autosave-title"
				onCancel={event => { if (pending) event.preventDefault(); }}>
				<header><h2 id="autosave-title">Enable autosave here?</h2></header>
				<p>Any other tab will keep its open files and stop autosaving. Local folder writes are unaffected.</p>
				<p><strong>Restore saved workspace</strong> replaces this tab’s batch and pipeline. Unsaved results in this tab will be lost.</p>
				<p><strong>Save this session</strong> replaces the saved batch and pipeline with this tab’s work.</p>
				{failed && <p role="alert">Could not enable autosave. Check the other tab and try again.</p>}
				<footer>
					<button className="btn btn-secondary" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
					<button className="btn btn-secondary" disabled={pending} onClick={() => choose("restore")}>Restore saved workspace</button>
					<button className="btn btn-white" disabled={pending} onClick={() => choose("keep")}>Save this session</button>
				</footer>
			</dialog>
		</>
	);
}
