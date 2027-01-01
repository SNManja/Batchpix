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
		'[{"filter":"pixelate","params":{"size":{"value":2,"unit":"meters"}}}]',
		'[{"filter":"threshold","params":{"dithering":{"type":"halftone","params":{"size":{"unit":"percentMin","value":-1}}}}}]',
		'[{"filter":"halftone"}]',
		'[{"filter":"posterize","params":{"dithering":{"type":"halftone","params":{"shape":"invalid"}}}}]',
		'[{"filter":"bayerDithering"}]',
		'[{"filter":"posterize","params":{"quantization":{"type":"custom","params":{"levels":[0,0.2,0.2]}}}}]',
		'[{"filter":"posterize","params":{"dithering":{"type":"bayer","params":{"serpentine":true}}}}]',
		'[{"filter":"gradientMap","params":{"interpolation":{"type":"linear","params":{"dithering":{"type":"none"}}}}}]',
		'[{"filter":"invert"}]\0extra', "not JSON", "null", "[]", "{}", '[{"filter":"unknown"}]',
		'[{"filter":"posterize","params":{"dithering":{"type":"floydSteinberg","params":{"noiseSettings":{"seed":-1}}}}}]',
		'[{"filter":"posterize","params":{"dithering":{"type":"floydSteinberg","params":{"noiseSettings":{"seed":0.5}}}}}]',
		'[{"filter":"vignette","params":{"center":[0.2,0.4,0.6]}}]',
		'[{"filter":"duotone","params":{"shadows":[0,1,3]}}]',
		'[{"filter":"motionblur","params":{"size":8}}]',
		'[{"filter":"blur","params":{"size":4}}]',
		'[{"filter":"blur","params":{"size":{"value":4,"unit":"px"}}}]',
		'[{"filter":"gaussianBlur","params":{"sigma":{"value":0,"unit":"percentMin"}}}]',
		'[{"filter":"sobel","params":{"stride":{"value":-1,"unit":"percentMax"}}}]',
		'[{"filter":"blur","params":{"size":257}}]',
		'[{"filter":"blur","params":{"size":3.0}}]',
		'[{"filter":"bnw","params":{"scale":1}}]',
		'[{"filter":"posterize","params":{"dithering":{"type":"floydSteinberg","params":{"amount":1.00000001}}}}]',
		'[{"filter":"duotone","params":{"shadows":[1,1]}}]',
		[{ filter: "invert" }], " ".repeat(50 * 1024) + '[{"filter":"invert"}]',
		"[".repeat(40) + "]".repeat(40),
	]) {
		const res = await publish(pipeline);
		assert.equal(res.statusCode, 400, res.body);
	}
	const bad = await publish(JSON.stringify([
		{ filter: "blur", params: { stride: 0 } },
		{ filter: "duotone", params: { shadows: [3, 0.18, 1] } },
	]));
	assert.equal(bad.statusCode, 400);
	assert.deepEqual(bad.json().issues.map(i => [i.step, i.parameter]), [[1, "stride"], [2, "shadows[0]"]]);
	const nested = await publish(JSON.stringify([
		{ filter: "paletteMapping", params: { palette: [[0, 0, 0], [1, -1, 1]] } },
		{ filter: "gradientMap", params: { gradient: [
			{ position: 0, color: [0, 0, 0] }, { position: 0, color: [1, 1, false] },
		] } },
	]));
	assert.equal(nested.statusCode, 400);
	assert.deepEqual(nested.json().issues.map(i => i.parameter),
		["palette[1][1]", "gradient[1].color[2]", "gradient[1].position"]);
	const branches = await publish(JSON.stringify([
		{ filter: "threshold", params: {
			mode: { type: "absolute", params: { center: 0.4 } },
			outputRange: { maxVal: "bad" },
		} },
	]));
	assert.equal(branches.statusCode, 400);
	assert.deepEqual(branches.json().issues.map(issue => issue.parameter),
		["mode.params.center", "outputRange.maxVal"]);
	const retired = await publish(JSON.stringify([
		{ filter: "sobel", params: { stride: 2 } },
		{ filter: "invert" },
		{ filter: "alphaBlending" },
	]));
	assert.equal(retired.statusCode, 400);
	assert.equal(retired.json().issues[0].step, 3);
	assert.match(retired.json().issues[0].message, /Unknown filter/);
	assert.equal(rows.length, 0);

	const catalog = [
		{ filter: "threshold", params: {
			mode: { type: "magnitude", params: { center: 0.4 } },
			outputRange: { maxVal: 0.8 },
		} },
		{ filter: "median", params: { size: 3 } },
		{ filter: "motionblur", params: { size: 9, angle: 35 } },
		{ filter: "unsharpMask", params: { sigma: 1, amount: 0.5 } },
		{ filter: "sepia", params: { amount: 0.3 } },
		{ filter: "duotone", params: { shadows: [0, 0, 0.1], highlights: [1, 0.5, 0] } },
		{ filter: "bloom", params: { threshold: 0.8 } },
		{ filter: "vignette", params: { center: [0.5, 0.4] } },
		{ filter: "chromaticAberration", params: { amount: 3 } },
		{ filter: "filmGrain", params: { seed: 42 } },
		{ filter: "threshold", params: { dithering: { type: "halftone", params: { size: 8, shape: "line" } } } },
		{ filter: "threshold", params: { dithering: { type: "atkinson", params: { noiseSettings: { noise: 0.1, seed: 42 } } } } },
		{ filter: "gaussianBlur", params: { size: 7, sigma: 1 } },
		{ filter: "gaussianBlur", params: {
			size: { value: 1, unit: "percentMin" }, sigma: { value: 0.18, unit: "percentMin" },
			stride: { value: 0.5, unit: "percentWidth" },
		} },
		{ filter: "chromaticAberration", params: { amount: { value: -1.5, unit: "percentDiagonal" } } },
		{ filter: "saturation", params: { amount: 1.2 } },
		{ filter: "gamma", params: { gamma: 0.8 } },
		{ filter: "whiteBalance", params: { temperature: 0.2, tint: -0.1 } },
		{ filter: "pixelate", params: { size: 8 } },
		{ filter: "pixelate", params: { size: { value: 1.25, unit: "percentMin" } } },
		{ filter: "threshold", params: { dithering: { type: "bayer", params: { size: { value: 1.25, unit: "percentMin" } } } } },
		{ filter: "posterize", params: { quantization: { type: "custom", params: { levels: [0, 0.2, 1] } }, perceptual: true } },
	];
	const accepted = await publish(JSON.stringify(catalog));
	assert.equal(accepted.statusCode, 201, accepted.body);
	const downsampled = await publish(JSON.stringify([
		{ filter: "gaussianBlur", params: { stride: 2 } }, { filter: "invert" },
	]));
	assert.equal(downsampled.statusCode, 201);

	const seeded = await publish('[{"filter":"posterize","params":{"dithering":{"type":"floydSteinberg","params":{"noiseSettings":{"noise":0.1,"seed":42}}}}}]');
	assert.equal(seeded.statusCode, 201);
	assert.equal(JSON.parse(rows.at(-1).pipeline)[0].params.dithering.params.noiseSettings.seed, 42);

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
