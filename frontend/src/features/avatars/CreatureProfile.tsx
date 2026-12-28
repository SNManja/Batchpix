import { useEffect, useRef, useState, type ReactNode } from "react";
import {
	AvatarEditor,
	Portrait,
	randomAvatar,
	decodeAvatar,
	encodeAvatar,
	type Avatar,
} from "@batchpix/pixel-creatures";
import { loadAvatar, saveAvatar, type AvatarConfig } from "./avatars";
import "./avatar.css";

const recentKey = "batchpix.avatar.recentColors";
function loadRecent(): string[] {
	try {
		const saved: unknown = JSON.parse(localStorage.getItem(recentKey) ?? "[]");
		if (Array.isArray(saved))
			return saved.filter((c) => typeof c === "string" && /^#[a-f0-9]{6}$/i.test(c)).slice(0, 8);
	} catch {
		/* Storage may be disabled. */
	}
	return [];
}

function Editor({
	initial,
	onSave,
	saving = false,
	saveLabel,
}: {
	initial: Avatar;
	onSave: (v: Avatar) => void;
	saving?: boolean;
	saveLabel?: string;
}) {
	const [recent, setRecent] = useState(loadRecent);
	function remember(list: string[]) {
		setRecent(list);
		try {
			localStorage.setItem(recentKey, JSON.stringify(list));
		} catch {
			/* In memory only. */
		}
	}
	return (
		<div inert={saving}>
			<AvatarEditor
				initial={initial}
				recent={recent}
				onRecent={remember}
				onSave={onSave}
				disabled={saving}
				saveLabel={saveLabel}
			/>
		</div>
	);
}

function EditorDialog({
	children,
	close,
	saving = false,
}: {
	children: ReactNode;
	close: () => void;
	saving?: boolean;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const dialog = ref.current!;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	return (
		<dialog
			className="avatar-dialog"
			aria-label="Edit avatar"
			ref={ref}
			onCancel={(event) => {
				if (saving) event.preventDefault();
				else close();
			}}
		>
			<header>
				<strong>Edit avatar</strong>
				<button className="btn" disabled={saving} onClick={close}>
					Cancel
				</button>
			</header>
			{children}
		</dialog>
	);
}

export function OnboardingAvatar({ onChange }: { onChange: (config: AvatarConfig) => void }) {
	const [value, setValue] = useState(randomAvatar);
	const [editing, setEditing] = useState(false);
	useEffect(() => onChange(encodeAvatar(value)), [onChange, value]);
	return (
		<div className="onboarding-avatar">
			<Portrait value={value} />
			<div>
				<button type="button" className="btn" onClick={() => setValue(randomAvatar())}>
					⚄ Shuffle
				</button>
				<button type="button" className="btn" onClick={() => setEditing(true)}>
					Customize
				</button>
			</div>
			{editing && (
				<EditorDialog close={() => setEditing(false)}>
					<Editor
						initial={value}
						onSave={(next) => {
							setValue(next);
							setEditing(false);
						}}
						saveLabel="Done"
					/>
				</EditorDialog>
			)}
		</div>
	);
}

export function ProfileEditor({ onSave, close }: { onSave: (url: string) => void; close: () => void }) {
	const [value, setValue] = useState<Avatar | null>(null);
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	useEffect(() => {
		const controller = new AbortController();
		loadAvatar(controller.signal)
			.then((config) => {
				const initial = config === null ? randomAvatar() : decodeAvatar(config);
				if (!initial) throw new Error("Unsupported avatar");
				setValue(initial);
			})
			.catch(() => {
				if (!controller.signal.aborted) setError("Could not load your avatar. Close and try again.");
			});
		return () => controller.abort();
	}, []);
	async function save(next: Avatar) {
		setSaving(true);
		setError("");
		try {
			onSave(await saveAvatar(encodeAvatar(next)));
		} catch {
			setSaving(false);
			setError("Could not save your avatar. Please try again.");
		}
	}
	return (
		<EditorDialog close={close} saving={saving}>
			{error && <p role="alert">{error}</p>}
			{value ? (
				<Editor
					initial={value}
					onSave={save}
					saving={saving}
					saveLabel={saving ? "Saving…" : "Save avatar"}
				/>
			) : (
				!error && <p>Loading…</p>
			)}
		</EditorDialog>
	);
}
