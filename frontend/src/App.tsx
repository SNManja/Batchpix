import type { EnableAutosave } from "./features/workspace/TemporarySession";
import type { RestoredBatch } from "./features/workspace/restore";
import type { Workspace } from "./features/workspace/types";
import { useSourcePersistence } from "./features/workspace/useWorkspacePersistence";
import { RestoreSessionModal } from "./components/Modals/RestoreSessionModal";
import { OutputConflictDialog } from "./components/Modals/OutputConflictDialog";
import { ProfileEditor } from "./features/avatars/avatars";
import { features, isDemo } from "./config";
import { getFilterRegistry } from "./filterRegistry";
import { ToastStack } from "./components/ui/Toast";
import { useToast } from "./hooks/useToast";
import { Suspense, useEffect, useRef, useState } from "react";
import { logout } from "./api/auth";
import { fetchMe } from "./api/user";
import { checkBackendHealth, checkDatabaseHealth } from "./api/health";
import "./App.css";
import WorkspaceDivider from "./components/WorkspaceDivider";
import { PreviewEngine } from "./hooks/useImagePreview";
import ImagePanel from "./components/Images/ImagePanel";
import { ModalsHost } from "./components/Modals/ModalsHost";
import type { ActiveModal } from "./components/Modals/types";
import { UsernameOnboarding } from "./components/Onboarding/UsernameOnboarding";
import type { EditorHandle } from "./hooks/usePipelineEditor";
import PipelinePanel from "./components/Pipeline/PipelinePanel";
import { Header } from "./components/ui/header";
import { usePreviewController } from "./hooks/usePreviewController";
import { useEngineController } from "./hooks/useEngineController";
import type { AuthStatus, User } from "./types";
import { LengthContext, ReportOriginalSize, type Dimensions } from "./imageDimensions";
import type { EngineModule } from "./wasm";

function App({ engine, workspace, restored, enableAutosave }: { enableAutosave: EnableAutosave; restored: RestoredBatch; engine: EngineModule; workspace: Workspace }) {
	const { showToast, ...stack } = useToast();
	const {
		source, reconnect, switchSource, refreshFolder, setConflictPolicy, outputPrompt,
		busy,
		completed,
		download,
		cancelOperation,
		images,
		potentialNameConflict,
		engineStatus,
		engineError,
		handleUploadFiles,
		handleEngineStart,
		deleteImage,
		deleteAllImages,
	} = useEngineController(engine, showToast, workspace.source, restored);

	const [restoreModalOpen, setRestoreModalOpen] = useState(() => workspace.source.mode === "upload" && !!reconnect);
	const [selectedImageId, setSelectedImageId] = useState<string | null>(workspace.source.selectedImageId);
	if (images.length && !images.some(image => image.id === selectedImageId)) {
		setSelectedImageId(images[0].id);
	}
	const selected = images.find(image => image.id === selectedImageId) ?? images[0];
	const [dimensions, setDimensions] = useState<{ source: typeof selected.original; size: Dimensions }>();
	if (dimensions && dimensions.source !== selected?.original) setDimensions(undefined);
	const preview = usePreviewController(engine, selected, showToast);
	useSourcePersistence(source, images, selected?.id ?? selectedImageId, showToast, engineStatus === "processing");
	const [activeModal, setActiveModal] = useState<ActiveModal>(null);
	const editorRef = useRef<EditorHandle | null>(null);

	const [authStatus, setAuthStatus] = useState<AuthStatus>(features.authentication ? "loading" : "unauthenticated");
	const [user, setUser] = useState<User | null>(null);
	const [editingAvatar, setEditingAvatar] = useState(false);
	const [editingUsername, setEditingUsername] = useState(false);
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

	const handlePresetApply = (presetJson: string, name: string) => {
		if (!editorRef.current) throw new Error("Editor unavailable");
		editorRef.current.setValue(presetJson, name);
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
				onEditAvatar={() => setEditingAvatar(true)}
				onChangeUsername={() => setEditingUsername(true)}
				onLogout={handleLogout}
				onOpenPresets={() => setActiveModal({ type: "presets" })}
			/>
			<PreviewEngine.Provider value={engine}>
			<main className="workspace">
				<ReportOriginalSize.Provider value={size => { if (selected) setDimensions({ source: selected.original, size }); }}>
					<ImagePanel
						enableAutosave={enableAutosave}
						preview={preview.preview}
						discardPreview={preview.discard}
						reconnect={reconnect && workspace.source.mode === "upload" ? {
							message: "", run: async () => setRestoreModalOpen(true),
						} : reconnect}
						source={{
							folderMode: source.mode === "folder",
							folder: source.mode === "folder" ? source.session : null,
							switchSource: async options => {
								await switchSource(options);
								setSelectedImageId(null);
							},
							refreshFolder,
							setConflictPolicy,
						}}
						completed={completed}
						download={download}
						onCancel={cancelOperation}
						images={images}
						selectedImageId={selectedImageId}
						onSelectImage={setSelectedImageId}
						onRemoveImage={handleRemoveImage}
						busy={busy || preview.running}
						engineStatus={engineStatus}
						onOpenClearModal={() => {
							if (source.mode === "folder") {
								void deleteAllImages().then(ok => { if (ok) setSelectedImageId(null); });
							}
							else setActiveModal({ type: "clear-images" });
						}}
						onUploadFiles={handleUploadFiles}
					/>
				</ReportOriginalSize.Provider>
				<WorkspaceDivider />
				<LengthContext.Provider value={{ size: dimensions?.size, engine }}>
					<PipelinePanel
						initialEditor={workspace.editor}
						selectedId={selected?.id}
						folderMode={source.mode === "folder"}
						imageCount={images.length}
						onCancel={cancelOperation}
						potentialNameConflict={potentialNameConflict}
						engine={engine}
						showToast={showToast}
						onPreview={preview.start}
						previewing={preview.running}
						onCancelPreview={preview.discard}
						handleEngineStart={document => {
							preview.discard();
							return handleEngineStart(document);
						}}
						busy={busy || preview.running}
						engineStatus={engineStatus}
						engineError={engineError}
						editorRef={editorRef}
						onOpenHelp={onAdd => setActiveModal({ type: "help", onAdd, filters: getFilterRegistry(engine) })}
						onOpenPublish={() => setActiveModal({ type: "publish" })}
					/>
				</LengthContext.Provider>
			</main>
			</PreviewEngine.Provider>

			<ToastStack {...stack} />
			{reconnect && restoreModalOpen && <RestoreSessionModal
				busy={busy}
				onClose={() => setRestoreModalOpen(false)}
				onRestore={async () => {
					await reconnect.run();
					setRestoreModalOpen(false);
				}}
			/>}
			{outputPrompt && <OutputConflictDialog key={outputPrompt.path} {...outputPrompt} cancel={cancelOperation} />}
			<ModalsHost
				signedIn={authStatus === "authenticated"}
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
			{user && editingAvatar && <Suspense fallback={<span role="status">Loading avatar editor…</span>}>
				<ProfileEditor close={() => setEditingAvatar(false)} onSave={avatarUrl => {
					setUser({ ...user, avatarUrl });
					setEditingAvatar(false);
				}}/>
			</Suspense>}
			{user && (needsUsernameOnboarding || editingUsername) && (
				<UsernameOnboarding
					user={user}
					onCancel={() => setEditingUsername(false)}
					onUsernameSaved={updated => {
						setUser(updated);
						setEditingUsername(false);
					}}
				/>
			)}
		</div>
	);
}

export default App;
