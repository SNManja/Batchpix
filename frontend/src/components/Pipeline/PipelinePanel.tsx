import type { Destination } from "../../features/history/history";
import { HistoryPopover } from "./HistoryPopover";
import { automationMode, type AutomationMode, type EditorSettings } from "../../features/workspace/types";
import { useEditorPersistence } from "../../features/workspace/useWorkspacePersistence";
import { useEditorTooltip } from "./FriendlyEditor/useEditorTooltip";
import { getOutputFormats } from "../../imageFormats";
import { features } from "../../config";
import { FeatureButton } from "../ui/FeatureButton";
import { pipelineError } from "./pipelineValidation";
import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import type { EngineModule } from "../../wasm";
import type { ShowToast } from "../../hooks/useToast";
import { createFilterStep, type Filter } from "../../filterRegistry";
import { type Step, usePipelineEditor, type EditorHandle } from "../../hooks/usePipelineEditor";
import { FriendlyEditor } from "./FriendlyEditor/FriendlyEditor";
import type { EngineStatus } from "../../types.ts";

import { PipelineEditor } from "./PipelineEditor.tsx";

// Import CSS that enforces the dark theme for the editor container
import "./PipelinePanel.css";

const liveDelay = 350;
const slowBatchMs = 1000;

function SaveIndicator({ status }: { status: ReturnType<typeof useEditorPersistence> }) {
	return (
		<span className="pipeline-save" role="status" title={status || undefined}>
			<span className="pipeline-save-text">{status}</span>
			<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor"
				strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				{status === "Saving…" && <path className="save-spinner" d="M10 3a7 7 0 1 1-7 7" />}
				{status === "Saved locally" && <path stroke="var(--success)" d="m3 10 5 5 9-10" />}
				{status === "Local save unavailable" && <path stroke="var(--warning)" d="M10 2 1 18h18Z M10 8v3m0 3v.1" />}
			</svg>
		</span>
	);
}

export type PipelinePanelProps = {
	onPreview: (document: string) => Promise<boolean>;
	previewing: boolean;
	onCancelPreview: () => void;
	initialEditor: EditorSettings;
	selectedId?: string;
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
	onOpenHelp: (onAdd: (filter: Filter) => boolean) => void;
	onOpenPublish: () => void;
};

