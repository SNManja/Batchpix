import { getOutputFormats } from "../../imageFormats";
import { features } from "../../config";
import { FeatureButton } from "../ui/FeatureButton";
import { pipelineError } from "./pipelineValidation";
import type React from "react";
import type { EngineModule } from "../../wasm";
import type { ShowToast } from "../../hooks/useToast";
import { usePipelineEditor, type EditorHandle } from "../../hooks/usePipelineEditor";
import { FriendlyEditor } from "./FriendlyEditor/FriendlyEditor";
import type { EngineStatus } from "../../types.ts";

import { PipelineEditor } from "./PipelineEditor.tsx";

// Import CSS that enforces the dark theme for the editor container
import "./PipelinePanel.css";

export type PipelinePanelProps = {
	// ahora el pipeline es requerido (no opcional) para coincidir con la firma de App
	handleEngineStart: (json_pipeline: string) => void;
	busy: boolean;
	onCancel: () => void;
	potentialNameConflict: boolean;
	engineStatus: EngineStatus;
	engineError: string | null;
	engine: EngineModule;
	showToast: ShowToast;
	editorRef: React.RefObject<EditorHandle | null>;
	onOpenHelp: () => void;
	onOpenPublish: () => void;
};

export default function PipelinePanel({
	handleEngineStart,
	onCancel,
	busy,
	potentialNameConflict,
	engineStatus,
	engineError,
	engine,
	showToast,
	editorRef,
	onOpenHelp,
	onOpenPublish,
}: PipelinePanelProps) {
	const { text, setText, revision, friendly, setAdvanced } = usePipelineEditor(engine, showToast, editorRef, potentialNameConflict);
	const advanced = !friendly;
	const processing = engineStatus === "processing";
	const actionDisabled = busy && !processing;
	const error = pipelineError(text, getOutputFormats(engine));

	function handleProcessClick() {
		if (busy) return;
		if (error) {
			showToast({ type: "warning", title: "Check your pipeline", message: error });
			return;
		}
		handleEngineStart(text);
	}

	function setLog() {
		if (engineStatus == "error" && engineError) {
			return "Log: " + engineError;
		} else {
			return "";
		}
	}

	return (
		<section id="pipeline-panel" className="panel">
			<div className="panel-header">
				<div className="panel-title-block">
					<h2>Pipeline</h2>

					<div className="status-pill">
						<span className={`status-dot ${engineStatus}`} />
						<span>{engineStatus}</span>
					</div>
				</div>

				<div className="panel-toolbar">
					<div className="editor-mode" role="group" aria-label="Pipeline editor">
						<button type="button" aria-pressed={!advanced} onClick={() => advanced && setAdvanced(false)}>
							<svg viewBox="0 0 16 16" aria-hidden="true">
								<path d="M2 5h3m3 0h6M2 11h6m3 0h3" />
								<circle cx="6.5" cy="5" r="1.5" />
								<circle cx="9.5" cy="11" r="1.5" />
							</svg>
							Friendly
						</button>
						<button type="button" aria-pressed={advanced} onClick={() => !advanced && setAdvanced(true)}>
							<svg viewBox="0 0 16 16" aria-hidden="true">
								<path d="M6 2H5Q4 2 4 4v2Q4 8 2 8q2 0 2 2v2q0 2 1 2h1M10 2h1q1 0 1 2v2q0 2 2 2-2 0-2 2v2q0 2-1 2h-1" />
							</svg>
							JSON
						</button>
					</div>
					<>
						<button
							className="btn help-tool"
							title="Filter reference"
							onClick={onOpenHelp}
							aria-label="Help"
						>
							<svg viewBox="0 0 20 20" aria-hidden="true">
								<path d="M10 5Q6 2 1.5 4v12Q6 14 10 17q4-3 8.5-1V4Q14 2 10 5v12" />
							</svg>
						</button>
					</>
				</div>
			</div>

			<div className="panel-body pipeline-panel-content">
				<div className="status-row"></div>

				<div
					className="pipeline-box"
					style={
						{ "--image-max-height": "240px" } as React.CSSProperties
					}
				>
					{friendly ? (
						<FriendlyEditor key={revision} {...friendly} />
					) : (
						<PipelineEditor jsonError={text.trim() ? error : null} value={text} onChange={setText} />
					)}
				</div>

				<div className="pipeline-footer">
					<span className="pipeline-meta">{setLog()}</span>

					<div
						style={{
							display: "flex",
							gap: 8,
							alignItems: "center",
						}}
					>
						<FeatureButton
							available={features.publishing}
							explanation="Publishing presets requires an account in the full version of Batchpix."
							className="btn btn-secondary"
							disabled={!!friendly && !friendly.steps.length}
							onClick={onOpenPublish}
						>
							Publish
						</FeatureButton>
						<button
							className="btn btn-white"
							onClick={processing ? onCancel : handleProcessClick}
							disabled={actionDisabled}
							style={{
								opacity: actionDisabled ? 0.5 : 1,
								cursor: actionDisabled ? "not-allowed" : "pointer",
							}}
						>
							{processing ? "Cancel" : "Process"}
						</button>
					</div>
				</div>
			</div>
		</section>
	);
}
