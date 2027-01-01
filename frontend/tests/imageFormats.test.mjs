import test from "node:test";
import assert from "node:assert/strict";
import { buildCatalog } from "../src/imageFormats.ts";

test("Input and output capabilities independently control file pickers and groups", () => {
	const catalog = buildCatalog([
		{ name: "Input", category: "A", extensions: ["in"], canRead: true, canWrite: false },
		{ name: "Both", category: "B", extensions: ["one", "two"], canRead: true, canWrite: true },
		{ name: "Output", category: "B", extensions: ["out"], canRead: false, canWrite: true },
	]);
	assert.deepEqual(catalog.input, [".in", ".one", ".two"]);
	assert.deepEqual(catalog.output, ["one", "two", "out"]);
	assert.deepEqual([...catalog.groups], [["B", ["one", "two", "out"]]]);
	assert.equal(catalog.byExtension.get("one"), catalog.byExtension.get("two"));
});
