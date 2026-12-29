import { OnboardingAvatar, type AvatarConfig } from "../../features/avatars/avatars";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { completeOnboarding, updateUsername } from "../../api/user";
import type { User } from "../../types";
import "./UsernameOnboarding.css";

type Props = {
	user: User;
	onUsernameSaved: (user: User) => void;
	onCancel: () => void;
};

export function UsernameOnboarding({ user, onUsernameSaved, onCancel }: Props) {
	const [avatar, setAvatar] = useState<AvatarConfig>();
	const dialog = useRef<HTMLDialogElement>(null);
	const [username, setUsername] = useState(user.username ?? "");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);
	const [availableAt, setAvailableAt] = useState(() => {
		const date = new Date(user.username_available_at ?? 0);
		return date.getTime() > Date.now() ? date : null;
	});
	const normalized = username.trim().toLowerCase();

	useEffect(() => {
		const modal = dialog.current!;
		modal.showModal();
		return () => modal.close();
	}, []);

	useEffect(() => {
		if (!availableAt) return;
		// A 30-day wait exceeds the maximum delay of a single browser timer.
		const timer = window.setInterval(() => {
			if (Date.now() >= availableAt.getTime()) setAvailableAt(null);
		}, 1000);
		return () => clearInterval(timer);
	}, [availableAt]);

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (saving || availableAt || normalized === user.username) return;
		if (!/^[a-z0-9_]{3,30}$/.test(normalized)) {
			setError("Use 3–30 letters, numbers or underscores.");
			return;
		}
		setSaving(true);
		setError("");
		try {
			if (user.username) {
				onUsernameSaved(await updateUsername(normalized));
			} else if (avatar) {
				onUsernameSaved(await completeOnboarding(normalized, avatar));
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save username.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<dialog
			ref={dialog}
			className="username-onboarding-modal"
			aria-labelledby="username-title"
			onCancel={(event) => {
				if (!user.username || saving) event.preventDefault();
				else onCancel();
			}}
		>
			<div className="username-onboarding-modal__header">
				<h3 id="username-title" className="username-onboarding-modal__title">
					{user.username ? "Change username" : "Set your username"}
				</h3>
			</div>
			{!user.username && <Suspense fallback={<p>Loading avatar…</p>}>
				<OnboardingAvatar onChange={setAvatar}/>
			</Suspense>}
			<form className="username-onboarding-modal__form" onSubmit={submit}>
				<div className="username-onboarding-modal__requirements" id="username-info">
					{availableAt
						? "You can change your username on " + availableAt.toLocaleString()
						: "Choose a unique name with 3–30 letters, numbers or underscores. Names are saved in lowercase. After saving, you’ll need to wait 30 days to change it again."}
				</div>
				<label
					className="username-onboarding-modal__label username-onboarding-modal__field"
					htmlFor="username"
				>
					Username
				</label>
				<input
					id="username"
					className="username-onboarding-modal__input"
					autoComplete="username"
					aria-describedby="username-info"
					value={username}
					autoFocus
					required
					maxLength={30}
					disabled={saving || !!availableAt}
					onChange={(e) => setUsername(e.target.value)}
				/>
				{error && (
					<p role="alert" className="username-onboarding-modal__error">
						{error}
					</p>
				)}
				<div className="username-onboarding-modal__actions">
					{user.username && (
						<button type="button" className="btn" disabled={saving} onClick={onCancel}>
							{availableAt ? "Close" : "Cancel"}
						</button>
					)}
					{!availableAt && (
						<button
							className="username-onboarding-modal__submit"
							disabled={saving || (!user.username && !avatar) || !normalized || normalized === user.username}
						>
							{saving ? "Saving…" : "Save"}
						</button>
					)}
				</div>
			</form>
		</dialog>
	);
}
