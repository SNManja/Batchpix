const { chromium } = require("playwright");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const assert = require("node:assert/strict");

test("JPEG aliases and binary PGM load and convert to BMP, TGA and PGM", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	const jpeg = readFileSync(resolve(__dirname, "../../../assets/exportedPics/thinking.jpeg"));
	await page.locator('input[type="file"]').setInputFiles([
		{ name: "gray.PGM", mimeType: "image/x-portable-graymap", buffer: Buffer.from("P5\n3 1\n255\nabc") },
		{ name: "photo.JFIF", mimeType: "image/jpeg", buffer: jpeg },
		{ name: "other.jpe", mimeType: "image/jpeg", buffer: jpeg },
	]);
	await page.locator('.thumb[title="gray.pgm"]').click();
	const pixels = async alt => page.locator('img[alt="' + alt + '"]').evaluate(async img => {
		await img.decode();
		const ctx = document.createElement("canvas").getContext("2d");
		ctx.drawImage(img, 0, 0);
		return Array.from(ctx.getImageData(0, 0, 3, 1).data);
	});
	const select = page.locator(".friendly-output select");
	assert.deepEqual(await select.locator("optgroup").evaluateAll(groups =>
		groups.map(group => [group.label, ...Array.from(group.children, option => option.value)])), [
		["JPEG", "jpg", "jpeg", "jpe", "jfif"],
		["WebP", "webp"],
		["PNG", "png"],
		["Bitmap", "bmp", "tga"],
		["Netpbm", "ppm", "pgm"],
	]);
	const expected = [97,97,97,255,98,98,98,255,99,99,99,255];
	assert.deepEqual(await pixels("gray.pgm original"), expected);
	for (const format of ["bmp", "tga", "pgm"]) {
		await select.selectOption(format);
		await page.getByRole("button", { name: "Process", exact: true }).click();
		assert.deepEqual(await pixels("gray." + format + " processed"), expected);
	}
	const config = page.getByRole("button", { name: "Config", exact: true });
	await config.click();
	const slider = page.getByRole("slider", { name: "JPEG quality" });
	assert.equal(await slider.count(), 0);
	await select.selectOption("jpg");
	assert.equal(await slider.inputValue(), "90");
	await slider.fill("42");
	assert.equal(await slider.inputValue(), "42");
	await config.click();
	let reference;
	for (const format of ["jpg", "jpeg", "jpe", "jfif"]) {
		await select.selectOption(format);
		await page.getByRole("button", { name: "Process", exact: true }).click();
		const bytes = await page.locator('img[alt="gray.' + format + ' processed"]').evaluate(async img =>
			Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
		assert.equal(String.fromCharCode(...bytes.slice(6, 10)), "JFIF");
		// stb starts the first quantization table with 19 at quality 42.
		assert.equal(bytes[25], 19);
		reference ??= bytes;
		assert.deepEqual(bytes, reference);
	}
	await page.locator('input[type="file"]:enabled').setInputFiles([
		{ name: "photo.jpg", mimeType: "image/jpeg", buffer: jpeg },
	]);
	await page.locator(".friendly-output select:disabled").waitFor();
	assert.equal(await select.inputValue(), "auto");
});

test("WebP mode, quality, alpha and round trip in WASM", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	const bytes = await page.evaluate(async () => {
		const canvas = document.createElement("canvas");
		canvas.width = 3;
		canvas.height = 1;
		const context = canvas.getContext("2d");
		context.putImageData(new ImageData(new Uint8ClampedArray([
			0, 0, 0, 0, 0, 255, 0, 128, 255, 0, 0, 255,
		]), 3, 1), 0, 0);
		const blob = await new Promise(resolve => canvas.toBlob(resolve));
		return Array.from(new Uint8Array(await blob.arrayBuffer()));
	});
	const upload = page.locator('input[type="file"]:enabled');
	await upload.setInputFiles([{ name: "alpha.png", mimeType: "image/png", buffer: Buffer.from(bytes) }]);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const select = page.locator(".friendly-output select");
	await select.selectOption("webp");
	await click("Config");
	const mode = page.getByLabel("WebP mode");
	const quality = page.getByLabel("WebP quality");
	assert.equal(await mode.inputValue(), "lossy");
	assert.equal(await quality.inputValue(), "80");
	await quality.fill("25");
	await click("Process");
	const processed = page.locator('img[alt="alpha.webp processed"]');
	const read = async img => Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer()));
	const lossy = await processed.evaluate(read);
	assert.equal(String.fromCharCode(...lossy.slice(8, 12)), "WEBP");
	assert.ok(Buffer.from(lossy).includes("VP8 "));
	const first = await processed.getAttribute("src");
	await mode.selectOption("lossless");
	assert.equal(await quality.count(), 0);
	await click("Process");
	await page.waitForFunction(old => {
		const img = document.querySelector('img[alt="alpha.webp processed"]');
		return img && img.src !== old && img.naturalWidth === 3;
	}, first);
	const lossless = await processed.evaluate(read);
	assert.equal(String.fromCharCode(...lossless.slice(12, 16)), "VP8L");
	await upload.setInputFiles([{ name: "copy.WEBP", mimeType: "image/webp", buffer: Buffer.from(lossless) }]);
	await page.locator('.thumb[title="copy.webp"]').click();
	await select.selectOption("png");
	await click("Process");
	const rgba = await page.locator('img[alt="copy.png processed"]').evaluate(async img => {
		await img.decode();
		const ctx = document.createElement("canvas").getContext("2d");
		ctx.drawImage(img, 0, 0);
		return Array.from(ctx.getImageData(0, 0, 3, 1).data);
	});
	assert.deepEqual(rgba, [0, 0, 0, 0, 0, 255, 0, 128, 255, 0, 0, 255]);
});
