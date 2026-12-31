const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("Friendly and Help share categories and keep pipeline IDs", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const select = page.getByLabel("Filter", { exact: true });
	await select.waitFor();
	const groups = await select.locator("optgroup").evaluateAll(nodes => nodes.map(g => g.label));
	assert.deepEqual(groups, ["Color & Tone", "Blur & Sharpen", "Edge Detection",
		"Quantization", "Artistic Effects", "Transform"]);
	const filters = await select.locator("option").evaluateAll(options =>
		options.map(o => ({ id: o.value, label: o.textContent, category: o.parentElement.label })));
	assert.deepEqual(filters.map(f => f.id).sort(), [
		"bloom",
		"blur", "bnw", "chromaticAberration", "crt", "duotone", "emboss",
		"filmGrain", "gamma", "gaussianBlur", "gradientMap", "halftone", "invert",
		"linearAdjustment", "lofg", "median", "mirror", "motionblur",
		"paletteMapping", "pixelate", "posterize", "saturation", "sepia", "sharpen",
		"sobel", "threshold", "unsharpMask", "vignette", "whiteBalance",
	]);
	for (const { id, label } of filters) {
		await select.selectOption(id);
		await click("+ Add filter");
		assert.equal(await page.locator(".friendly-title strong").last().innerText(), label);
	}
	const posterize = page.locator(".friendly-title").filter({ hasText: "Posterize" });
	if (await posterize.getAttribute("aria-expanded") === "false") await posterize.click();
	const card = page.locator(".friendly-card").filter({ has: posterize });
	await card.getByLabel("Dithering", { exact: true }).selectOption("floydSteinberg");
	await card.getByRole("button", { name: "Noise settings", exact: true }).click();
	const mode = card.getByLabel("seed mode");
	assert.equal(await mode.inputValue(), "random");
	await mode.selectOption("fixed");
	const seed = card.getByLabel("seed", { exact: true });
	assert.equal(await seed.inputValue(), "1");
	await seed.fill("42");
	await seed.blur();
	await mode.selectOption("random");
	await mode.selectOption("fixed");
	assert.equal(await seed.inputValue(), "42");
	await card.getByLabel("noise", { exact: true }).fill("0.1");
	const flip = page.locator(".friendly-title").filter({ hasText: "Flip" });
	if (await flip.getAttribute("aria-expanded") === "false") await flip.click();
	const direction = page.getByLabel("direction", { exact: true });
	assert.equal(await direction.inputValue(), "horizontal");
	await direction.selectOption("vertical");
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("ControlOrMeta+c");
	const text = await page.evaluate(() => navigator.clipboard.readText());
	const { pipeline } = JSON.parse(text);
	assert.equal(pipeline.find(step => step.filter === "posterize").params.dithering.params.noiseSettings.seed, 42);
	assert.equal(pipeline.find(step => step.filter === "mirror").params.direction, "vertical");
	assert.deepEqual(pipeline.map(step => step.filter), filters.map(f => f.id));
	await click("Help");
	const search = page.getByLabel("Search filters");
	for (const { id, label, category } of filters) {
		await search.fill(id);
		await page.locator(".help-body nav").getByRole("button", { name: label, exact: true }).click();
		assert.equal(await page.locator(".help-category").innerText(), category);
		await search.fill(label);
		await click("Copy JSON");
		assert.equal(await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()).filter), id);
	}
});

test("Friendly edits colors, seeds and gradients without rewriting untouched preset values", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const field = name => page.getByLabel(name, { exact: true });
	const original = [0.123456789, 0.02, 0.4];
	const preset = { pipeline: [
		{ filter: "duotone", params: { shadows: original, highlights: [1, 1, 1] } },
		{ filter: "whiteBalance" }, { filter: "filmGrain" },
	] };
	await field("Filter").waitFor();
	await click("JSON");
	const editor = page.locator(".cm-content");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(JSON.stringify(preset));
	async function read() {
		await click("JSON");
		await editor.click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.press("ControlOrMeta+c");
		return page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
	}
	await click("Friendly");
	assert.equal(await page.locator(".hint-color .parameter-label").first().innerText(), "shadows");
	await field("shadows HEX").focus();
	assert.deepEqual(await read(), preset);
	await click("Friendly");
	await field("highlights HEX").fill("#808000");
	await page.getByRole("button", { name: /Swap colors/ }).click();
	assert.equal(await field("shadows color").inputValue(), "#808000");
	await field("temperature slider").press("ArrowRight");
	assert.equal(await field("temperature").inputValue(), "0.01");
	await click("Reset temperature");
	await field("tint").fill("-0.12345");
	assert.equal(await field("seed").inputValue(), "1");
	await click("Generate another fixed seed");
	const rolled = Number(await field("seed").inputValue());
	assert.ok(rolled > 1 && rolled <= 2147483647);
	assert.equal(await page.locator(".friendly-array .dial").count(), 0);
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 844 });
		assert.ok(await page.locator(".friendly-hint").evaluateAll(rows =>
			rows.length === 5 && rows.every(row => row.scrollWidth <= row.clientWidth + 1)));
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	const { pipeline } = await read();
	const half = (128 / 255) ** 2.2;
	assert.deepEqual(pipeline[0].params, { shadows: [half, half, 0], highlights: original });
	assert.deepEqual(pipeline[1].params, { temperature: 0, tint: -0.12345 });
	assert.deepEqual(pipeline[2].params, { seed: rolled });
});

