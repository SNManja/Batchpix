import { json } from "@codemirror/lang-json";
import CodeMirror, { ExternalChange, type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { useLayoutEffect, useRef } from "react";
import type { Cursor } from "../../features/history/history";
// CodeMirror extensions / theme imports
import { selectAll } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
	drawSelection,
	EditorView,
	keymap,
	lineNumbers,
	placeholder,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

/* -------------------------
   Editor: themed CodeMirror
   ------------------------- */

const placeholderText = `{
  "pipeline": [
    {
      "filter": "filter_name",
      "params": {
        "param1": "value1"
      }
    }
  ]
}`;

const myHighlightStyle = HighlightStyle.define([
	{ tag: t.string, color: "#7dd3fc" },
	{ tag: t.propertyName, color: "#f4f4f5" },
	{ tag: t.number, color: "#94a3b8" },
	{ tag: t.bool, color: "#38bdf8" },
	{ tag: t.punctuation, color: "#71717a" },
	{ tag: t.brace, color: "#a1a1aa" },
]);

const myTheme = EditorView.theme(
	{
		"&": { height: "100%", backgroundColor: "#0b0b0c", color: "#e6eef6" },
		".cm-editor": { height: "100%" },
		".cm-scroller": { overflow: "auto", padding: "8px 0" },
		".cm-cursor": { borderLeft: "2px solid #22d3ee" },
		".cm-content": {
			fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
		},
		".cm-gutters": {
			backgroundColor: "#0b0b0c",
			color: "#5b6168",
			border: "none",
			paddingRight: "8px",
		},
		"&.cm-focused": { outline: "none" },
	},
	{ dark: true },
);

const plainTab = {
	key: "Tab",
	run: (view: EditorView) => {
		const { from } = view.state.selection.main;
		view.dispatch({
			changes: { from, insert: "  " },
			selection: { anchor: from + 2 },
		});
		return true;
	},
};

export function PipelineEditor({ value, cursor, onChange, jsonError }: {
	jsonError: string | null;
	value: string;
	cursor?: Cursor;
	onChange: (text: string, before: Cursor, after: Cursor, kind: string) => void;
}) {
	const editor = useRef<ReactCodeMirrorRef>(null);
	// Apply restores immediately, including while the React wrapper is deferring external edits.
	useLayoutEffect(() => {
		const view = editor.current?.view;
		if (!view || view.state.doc.toString() === value) return;
		view.dispatch({
			changes: { from: 0, to: view.state.doc.length, insert: value },
			selection: cursor,
			annotations: ExternalChange.of(true),
		});
	}, [value, cursor]);

	// Ensure the editor receives focus when the user clicks the outer container.
	function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
		const root = e.currentTarget.querySelector(
			".cm-editor",
		) as HTMLElement | null;
		if (root) setTimeout(() => root.focus(), 0);
	}

	return (
		<div className="pipeline-editor" onPointerDown={handlePointerDown}>
			<CodeMirror
				value={value}
				ref={editor}
				selection={cursor}
				basicSetup={{ history: false, historyKeymap: false }}
				onChange={(text, update) => {
					const tx = update.transactions[0];
					const kind = tx?.isUserEvent("input.type") ? "input.type" :
						tx?.isUserEvent("delete") ? "delete.text" : "other";
					onChange(text, update.startState.selection.main, update.state.selection.main, kind);
				}}
				className="pipeline-codemirror-wrapper"
				style={{ height: "100%" }}
				extensions={[
					lineNumbers(),
					drawSelection(),
					placeholder(placeholderText),
					syntaxHighlighting(myHighlightStyle),
					myTheme,
					EditorView.lineWrapping,
					json(),
					keymap.of([
						plainTab,
						{ key: "Mod-a", run: selectAll },
						{ key: "Ctrl-a", run: selectAll },
					]),
				]}
				height="100%"
			/>
			{jsonError && (
				<div role="alert" style={{ color: "var(--color-danger)", marginTop: 8 }}>
					Pipeline error: {jsonError}
				</div>
			)}
		</div>
	);
}
