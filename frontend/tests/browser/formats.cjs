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
	let reference;
	for (const format of ["jpg", "jpeg", "jpe", "jfif"]) {
		await select.selectOption(format);
		await page.getByRole("button", { name: "Process", exact: true }).click();
		const bytes = await page.locator('img[alt="gray.' + format + ' processed"]').evaluate(async img =>
			Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
		assert.equal(String.fromCharCode(...bytes.slice(6, 10)), "JFIF");
		reference ??= bytes;
		assert.deepEqual(bytes, reference);
	}
});