export default function PipelinePanel({
	initialEditor, selectedId, onPreview, previewing, onCancelPreview,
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
	const { text, history, restore, friendly, appendStep, clearSteps, setAdvanced } = usePipelineEditor(engine, showToast, editorRef, potentialNameConflict, initialEditor);
	const advanced = !friendly;
	const [section, setSection] = useState<"pipeline" | "config">("pipeline");
	const toggleSection = () => setSection(current => current === "pipeline" ? "config" : "pipeline");
	const processing = engineStatus === "processing";
	const actionDisabled = busy && !processing;
	const error = pipelineError(text, getOutputFormats(engine));

	const [live, setLive] = useState(initialEditor.live);
	const [mode, setMode] = useState<AutomationMode>(() => automationMode(initialEditor));
	const saveStatus = useEditorPersistence(initialEditor, text, advanced, live, mode);
	const selection = mode === "preview" ? selectedId : undefined;
	const handled = useRef({ text, selection });

	const appendRef = useRef<((step: Step) => void) | null>(null);

	function addFromReference(filter: Filter) {
		const step = createFilterStep(filter);
		if (!appendRef.current) return appendStep(step, filter.displayName);
		setSection("pipeline");
		appendRef.current(step);
		return true;
	}

	function navigate(direction: Destination) {
		if (typeof direction === "number" ? direction === history.past.length : !history[direction]) return;
		const input = document.activeElement;
		if (input instanceof HTMLInputElement) input.blur();
		const next = restore(direction);
		// Restoring a recipe should never start a batch that writes files.
		if (mode === "process") handled.current = { text: next, selection };
		if (live && mode === "preview" && pipelineError(next, getOutputFormats(engine))) onCancelPreview();
		if (input instanceof HTMLInputElement) input.focus({ preventScroll: true });
	}

	const shortcut = useEffectEvent((event: KeyboardEvent) => {
		if (event.defaultPrevented || event.altKey || event.isComposing || !(event.ctrlKey || event.metaKey)) return;
		const key = event.key.toLowerCase();
		if (key !== "z" && key !== "y") return;
		const target = event.target;
		if (!(target instanceof HTMLElement) || document.querySelector('dialog[open], [role="dialog"]')) return;
		if (!target.closest("#pipeline-panel") && (target.isContentEditable || target.matches("input, textarea, select"))) return;
		event.preventDefault();
		navigate(key === "y" || event.shiftKey ? "redo" : "undo");
	});
	useEffect(() => {
		const listener = (event: KeyboardEvent) => shortcut(event);
		document.addEventListener("keydown", listener, true);
		return () => document.removeEventListener("keydown", listener, true);
	}, []);

	function clearPipeline() {
		if (!clearSteps || !window.confirm("Remove all filters from the pipeline? Images and output settings will be kept.")) return;
		const cleared = clearSteps();
		handled.current = { text: cleared, selection };
		setSection("pipeline");
	}
	const hasImages = imageCount > 0;
	const [timing, setTiming] = useState({ imageCount, slow: 0, ms: 0, dismissed: false });
	const session = useRef(0);
	// Upload and removal change the count. Processing only replaces the outputs.
	if (timing.imageCount !== imageCount) {
		setTiming({ imageCount, slow: 0, ms: 0, dismissed: false });
	}

	function toggleLive(enabled: boolean, next = mode) {
		setMode(next);
		handled.current = { text, selection: next === "preview" ? selectedId : undefined };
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
	const destination = folderMode
		? "Writes directly to the output folder using your overwrite policy."
		: "Updates the results available for download.";
	const previewInfo = useEditorTooltip(previewing ? "Cancel this preview." :
		"Preview only the selected image. Switching images discards the preview and keeps any previous result. Nothing is exported.");
	const processInfo = useEditorTooltip(processing ? "Cancel batch processing." :
		"Process the entire batch. " + destination);
	const modeLabel = mode === "preview" ? "Live Preview" : "Auto Process";
	const liveInfo = useEditorTooltip(<>
		<strong>Live Preview</strong> updates only the selected image after edits or navigation. Results are temporary.
		<br /><strong>Auto Process</strong> automatically processes all images after edits. {destination}
	</>);
	const runLatest = useEffectEvent(async () => {
		if (!live || busy || error || !hasImages || (handled.current.text === text && handled.current.selection === selection)) return;
		handled.current = { text, selection };
		if (mode === "preview") {
			await onPreview(text);
			return;
		}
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
		if (!live || error || !hasImages || (mode === "preview" && handled.current.selection === undefined)) {
			handled.current = { text, selection };
			return;
		}
		// Edits during a batch wait for the engine to become idle.
		if (busy || (handled.current.text === text && handled.current.selection === selection)) return;
		const timer = window.setTimeout(runLatest, liveDelay);
		return () => window.clearTimeout(timer);
	}, [live, busy, text, error, hasImages, selection, mode]);

	async function handlePreviewClick() {
		if (previewing) return onCancelPreview();
		if (busy || !hasImages) return;
		if (error) {
			showToast({ type: "warning", title: "Check your pipeline", message: error });
			return;
		}
		handled.current = { text, selection };
		if (await onPreview(text) && back.current?.offsetWidth) toggleDrawer(false);
	}

	async function handleProcessClick() {
		handled.current = { text, selection };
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
					<h2>{friendly ? (
						<button className="section-toggle" aria-label="Pipeline filters" aria-expanded={section === "pipeline"} aria-controls="filter-stack"
							onClick={toggleSection}>Pipeline</button>
					) : "Pipeline"}</h2>
					<button className="mobile-back" aria-label="Images" type="button" ref={back} onClick={() => toggleDrawer(false)}>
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
						<button type="button" aria-pressed={!advanced} onClick={() => { if (advanced) { setSection("pipeline"); setAdvanced(false); } }}>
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
						{(["undo", "redo"] as const).map(direction => {
							const label = direction === "undo" ? "Undo" : "Redo";
							return <button key={direction} type="button" className="btn pipeline-tool"
								aria-label={label} disabled={!history[direction]}
								title={history[direction] ? label + ": " + history[direction] : label}
								onClick={() => navigate(direction)}>
								<svg viewBox="0 0 20 20" aria-hidden="true">
									<path transform={direction === "redo" ? "translate(20 0) scale(-1 1)" : undefined}
										d="M7 3 2 8l5 5M2 8h10a5 5 0 0 1 0 10H9" />
								</svg>
							</button>;
						})}
						<HistoryPopover past={history.past} future={history.future} onSelect={navigate} />
						<button
							type="button"
							className="btn pipeline-tool"
							title="Clear pipeline"
							aria-label="Clear pipeline"
							disabled={!clearSteps || busy}
							onClick={clearPipeline}
						>
							<svg viewBox="0 0 20 20" aria-hidden="true">
								<path d="M18 2l-7 7M9 7l4 4-2 2-4-4zM7 9c-1 3-3 4-6 5 3 3 7 4 11 4l-1-5M7 16l1-2" />
							</svg>
						</button>
						<button
							className="btn pipeline-tool"
							title="Filter reference"
							onClick={() => onOpenHelp(addFromReference)}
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
					{...history.controls}
					style={
						{ "--image-max-height": "240px" } as React.CSSProperties
					}
				>
					{friendly ? (
						<FriendlyEditor appendRef={appendRef} {...friendly} section={section}
							toggleConfig={toggleSection} />
					) : (
						<PipelineEditor jsonError={text.trim() ? error : null} value={text} cursor={history.cursor} onChange={history.editJSON} />
					)}
				</div>

				{live && mode === "process" && timing.slow >= 2 && !timing.dismissed && (
					<div className="live-warning" role="status">
						<span>Auto Process took <strong>{(timing.ms / 1000).toFixed(1)} s</strong> for this batch.
							{" "}Turn it off to run only when you click Process.</span>
						<button type="button" aria-label="Dismiss Auto Process warning"
							onClick={() => setTiming(previous => ({ ...previous, dismissed: true }))}>×</button>
					</div>
				)}
				<div className="pipeline-meta">{setLog()}</div>
				<div className="pipeline-footer">
					<span className="live-preview" onMouseEnter={liveInfo.trigger.onMouseEnter} onMouseLeave={liveInfo.hide}>
						<input type="checkbox" role="switch" checked={live} aria-label={modeLabel}
							onFocus={liveInfo.trigger.onFocus} onBlur={liveInfo.hide} onKeyDown={liveInfo.trigger.onKeyDown}
							aria-describedby={liveInfo.trigger["aria-describedby"]}
							onChange={event => toggleLive(event.target.checked)} />
						<select aria-label="Automation mode" value={mode}
							onFocus={liveInfo.trigger.onFocus} onBlur={liveInfo.hide} onKeyDown={liveInfo.trigger.onKeyDown}
							aria-describedby={liveInfo.trigger["aria-describedby"]}
							onChange={event => toggleLive(live, event.target.value as AutomationMode)}>
							<option value="preview">Live Preview</option>
							<option value="process">Auto Process</option>
						</select>
						<SaveIndicator status={saveStatus} />
					</span>
					{liveInfo.tooltip}
					{previewInfo.tooltip}
					{processInfo.tooltip}

					<div className="pipeline-actions">
						<FeatureButton
							available={features.publishing}
							explanation="Publishing presets requires an account in the full version of Batchpix."
							className="btn btn-secondary"
							disabled={!!friendly && !friendly.steps.length}
							onClick={onOpenPublish}
						>
							<svg className="publish-icon" viewBox="0 0 24 24" width="18" height="18" fill="none"
								stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
								<path d="M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6" />
							</svg>
							<span className="publish-label">Publish</span>
						</FeatureButton>
						<button className="btn btn-secondary" type="button"
							disabled={!previewing && (busy || !hasImages)}
							{...previewInfo.trigger}
							onClick={() => { previewInfo.hide(); void handlePreviewClick(); }}>
							{previewing ? "Cancel" : "Preview"}
						</button>
						<button
							className="btn btn-white"
							{...processInfo.trigger}
							onClick={() => { processInfo.hide(); void handleProcessClick(); }}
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
