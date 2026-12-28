import { features, isDemo } from "../../config";
import { FeatureButton, DemoHint } from "../ui/FeatureButton";
import { startGoogleLogin } from "../../api/auth";
import "./header.css";
import type { AuthStatus, User } from "../../types";
type HeaderProps = {
	authStatus: AuthStatus;
	user: User | null;
	onLogout: () => void;
	onOpenPresets: () => void;
};

export function Header({
	authStatus,
	user,
	onLogout,
	onOpenPresets,
}: HeaderProps) {
	function handleAuthClick() {
		if (authStatus === "authenticated") {
			onLogout();
			return;
		}

		if (authStatus === "unauthenticated") {
			startGoogleLogin();
		}
	}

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
				{authStatus === "authenticated" && (
					<span className="header-user" title={displayName}>
						{displayName}
					</span>
				)}

				<FeatureButton
					available={features.authentication}
					explanation="Sign in to the full version of Batchpix to access your account."
					className="btn header-tool header-auth"
					aria-label={authStatus === "authenticated" ? "Logout" : undefined}
					title={authStatus === "authenticated" ? "Logout" : undefined}
					onClick={handleAuthClick}
					disabled={authStatus === "loading"}
				>
					{features.authentication && (
						<svg viewBox="0 0 20 20" aria-hidden="true">
							<path d="M9 3H3v14h6" />
							<path d={authStatus === "authenticated"
								? "M7 10h11m-4-4 4 4-4 4"
								: "M18 10H7m4-4-4 4 4 4"} />
						</svg>
					)}
					{authStatus === "loading"
						? "Loading..."
						: authStatus === "authenticated"
							? <span className="logout-label">Logout</span>
							: "Login"}
				</FeatureButton>
			</div>
		</header>
	);
}
