import { Avatar } from "../../features/avatars/Avatar";
import { features, isDemo } from "../../config";
import { FeatureButton, DemoHint } from "../ui/FeatureButton";
import { startGoogleLogin } from "../../api/auth";
import "./header.css";
import type { AuthStatus, User } from "../../types";
type HeaderProps = {
	authStatus: AuthStatus;
	user: User | null;
	onLogout: () => void;
	onEditAvatar: () => void;
	onChangeUsername: () => void;
	onOpenPresets: () => void;
};

export function Header({
	authStatus,
	user,
	onLogout,
	onEditAvatar,
	onChangeUsername,
	onOpenPresets,
}: HeaderProps) {
	const displayName = user?.username || user?.email || "User";

	return (
		<header className="app-header">
			<h1 className="app-title" aria-label="Batchpix">
				<img src={import.meta.env.BASE_URL + "batchpix-logo.svg"} width="36" height="36" alt="" />
				<span className="brand-name">Batchpix</span>
				{isDemo && (
					<DemoHint className="demo-badge" message="Images are processed in your browser. Account and community features are available in the full version of Batchpix.">
						DEMO
					</DemoHint>
				)}
			</h1>

			<div className="header-actions">
				<button className="btn header-tool" onClick={onOpenPresets} aria-haspopup="dialog">
					<svg viewBox="0 0 20 20" aria-hidden="true">
						<path d="m2 6 8-4 8 4-8 4zM2 10l8 4 8-4M2 14l8 4 8-4" />
					</svg>
					Presets
				</button>
				<span className="header-divider" aria-hidden="true" />
				{authStatus === "authenticated" ? (
					<>
						<button type="button" className="btn header-tool account-trigger"
							popoverTarget="account-panel" aria-label={`Account: ${displayName}`}>
							<Avatar src={user?.avatarUrl} />
							<span className="header-user">{displayName}</span>
							<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" /></svg>
						</button>
						<div id="account-panel" popover="auto">
							<Avatar src={user?.avatarUrl} size={36} />
							<strong>{displayName}</strong>
							{user?.email && user.email !== displayName && <span>{user.email}</span>}
							<button type="button" className="btn header-tool" popoverTarget="account-panel"
								popoverTargetAction="hide" onClick={onEditAvatar}>
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<path d="M3 5h14v12H3zM7 9h1m4 0h1m-6 4h6M10 5V2" />
								</svg>
								Edit avatar
							</button>
							<button type="button" className="btn header-tool" popoverTarget="account-panel"
								popoverTargetAction="hide" onClick={onChangeUsername}>
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<path d="M3 13 14 2l4 4L7 17l-5 1zM11 5l4 4" />
								</svg>
								Change username
							</button>
							<button type="button" className="btn header-tool" popoverTarget="account-panel"
								popoverTargetAction="hide" onClick={onLogout}>
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<path d="M9 3H3v14h6M7 10h11m-4-4 4 4-4 4" />
								</svg>
								Logout
							</button>
						</div>
					</>
				) : (
					<FeatureButton
						available={features.authentication}
						explanation="Sign in to the full version of Batchpix to access your account."
						className="btn header-tool header-auth"
						onClick={startGoogleLogin}
						disabled={authStatus === "loading"}
					>
						{features.authentication && (
							<svg viewBox="0 0 20 20" aria-hidden="true">
								<path d="M9 3H3v14h6M18 10H7m4-4-4 4 4 4" />
							</svg>
						)}
						{authStatus === "loading" ? "Loading..." : "Login"}
					</FeatureButton>
				)}
			</div>
		</header>
	);
}