test("Unknown, missing and incompatible presentation hints keep numeric controls", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.route("**/wasm/engine.js", async route => {
		const response = await route.fetch();
		await route.fulfill({ response, body: await response.text() + `
			if (typeof window !== "undefined") {
				const factory = createEngine;
				createEngine = async options => {
					const engine = await factory(options);
					const call = engine.ccall;
					engine.ccall = (...args) => {
						const raw = call(...args);
						if (args[0] !== "get_filter_registry_json") return raw;
						const catalog = JSON.parse(raw);
						delete catalog.whiteBalance.params.temperature.uiHint;
						catalog.whiteBalance.params.tint.uiHint = "future";
						catalog.filmGrain.params.seed.uiHint = "color";
						return JSON.stringify(catalog);
					};
					return engine;
				};
			}` });
	});
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	for (const id of ["whiteBalance", "filmGrain"]) {
		await page.getByLabel("Filter", { exact: true }).selectOption(id);
		await page.getByRole("button", { name: "+ Add filter", exact: true }).click();
	}
	for (const name of ["temperature", "tint", "seed"]) {
		await page.getByRole("spinbutton", { name: name + " dial" }).waitFor();
	}
});

test("Point pads edit normalized coordinates independently and preserve the pipeline format", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ hasTouch: true, viewport: { width: 1400, height: 1060 } });
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	for (const id of ["chromaticAberration", "vignette"]) {
		await page.getByLabel("Filter", { exact: true }).selectOption(id);
		await click("+ Add filter");
	}
	const pads = page.getByRole("group", { name: "center pad" });
	await pads.last().waitFor();
	assert.equal(await pads.count(), 2);
	assert.equal(await page.getByLabel("amount", { exact: true }).last().inputValue(), "0.75");
	assert.equal(await page.getByLabel("radius", { exact: true }).inputValue(), "0.25");
	assert.equal(await page.getByLabel("softness", { exact: true }).inputValue(), "0.45");
	const pad = pads.first();
	const x = page.getByLabel("center X", { exact: true }).first();
	const y = page.getByLabel("center Y", { exact: true }).first();
	const box = await pad.boundingBox();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x - 12, box.y + box.height + 12);
	await page.mouse.up();
	assert.equal(await x.inputValue(), "0");
	assert.equal(await y.inputValue(), "1");
	await pad.dblclick({ position: { x: 10, y: 15 } });
	assert.equal(await x.inputValue(), "0.5");
	assert.equal(await y.inputValue(), "0.5");
	await pad.press("ArrowUp");
	assert.equal(await y.inputValue(), "0.49");
	await pad.press("Shift+ArrowRight");
	assert.equal(await x.inputValue(), "0.501");
	await pad.press("Home");
	assert.equal(await x.inputValue(), "0.5");
	await x.fill("0.123456");
	await y.fill("0.75");
	const second = await pads.last().boundingBox();
	await page.touchscreen.tap(Math.round(second.x + second.width / 4), Math.round(second.y + second.height / 4));
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("ControlOrMeta+c");
	const { pipeline } = await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
	assert.equal(pipeline[1].params.amount, 0.75);
	assert.equal(pipeline[1].params.radius, 0.25);
	assert.equal(pipeline[1].params.softness, Math.fround(0.45));
	assert.deepEqual(pipeline[0].params.center, [0.123456, 0.75]);
	for (const n of pipeline[1].params.center) assert.ok(Math.abs(n - 0.25) < 0.01);
	await click("Friendly");
	assert.equal(await x.inputValue(), "0.123456");
	await page.setViewportSize({ width: 390, height: 844 });
	assert.ok(await page.locator(".hint-point2D").evaluateAll(rows =>
		rows.length === 2 && rows.every(row => row.scrollWidth <= row.clientWidth + 1)));
});
