import { capabilities } from "../../compatibility";
import { useRef, useState } from "react";
import "./DownloadButton.css";

type Props = {
	disabled: boolean;
	onZip: () => Promise<void>;
};

export function DownloadButton({ disabled, onZip }: Props) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [zipSupported, setZipSupported] = useState(capabilities.zipExport);

	function open() {
		setZipSupported(capabilities.zipExport);
		dialog.current?.showModal();
	}

	return (
		<>
			<button className="btn btn-secondary" disabled={disabled} onClick={open} aria-haspopup="dialog">
				Download
			</button>
			<dialog ref={dialog} className="download-dialog" aria-labelledby="download-title">
				<header>
					<h2 id="download-title">Download results</h2>
					<button aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
				</header>
				<button
					className="download-option"
					data-unsupported={!zipSupported || undefined}
					disabled={!zipSupported || disabled}
					aria-label=".zip"
					aria-describedby="zip-description"
					onClick={() => {
						dialog.current?.close();
						void onZip();
					}}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M5 3h10l4 4v14H5z M15 3v5h4 M10 3v9" />
						<path d="M8 6h2m0 2h2m-4 2h2m-1 3h3v3H9z" />
					</svg>
					<span>.zip<small id="zip-description">
						{zipSupported ? "Save all results in one archive" : "This browser doesn’t support ZIP export"}
					</small></span>
				</button>
				<button className="download-option" disabled>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z M2 10h20" />
					</svg>
					<span>Folder<small>Coming soon</small></span>
				</button>
			</dialog>
		</>
	);
}
