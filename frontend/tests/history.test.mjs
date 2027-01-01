import test from "node:test";
import assert from "node:assert/strict";
import { initialHistory, record, travel } from "../src/features/history/history.ts";

const snapshot = text => ({ text, ids: [] });

test("Grouped edits have a single inverse and a new branch drops redo", () => {
	const group = Symbol();
	const start = initialHistory(snapshot("a"));
	const b = record(start, snapshot("b"), "Edit", group);
	assert.equal(record(b, snapshot("a"), "Edit", group).past.length, 0);
	const c = record(b, snapshot("c"), "Edit", group);
	const undo = travel(c, "undo");
	assert.equal(undo.current.text, "a");
	assert.equal(travel(undo, "redo").current.text, "c");
	assert.equal(record(undo, snapshot("d"), "New").future.length, 0);
	assert.equal(record(undo, snapshot("a"), "No change"), undo);
});

test("History bounds snapshots and retains the most recent edits", () => {
	let state = initialHistory(snapshot("0"));
	for (let i = 1; i <= 150; i++) state = record(state, snapshot(String(i)), "Edit");
	assert.equal(state.past.length, 100);
	for (let i = 0; i < 100; i++) state = travel(state, "undo");
	assert.equal(state.current.text, "50");
	assert.equal(travel(state, "undo"), state);
	const large = initialHistory(snapshot("x".repeat(5 * 1024 * 1024)));
	assert.equal(record(large, snapshot("small"), "Replace").past.length, 0);
});

test("Direct jumps keep chronological labels, undo and redo aligned", () => {
	let state = initialHistory(snapshot("a"));
	for (const text of ["b", "c", "d"]) state = record(state, snapshot(text), "Set " + text);
	state = travel(state, 0);
	assert.equal(state.current.text, "a");
	assert.deepEqual(state.future.map(entry => entry.label), ["Set b", "Set c", "Set d"]);
	state = travel(state, 2);
	assert.equal(state.current.text, "c");
	assert.equal(travel(state, "undo").current.text, "b");
	assert.equal(travel(state, "redo").current.text, "d");
	assert.equal(travel(state, 5), state);
});
