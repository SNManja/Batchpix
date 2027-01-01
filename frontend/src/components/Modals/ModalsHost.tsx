import type { EngineModule } from "../../wasm";
import { HelpModal } from "./HelpModal/HelpModal";
import type { ShowToast } from "../../hooks/useToast";
import { useEffect } from "react";
import type { EditorHandle } from "../../hooks/usePipelineEditor";
import { ClearModal } from "./ClearModal";
import { PresetModal } from "./PresetsModal/PresetModal";
import { PublishModal } from "./PublishModal/PublishModal";
import type { ActiveModal } from "./types";

type ModalsHostProps = {
	signedIn: boolean;
	engine: EngineModule;
	activeModal: ActiveModal;
	showToast: ShowToast;
	onClose: () => void;
	onConfirmClearImages: () => void;
	onPresetApply: (presetJson: string, name: string) => void;
	editorRef: React.RefObject<EditorHandle | null>;
};

export function ModalsHost({
	signedIn,
	engine,
	activeModal,
	showToast,
	onClose,
	onConfirmClearImages,
	onPresetApply,
	editorRef,
}: ModalsHostProps) {
	const isOpen = activeModal !== null;

	useEffect(() => {
		if (!isOpen) return;

		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};

		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [isOpen, onClose]);

	if (!activeModal) return null;

	switch (activeModal.type) {
		case "help":
			return <HelpModal onAdd={activeModal.onAdd} filters={activeModal.filters} onClose={onClose} showToast={showToast} />;
		case "clear-images":
			return (
				<ClearModal
					open={true}
					onClose={onClose}
					onConfirm={onConfirmClearImages}
				/>
			);

		case "presets":
			return (
				<PresetModal
					signedIn={signedIn}
					engine={engine}
					open={true}
					onClose={onClose}
					onApply={onPresetApply}
					showToast={showToast}
				/>
			);
		case "publish":
			return (
				<PublishModal
					open={true}
					onClose={onClose}
					editorRef={editorRef}
					onPublishSuccess={() => {}} //TODO onPublishSuccess
				/>
			);

		default:
			return null;
	}
}
