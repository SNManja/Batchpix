const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("The three Retro Console presets render distinct images through WASM", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(12000);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.locator(".empty-batch").waitFor();
	await page.locator('input[type="file"]').setInputFiles(resolve(__dirname, "../../../assets/exportedPics/bridge.png"));
	await page.locator(".thumb").first().waitFor();
	const images = new Set();
	let previous = "";
	for (const name of ["Game Boy Original", "Virtual Red", "Arcade CRT"]) {
		await click("Presets");
		await page.getByLabel("Search presets").fill("Retro Console");
		assert.equal(await page.locator(".preset-card").count(), 3);
		const card = page.locator(".preset-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
		await card.getByRole("button", { name: "Apply" }).click();
		await click("Close presets modal");
		const steps = await page.locator(".friendly-title strong").allTextContents();
		const mapping = name === "Arcade CRT" ? "Palette Mapping" : "Gradient Map";
		assert.deepEqual(steps, ["Pixelate", mapping, ...(name === "Game Boy Original" ? [] : ["CRT Screen"])]);
		if (name === "Arcade CRT") assert.equal(await page.locator(".palette-grid button").count(), 32);
		if (name === "Game Boy Original") {
			const colors = [];
			for (let i = 0; i < 4; i++) {
				await page.getByLabel("Selected stop").selectOption(String(i));
				colors.push(await page.getByLabel("Stop color", { exact: true }).inputValue());
			}
			assert.deepEqual(colors, ["#102d24", "#356348", "#91b749", "#d8e980"]);
		}
		assert.equal(await page.getByLabel("size", { exact: true }).last().inputValue(),
			await page.getByLabel("size", { exact: true }).first().inputValue());
		await click("Process");
		const selector = 'img[alt="bridge.png processed"]';
		await page.waitForFunction(([sel, old]) => {
			const img = document.querySelector(sel);
			return img?.naturalWidth && img.src !== old;
		}, [selector, previous]);
		const result = await page.locator(selector).evaluate(async img => {
			await img.decode();
			const canvas = document.createElement("canvas");
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			const context = canvas.getContext("2d");
			context.drawImage(img, 0, 0);
			const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
			const colors = new Set();
			for (let i = 0; i < pixels.length; i += 4) {
				if (pixels[i + 3]) colors.add(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
			}
			return { src: img.src, palette: [...colors].sort().join(",") };
		});
		previous = result.src;
		if (name === "Game Boy Original") assert.equal(result.palette.split(",").length, 4);
		images.add(result.palette);
	}
	assert.equal(images.size, 3);
});

test("Dynamic colors and movable gradient stops survive Friendly and JSON edits", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const field = name => page.getByLabel(name, { exact: true });
	const add = async name => { await field("Filter").selectOption(name); await click("+ Add filter"); };
	await add("gradientMap");
	const bar = page.locator(".gradient-bar");
	assert.notEqual(await bar.evaluate(e => getComputedStyle(e).backgroundImage), "none");
	await bar.click();
	assert.equal(await page.locator(".gradient-pin").count(), 5);
	const pin = page.locator(".gradient-pin").nth(2);
	const rect = await pin.boundingBox();
	await page.mouse.move(rect.x+7, rect.y+7);
	await page.mouse.down();
	await page.mouse.move(rect.x+20, rect.y+7);
	await page.mouse.up();
	assert.ok(Number(await field("Stop position").inputValue()) > .5);
	await field("Stop position").fill("0.4321");
	await field("Stop HEX").fill("#FF0000");
	assert.equal(await field("Dithering").count(), 0);
	await click("Nearest");
	await field("Dithering").selectOption("atkinson");
	await click("+ Stop");
	await click("Remove stop");
	await add("paletteMapping");
	await field("Load palette").selectOption("Pocket Green");
	await click("+ Color");
	await field("Palette HEX").fill("#0000FF");
	await click("Color 2");
	await click("Remove color");
	for (const width of [1280,390]) {
		await page.setViewportSize({ width, height: 830 });
		assert.ok(await page.locator(".collection-control").evaluateAll(nodes =>
			nodes.length === 2 && nodes.every(el => el.scrollWidth <= el.clientWidth + 1)));
	}
	await page.setViewportSize({ width: 1280, height: 830 });
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("ControlOrMeta+c");
	const {pipeline} = await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
	assert.equal(pipeline[0].params.gradient.length,5);
	assert.deepEqual(pipeline[0].params.gradient[2], {position:.4321, color:[1,0,0]});
	assert.equal(pipeline[0].params.interpolation.type, "nearest");
	assert.equal(pipeline[0].params.interpolation.params.dithering.type, "atkinson");
	assert.equal(pipeline[1].params.palette.length,4);
	assert.deepEqual(pipeline[1].params.palette[3],[0,0,1]);
	await click("Friendly");
	assert.equal(await page.locator(".gradient-pin").count(),5);
	assert.equal(await page.locator(".palette-grid button").count(),4);
});

test("Custom levels and active dithering options survive the JSON round trip", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const field = name => page.getByLabel(name, { exact: true });
	await field("Filter").selectOption("posterize");
	await click("+ Add filter");
	await click("Custom");
	await click("+ Level");
	await field("Level 3").fill("0.4");
	await click("Remove level 2");
	await click("Uniform");
	await click("Custom");
	assert.equal(await field("Level 2").inputValue(), "0.4");
	await field("Dithering").selectOption("bayer");
	await field("size").fill("3");
	await click("Dithering");
	assert.equal(await field("size").isVisible(), false);
	assert.equal(await field("Dithering").inputValue(), "bayer");
	await click("Dithering");
	assert.equal(await field("size").inputValue(), "3");
	await click("Quantization");
	assert.equal(await field("Level 2").isVisible(), false);
	await click("Quantization");
	assert.equal(await field("Level 2").inputValue(), "0.4");
	await page.setViewportSize({ width: 390, height: 820 });
	assert.ok(await page.locator(".param-selector, .collection-control").evaluateAll(nodes =>
		nodes.length === 3 && nodes.every(n => n.scrollWidth <= n.clientWidth + 1)));
	await page.setViewportSize({ width: 1280, height: 820 });
	await field("Dithering").selectOption("floydSteinberg");
	assert.equal(await field("size").count(), 0);
	await field("Dithering").selectOption("bayer");
	assert.equal(await field("size").inputValue(), "3");
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("ControlOrMeta+c");
	const {pipeline} = await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
	assert.deepEqual(pipeline[0].params.quantization, {type:"custom", params:{levels:[0,.4,.75,1]}});
	assert.deepEqual(pipeline[0].params.dithering, {type:"bayer", params:{amount:1, levels:2, size:3}});
	await click("Friendly");
	assert.equal(await field("Level 2").inputValue(), "0.4");
});
