import type { EditorSettings } from "../../features/workspace/types";
import { useEditorPersistence } from "../../features/workspace/useWorkspacePersistence";
import { useEditorTooltip } from "./FriendlyEditor/useEditorTooltip";
import { getOutputFormats } from "../../imageFormats";
import { features } from "../../config";
import { FeatureButton } from "../ui/FeatureButton";
import { pipelineError } from "./pipelineValidation";
import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import type { EngineModule } from "../../wasm";
import type { ShowToast } from "../../hooks/useToast";
import { usePipelineEditor, type EditorHandle } from "../../hooks/usePipelineEditor";
import { FriendlyEditor } from "./FriendlyEditor/FriendlyEditor";
import type { EngineStatus } from "../../types.ts";

import { PipelineEditor } from "./PipelineEditor.tsx";

// Import CSS that enforces the dark theme for the editor container
import "./PipelinePanel.css";

const liveDelay = 350;
const slowBatchMs = 1000;

export type PipelinePanelProps = {
	onPreview: (document: string) => Promise<boolean>;
	previewing: boolean;
	onCancelPreview: () => void;
	initialEditor: EditorSettings;
	handleEngineStart: (document: string) => Promise<number | undefined>;
	folderMode: boolean;
	imageCount: number;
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
	initialEditor, onPreview, previewing, onCancelPreview,
	handleEngineStart,
	onCancel,
	folderMode,
	imageCount,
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
	const { text, setText, revision, friendly, setAdvanced } = usePipelineEditor(engine, showToast, editorRef, potentialNameConflict, initialEditor);
	const advanced = !friendly;
	const processing = engineStatus === "processing";
	const actionDisabled = busy && !processing;
	const error = pipelineError(text, getOutputFormats(engine));

	const [live, setLive] = useState(initialEditor.live);
	const saveStatus = useEditorPersistence(initialEditor, text, advanced, live);
	const hasImages = imageCount > 0;
	const [timing, setTiming] = useState({ imageCount, slow: 0, ms: 0, dismissed: false });
	const session = useRef(0);
	// Upload and removal change the count. Processing only replaces the outputs.
	if (timing.imageCount !== imageCount) {
		setTiming({ imageCount, slow: 0, ms: 0, dismissed: false });
	}

	function toggleLive(enabled: boolean) {
		session.current++;
		setLive(enabled);
		setTiming(previous => ({ ...previous, slow: 0, ms: 0 }));
	}

	const [drawerOpen, setDrawerOpen] = useState(false);
	const launcher = useRef<HTMLButtonElement>(null);
	const back = useRef<HTMLButtonElement>(null);

	function toggleDrawer(open: boolean) {
		setDrawerOpen(open);
		requestAnimationFrame(() => (open ? back : launcher).current?.focus({ preventScroll: true }));
	}
	const liveInfo = useEditorTooltip(
		`Automatically processes all images ${liveDelay} ms after your last pipeline change. ${folderMode ? "This writes directly to the output folder." : "This updates the results available for download."}`,
	);
	const handled = useRef(text);
	const runLatest = useEffectEvent(async () => {
		if (!live || busy || error || !hasImages || handled.current === text) return;
		handled.current = text;
		const current = session.current;
		const ms = await handleEngineStart(text);
		if (ms === undefined || current !== session.current) return;
		setTiming(previous => ({
			...previous,
			slow: ms >= slowBatchMs ? previous.slow + 1 : 0,
			ms,
		}));
	});

	useEffect(() => {
		if (!live || error || !hasImages) {
			handled.current = text;
			return;
		}
		// Edits during a batch wait for the engine to become idle.
		if (busy || handled.current === text) return;
		const timer = window.setTimeout(runLatest, liveDelay);
		return () => window.clearTimeout(timer);
	}, [live, busy, text, error, hasImages]);

	async function handlePreviewClick() {
		if (previewing) return onCancelPreview();
		if (busy || !hasImages) return;
		if (error) {
			showToast({ type: "warning", title: "Check your pipeline", message: error });
			return;
		}
		handled.current = text;
		if (await onPreview(text) && back.current?.offsetWidth) toggleDrawer(false);
	}

	async function handleProcessClick() {
		handled.current = text;
		if (processing) {
			onCancel();
			return;
		}
		if (busy) return;
		if (error) {
			showToast({ type: "warning", title: "Check your pipeline", message: error });
			return;
		}
		const elapsed = await handleEngineStart(text);
		if (elapsed !== undefined && back.current?.offsetWidth) toggleDrawer(false);
	}

	function setLog() {
		if (engineStatus == "error" && engineError) {
			return "Log: " + engineError;
		} else {
			return "";
		}
	}

	return (
		<>
		<button type="button" ref={launcher} className="pipeline-launcher"
			aria-controls="pipeline-panel" aria-expanded={drawerOpen} onClick={() => toggleDrawer(true)}>
			<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
				<path d="M3 7h4m4 0h10M3 17h10m4 0h4" />
				<circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" />
			</svg>
			Pipeline
		</button>
		<section id="pipeline-panel" className="panel" data-open={drawerOpen}
			onKeyDown={event => {
				if (event.key === "Escape" && !event.defaultPrevented && drawerOpen && back.current?.offsetWidth)
					toggleDrawer(false);
			}}>
			<div className="panel-header">
				<div className="panel-title-block">
					<h2>Pipeline</h2>
					<button className="mobile-back" type="button" ref={back} onClick={() => toggleDrawer(false)}>
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
							<path d="M20 12H4m7-7-7 7 7 7" />
						</svg>
						Images
					</button>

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

				{live && timing.slow >= 2 && !timing.dismissed && (
					<div className="live-warning" role="status">
						<span>Live preview took <strong>{(timing.ms / 1000).toFixed(1)} s</strong> for this batch.
							{" "}Turn it off to run only when you click Process.</span>
						<button type="button" aria-label="Dismiss Live preview warning"
							onClick={() => setTiming(previous => ({ ...previous, dismissed: true }))}>×</button>
					</div>
				)}
				<div className="pipeline-footer">
					<label className="live-preview" onMouseEnter={liveInfo.trigger.onMouseEnter} onMouseLeave={liveInfo.hide}>
						<input type="checkbox" role="switch" checked={live}
							aria-describedby={liveInfo.trigger["aria-describedby"]}
							onFocus={liveInfo.trigger.onFocus} onBlur={liveInfo.hide} onKeyDown={liveInfo.trigger.onKeyDown}
							onChange={event => toggleLive(event.target.checked)} />
						Live preview
					</label>
					{liveInfo.tooltip}
					<span className="pipeline-meta">{setLog() || saveStatus}</span>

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
						<button className="btn btn-secondary" type="button"
							disabled={!previewing && (busy || !hasImages)}
							title={previewing ? "Cancel preview" : "Preview the selected image without saving to the output folder"}
							onClick={handlePreviewClick}>
							{previewing ? "Cancel" : "Preview"}
						</button>
						<button
							className="btn btn-white"
							onClick={handleProcessClick}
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
		</>
	);
}
