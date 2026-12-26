import { features, isDemo } from "./config";
import { getFilterRegistry } from "./filterRegistry";
import { ToastStack } from "./components/ui/Toast";
import { useToast } from "./hooks/useToast";
import { useEffect, useRef, useState } from "react";
import { fetchMe, logout } from "./api/auth";
import { checkBackendHealth, checkDatabaseHealth } from "./api/health";
import "./App.css";
import WorkspaceDivider from "./components/WorkspaceDivider";
import ImagePanel from "./components/Images/ImagePanel";
import { ModalsHost } from "./components/Modals/ModalsHost";
import type { ActiveModal } from "./components/Modals/types";
import { UsernameOnboarding } from "./components/Onboarding/UsernameOnboarding";
import type { EditorHandle } from "./hooks/usePipelineEditor";
import PipelinePanel from "./components/Pipeline/PipelinePanel";
import { Header } from "./components/ui/header";
import { useEngineController } from "./hooks/useEngineController";
import type { AuthStatus, User } from "./types";
import type { EngineModule } from "./wasm";

function App({ engine }: { engine: EngineModule }) {
	const { showToast, ...stack } = useToast();
	const {
		busy,
		completed,
		exportTotal,
		cancelOperation,
		images,
		potentialNameConflict,
		engineStatus,
		engineError,
		handleUploadFiles,
		handleEngineStart,
		downloadOutputFolder,
		deleteImage,
		deleteAllImages,
	} = useEngineController(engine, showToast);

	const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
	const [activeModal, setActiveModal] = useState<ActiveModal>(null);
	const editorRef = useRef<EditorHandle | null>(null);

	const [authStatus, setAuthStatus] = useState<AuthStatus>(features.authentication ? "loading" : "unauthenticated");
	const [user, setUser] = useState<User | null>(null);
	const needsUsernameOnboarding =
		authStatus === "authenticated" && !user?.username;

	async function handleRemoveImage(id: string) {
		if (!(await deleteImage(id))) return false;
		if (selectedImageId === id) {
			const index = images.findIndex((image) => image.id === id);
			setSelectedImageId(images[index + 1]?.id ?? images[index - 1]?.id ?? null);
		}
		return true;
	}

	function handleUsernameSaved(username: string) {
		setUser((prev) => {
			if (!prev) return prev;
			return { ...prev, username };
		});
	}

	async function handleLogout() {
		try {
			await logout();
			setUser(null);
			setAuthStatus("unauthenticated");
		} catch (error) {
			console.error("Logout failed", error);
		}
	}

	useEffect(() => {
		if (!features.authentication) return;
		fetchMe()
			.then((me) => {
				setUser(me.user);
				setAuthStatus("authenticated");
			})
			.catch(() => {
				setUser(null);
				console.log("User not found, login failed");
				setAuthStatus("unauthenticated");
			});
	}, []);

	const handlePresetApply = (presetJson: string) => {
		if (!editorRef.current) throw new Error("Editor unavailable");
		editorRef.current.setValue(presetJson);
	};

	useEffect(() => {
		if (isDemo) return;
		(async () => {
			console.log(
				"Checking backend health: ",
				await checkBackendHealth(),
				"Checking database health: ",
				await checkDatabaseHealth(),
			);
		})();
	}, []);
	return (
		<div className="app-shell">
			<Header
				authStatus={authStatus}
				user={user}
				onLogout={handleLogout}
				onOpenPresets={() => setActiveModal({ type: "presets" })}
			/>
			<main className="workspace">
				<ImagePanel
					completed={completed}
					exportTotal={exportTotal}
					onCancel={cancelOperation}
					images={images}
					selectedImageId={selectedImageId}
					onSelectImage={setSelectedImageId}
					onRemoveImage={handleRemoveImage}
					busy={busy}
					engineStatus={engineStatus}
					downloadOutputFolder={downloadOutputFolder}
					onOpenClearModal={() =>
						setActiveModal({ type: "clear-images" })
					}
					onUploadFiles={handleUploadFiles}
				/>

				<WorkspaceDivider />
				<PipelinePanel
					onCancel={cancelOperation}
					potentialNameConflict={potentialNameConflict}
					engine={engine}
					showToast={showToast}
					handleEngineStart={handleEngineStart}
					busy={busy}
					engineStatus={engineStatus}
					engineError={engineError}
					editorRef={editorRef}
					onOpenHelp={() => setActiveModal({ type: "help", filters: getFilterRegistry(engine) })}
					onOpenPublish={() => setActiveModal({ type: "publish" })}
				/>
			</main>

			<ToastStack {...stack} />
			<ModalsHost
				engine={engine}
				showToast={showToast}
				activeModal={activeModal}
				onClose={() => setActiveModal(null)}
				onConfirmClearImages={async () => {
					if (await deleteAllImages()) setSelectedImageId(null);
					setActiveModal(null);
				}}
				onPresetApply={handlePresetApply}
				editorRef={editorRef}
			/>
			<UsernameOnboarding
				open={needsUsernameOnboarding}
				onUsernameSaved={handleUsernameSaved}
			/>
		</div>
	);
}

export default App;
