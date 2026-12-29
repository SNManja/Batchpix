import { useEffect, useRef } from "react";
import "./ClearModal.css";

export function RestoreSessionModal({ busy, onClose, onRestore }: {
	busy: boolean;
	onClose: () => void;
	onRestore: () => Promise<void>;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	return (
		<dialog
			ref={dialog}
			className="clean-modal restore-session-modal"
			aria-labelledby="restore-session-title"
			aria-describedby="restore-session-description"
			onCancel={event => {
				event.preventDefault();
				if (!busy) onClose();
			}}
		>
			<h3 id="restore-session-title" className="clean-modal__title">Restore previous session?</h3>
			<p id="restore-session-description" className="clean-modal__body">
				Batchpix needs permission to access the original files from your previous session.
			</p>
			<div className="clean-modal__actions">
				<button className="btn btn-secondary" disabled={busy} onClick={onClose}>Not now</button>
				<button className="btn btn-primary" disabled={busy} onClick={() => void onRestore()}>
					{busy ? "Restoring…" : "Restore session"}
				</button>
			</div>
		</dialog>
	);
}
