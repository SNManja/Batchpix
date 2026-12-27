import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import presetRoutes from "../src/routes/preset-routes.js";

test("Publish checks the submitted steps with the Node WASM registry before insertion", async (t) => {
	const app = fastify();
	// Publish fixtures deliberately exceed its five-request limit.
	app.register(rateLimit, { allowList: req => req.url === "/api/publishPreset" });
	t.after(() => app.close());
	const rows = [];
	app.decorate("requireAuth", async (request) => { request.user = { id: "author" }; });
	app.decorate("db", (table) => {
		if (table === "users") return { where: () => ({ first: async () => ({ username: "tester" }) }) };
		assert.equal(table, "presets");
		return { insert: (row) => {
			rows.push(row);
			return { returning: async () => [{ id: rows.length }] };
		} };
	});
	app.register(presetRoutes);
	const publish = (pipeline) => app.inject({
		method: "POST", url: "/api/publishPreset", payload: { name: "Sample preset", pipeline },
	});

	for (const pipeline of [
		'[{"filter":"invert"}]\0extra', "not JSON", "null", "[]", "{}", '[{"filter":"unknown"}]',
		'[{"filter":"FSDithering","params":{"seed":-1}}]',
		'[{"filter":"FSDithering","params":{"seed":0.5}}]',
		'[{"filter":"vignette","params":{"center":[0.2,0.4,0.6]}}]',
		'[{"filter":"duotone","params":{"shadows":[0,1,3]}}]',
		'[{"filter":"motionblur","params":{"size":8}}]',
		'[{"filter":"blur","params":{"size":4}}]',
		'[{"filter":"blur","params":{"size":257}}]',
		'[{"filter":"blur","params":{"size":3.0}}]',
		'[{"filter":"bnw","params":{"scale":1}}]',
		'[{"filter":"FSDithering","params":{"amount":1.00000001}}]',
		'[{"filter":"alphaBlending","params":{"alpha":[1,1]}}]',
		[{ filter: "invert" }], " ".repeat(50 * 1024) + '[{"filter":"invert"}]',
		"[".repeat(40) + "]".repeat(40),
	]) {
		const res = await publish(pipeline);
		assert.equal(res.statusCode, 400, res.body);
	}
	const bad = await publish(JSON.stringify([
		{ filter: "blur", params: { stride: 0 } },
		{ filter: "alphaBlending", params: { alpha: [3, 0.18, 1] } },
	]));
	assert.equal(bad.statusCode, 400);
	assert.deepEqual(bad.json().issues.map(i => [i.step, i.parameter]), [[1, "stride"], [2, "alpha[0]"]]);
	const mismatch = await publish(JSON.stringify([
		{ filter: "sobel", params: { stride: 2 } },
		{ filter: "invert" },
		{ filter: "alphaBlending" },
	]));
	assert.equal(mismatch.statusCode, 400);
	assert.equal(mismatch.json().issues[0].step, 3);
	assert.match(mismatch.json().issues[0].message, /stride to 1 at step 1/);
	assert.equal(rows.length, 0);

	const catalog = [
		{ filter: "median", params: { size: 3 } },
		{ filter: "motionblur", params: { size: 9, angle: 35 } },
		{ filter: "unsharpMask", params: { sigma: 1, amount: 0.5 } },
		{ filter: "sepia", params: { amount: 0.3 } },
		{ filter: "duotone", params: { shadows: [0, 0, 0.1], highlights: [1, 0.5, 0] } },
		{ filter: "bloom", params: { threshold: 0.8 } },
		{ filter: "vignette", params: { center: [0.5, 0.4] } },
		{ filter: "chromaticAberration", params: { amount: 3 } },
		{ filter: "filmGrain", params: { seed: 42 } },
		{ filter: "halftone", params: { size: 8 } },
		{ filter: "atkinson", params: { noise: 0.1, seed: 42 } },
		{ filter: "gaussianBlur", params: { size: 7, sigma: 1 } },
		{ filter: "saturation", params: { amount: 1.2 } },
		{ filter: "gamma", params: { gamma: 0.8 } },
		{ filter: "whiteBalance", params: { temperature: 0.2, tint: -0.1 } },
		{ filter: "pixelate", params: { size: 8 } },
		{ filter: "posterize", params: { depth: 4, perceptual: true } },
	];
	const accepted = await publish(JSON.stringify(catalog));
	assert.equal(accepted.statusCode, 201, accepted.body);
	const incompatible = await publish(JSON.stringify([
		{ filter: "gaussianBlur", params: { stride: 2 } }, { filter: "alphaBlending" },
	]));
	assert.equal(incompatible.statusCode, 400);

	const seeded = await publish('[{"filter":"FSDithering","params":{"noise":0.1,"seed":42}}]');
	assert.equal(seeded.statusCode, 201);
	assert.equal(JSON.parse(rows.at(-1).pipeline)[0].params.seed, 42);

	const largestBlur = await publish('[{"filter":"blur","params":{"size":255}}]');
	assert.equal(largestBlur.statusCode, 201);

	const flex = await publish('[{"filter":"threshold","params":{"threshold":1.5}}]');
	assert.equal(flex.statusCode, 201);
	assert.equal(flex.json().issues[0].severity, "warning");

	const presets = new URL("../../assets/presets/", import.meta.url);
	for (const filename of (await readdir(presets)).filter(f => f.endsWith(".json"))) {
		const { pipeline } = JSON.parse(await readFile(new URL(filename, presets), "utf8"));
		const text = JSON.stringify(pipeline);
		const res = await publish(text);
		assert.equal(res.statusCode, 201, filename + ": " + res.body);
		assert.equal(rows.at(-1).pipeline, text);
	}
});
