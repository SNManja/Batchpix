import { useEffect, useRef, useState, type RefObject } from "react";
import { capabilities } from "../../compatibility";
import { pickFolder, type FolderOptions } from "../../storage/LocalFolder";
import "./SourceButton.css";

export type SourceControls = {
	folderMode: boolean;
	folder: FolderOptions | null;
	switchSource(options: FolderOptions | null): Promise<void>;
	refreshFolder(): Promise<void>;
	setConflictPolicy(policy: FolderOptions["conflicts"]): void;
};

type Props = SourceControls & {
	busy: boolean;
	hasImages: boolean;
	upload(): void;
	clear(): void;
	buttonRef: RefObject<HTMLButtonElement | null>;
};

type Action = "folder" | "upload" | "clear";

export function SourceButton(props: Props) {
	const { folderMode, folder, busy, upload, buttonRef, hasImages } = props;
	const [menu, setMenu] = useState(false);
	const [action, setAction] = useState<Action | null>(null);
	const root = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!menu) return;
		function outside(event: PointerEvent) {
			if (!root.current?.contains(event.target as Node)) setMenu(false);
		}
		document.addEventListener("pointerdown", outside);
		return () => document.removeEventListener("pointerdown", outside);
	}, [menu]);

	return (
		<>
			<button
				className="btn btn-secondary"
				disabled={busy}
				onClick={() => (folderMode ? setAction("clear") : props.clear())}
			>
				Clear
			</button>
			<div
				className="source-switch"
				ref={root}
				onKeyDown={(e) => {
					if (e.key === "Escape") setMenu(false);
				}}
				onBlur={(e) => {
					if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
				}}
			>
				<button
					className="btn btn-secondary"
					ref={buttonRef}
					disabled={busy}
					onClick={() => {
						setMenu(false);
						if (folderMode) setAction("folder");
						else upload();
					}}
				>
					{folderMode ? "Local folder" : "Upload"}
				</button>
				<button
					className="btn btn-secondary source-arrow"
					aria-label="Image source"
					aria-expanded={menu}
					disabled={busy}
					onClick={() => setMenu(!menu)}
				>
					▾
				</button>
				{menu && (
					<div className="source-options">
						<button
							disabled={busy}
							aria-pressed={!folderMode}
							onClick={() => {
								setMenu(false);
								if (!folderMode) upload();
								else if (hasImages || folder) setAction("upload");
								else void props.switchSource(null);
							}}
						>
							Upload files
						</button>
						<button
							disabled={busy || !capabilities.folderExport}
							aria-pressed={folderMode}
							onClick={() => {
								setMenu(false);
								setAction("folder");
							}}
						>
							Local folder
							{!capabilities.folderExport && <small>Unavailable in this browser</small>}
						</button>
					</div>
				)}
			</div>
			{action && <SourceDialog {...props} action={action} close={() => setAction(null)} />}
		</>
	);
}

function SourceDialog({
	action,
	close,
	folder,
	hasImages,
	switchSource,
	setConflictPolicy,
	clear,
	busy,
}: Props & { action: Action; close(): void }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [input, setInput] = useState(folder?.input);
	const [output, setOutput] = useState(folder?.output);
	const [recursive, setRecursive] = useState(folder?.recursive ?? false);
	const [conflicts, setConflicts] = useState<FolderOptions["conflicts"]>(folder?.conflicts ?? "ask");
	const [error, setError] = useState("");
	const [pending, setPending] = useState(false);
	const setup = action === "folder";
	const sameBatch =
		setup &&
		folder &&
		input === folder.input &&
		output === folder.output &&
		recursive === folder.recursive;
	useEffect(() => {
		const el = dialog.current!;
		el.showModal();
		return () => el.close();
	}, []);
	async function browse(kind: "input" | "output") {
		setError("");
		try {
			const dir = await pickFolder(kind);
			if (kind === "input") setInput(dir);
			else setOutput(dir);
		} catch (e) {
			if (!(e instanceof DOMException && e.name === "AbortError")) setError(String(e));
		}
	}
	async function confirm() {
		setError("");
		setPending(true);
		try {
			if (action === "clear") clear();
			else if (sameBatch) setConflictPolicy(conflicts);
			else if (setup && input && output) await switchSource({ input, output, recursive, conflicts });
			else if (action === "upload") await switchSource(null);
			close();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			setPending(false);
		}
	}
	return (
		<dialog
			ref={dialog}
			className="download-dialog source-dialog"
			aria-labelledby="source-title"
			onCancel={(event) => {
				event.preventDefault();
				if (!pending) close();
			}}
		>
			<header>
				<h2 id="source-title">
					{setup
						? "Local folder"
						: action === "clear"
							? "Disconnect folders?"
							: "Switch to Upload files?"}
				</h2>
				<button disabled={pending} aria-label="Close" onClick={close}>
					×
				</button>
			</header>
			{setup && (
				<>
					{(["input", "output"] as const).map((kind) => {
						const label = kind === "input" ? "Input folder" : "Output folder";
						const dir = kind === "input" ? input : output;
						return (
							<div className="source-field" key={kind}>
								<span>{label}</span>
								<button
									className="btn"
									disabled={pending}
									aria-label={label}
									onClick={() => browse(kind)}
								>
									<span title={dir?.name}>{dir?.name ?? "Select a folder…"}</span> Browse
								</button>
							</div>
						);
					})}
					<label>
						<input
							type="checkbox"
							disabled={pending}
							checked={recursive}
							onChange={(e) => setRecursive(e.target.checked)}
						/>{" "}
						Include subfolders
					</label>
					<label className="source-field">
						Existing files
						<select
							disabled={pending}
							value={conflicts}
							onChange={(e) => setConflicts(e.target.value as FolderOptions["conflicts"])}
						>
							<option value="ask">Ask before overwriting</option>
							<option value="overwrite">Overwrite output</option>
							<option value="rename">Keep both (numbered copies)</option>
						</select>
					</label>
					<p>
						Preview and Live Preview are temporary. Process and Auto Process write directly to the output folder.{" "}
						{conflicts === "overwrite"
							? "Each run replaces matching files, including files already in this folder."
							: conflicts === "rename"
								? "Each run keeps existing files and adds a number to conflicting names."
								: "You’ll be asked before replacing existing files."}
						{recursive ? " Subfolders are combined into one output folder." : ""}
					</p>
				</>
			)}
			{!sameBatch && (hasImages || !setup) && (
				<p className="source-warning">
					This clears the current batch and previews. Your pipeline and original images will stay intact.
				</p>
			)}
			{error && <p role="alert">{error}</p>}
			<footer>
				<button className="btn btn-secondary" disabled={pending} onClick={close}>
					Cancel
				</button>
				<button
					className="btn btn-primary"
					disabled={busy || pending || (setup && (!input || !output))}
					onClick={confirm}
				>
					{pending ? "Opening…" : setup ? "Confirm" : action === "clear" ? "Disconnect" : "Switch mode"}
				</button>
			</footer>
		</dialog>
	);
}
