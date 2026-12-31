const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("All six Retro Console presets render distinct images through WASM", async t => {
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
	for (const name of ["Pocket Green", "Pocket Silver", "Virtual Red", "Cartridge 8", "Arcade 16", "Pocket Color"]) {
		await click("Presets");
		await page.getByLabel("Search presets").fill("Retro Console");
		assert.equal(await page.locator(".preset-card").count(), 6);
		const card = page.locator(".preset-card").filter({ has: page.getByRole("heading", { name, exact: true }) });
		await card.getByRole("button", { name: "Apply" }).click();
		await click("Close presets modal");
		assert.equal(await page.getByLabel("palette", { exact: true }).inputValue(), name);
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
		if (name === "Pocket Green" || name === "Pocket Silver") assert.equal(result.palette.split(",").length, 4);
		images.add(result.palette);
	}
	assert.equal(images.size, 6);
});
