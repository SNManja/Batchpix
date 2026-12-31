const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("Config fills PPM backgrounds and PNG preserves alpha through Invert", async (t) => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.locator(".empty-batch").waitFor();
	await page.evaluate(async () => {
		const canvas = document.createElement("canvas");
		canvas.width = 3;
		canvas.height = 1;
		const ctx = canvas.getContext("2d");
		ctx.putImageData(new ImageData(new Uint8ClampedArray([
			0, 0, 0, 0, 255, 255, 255, 128, 255, 0, 0, 255,
		]), 3), 0, 0);
		const files = new DataTransfer();
		const blob = await new Promise(resolve => canvas.toBlob(resolve));
		files.items.add(new File([blob], "alpha.png", { type: "image/png" }));
		const input = document.querySelector('input[type="file"]');
		input.files = files.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await page.locator(".thumb").first().waitFor();
	await click("Friendly");
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await click("+ Add filter");
	await click("Config");
	await page.getByLabel("Background HEX").fill("#00FF00");
	async function processAs(format) {
		await page.locator(".friendly-output select").selectOption(format);
		await click("Process");
		const img = page.locator('img[alt="alpha.' + format + ' processed"]');
		await img.waitFor();
		return img.evaluate(async el => {
			await el.decode();
			const ctx = document.createElement("canvas").getContext("2d");
			ctx.drawImage(el, 0, 0);
			return Array.from(ctx.getImageData(0, 0, 3, 1).data);
		});
	}
	const png = await processAs("png");
	assert.deepEqual([png[3], png[7], png[11]], [0, 128, 255]);
	assert.deepEqual(png.slice(8), [0, 255, 255, 255]);
	await click("Enlarge alpha.png processed");
	const preview = page.locator("dialog[open] .preview-canvas img");
	await preview.waitFor();
	assert.ok(await preview.evaluate(el => getComputedStyle(el).backgroundImage.includes("conic-gradient")));
	await click("Close preview");
	const ppm = await processAs("ppm");
	assert.deepEqual(ppm.slice(0, 4), [0, 255, 0, 255]);
	assert.ok(Math.abs(ppm[5] - 185) <= 1);
});

test("Friendly exposes nine opt-in controls and Flip moves coverage before Pixelate", async (t) => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(10000);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.locator(".empty-batch").waitFor();
	await click("Friendly");
	async function add(filter) {
		await page.getByLabel("Filter", { exact: true }).selectOption(filter);
		await click("+ Add filter");
	}
	await add("mirror");
	const controls = [
		["blur", "blurAlpha"], ["gaussianBlur", "blurAlpha"], ["motionblur", "blurAlpha"],
		["median", "filterAlpha"], ["lofg", "includeAlphaEdges"], ["sobel", "includeAlphaEdges"],
		["bloom", "extendAlpha"], ["chromaticAberration", "extendAlpha"], ["pixelate", "pixelateAlpha"],
	];
	for (const [filter, name] of controls) {
		await add(filter);
		const card = page.locator(".friendly-card").last();
		const toggle = card.getByRole("switch", { name, exact: true });
		assert.equal(await toggle.getAttribute("aria-checked"), "false");
		await toggle.click();
		assert.equal(await toggle.getAttribute("aria-checked"), "true");
		if (filter !== "pixelate") await card.getByTitle("Remove filter").click();
	}
	await page.evaluate(async () => {
		const canvas = document.createElement("canvas");
		canvas.width = 10;
		canvas.height = 1;
		const ctx = canvas.getContext("2d");
		ctx.fillStyle = "red";
		ctx.fillRect(0, 0, 1, 1);
		const files = new DataTransfer();
		const png = await new Promise(resolve => canvas.toBlob(resolve));
		files.items.add(new File([png], "dot.png", { type: "image/png" }));
		const input = document.querySelector('input[type="file"]');
		input.files = files.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await page.locator(".thumb").first().waitFor();
	await click("Process");
	const pixels = await page.locator('img[alt="dot.png processed"]').evaluate(async el => {
		await el.decode();
		const ctx = document.createElement("canvas").getContext("2d");
		ctx.drawImage(el, 0, 0);
		return Array.from(ctx.getImageData(0, 0, 10, 1).data);
	});
	assert.deepEqual(pixels.slice(0, 32), Array(32).fill(0));
	assert.deepEqual(pixels.slice(32), [255, 0, 0, 128, 255, 0, 0, 128]);
});
