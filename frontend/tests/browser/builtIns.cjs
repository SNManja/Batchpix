const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("Built-in photo and document presets process through WASM", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(12000);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.locator(".empty-batch").waitFor();
	await page.locator('input[type="file"]').setInputFiles(resolve(__dirname, "../../../assets/exportedPics/bridge.png"));
	await page.locator(".thumb").first().waitFor();
	const results = new Set();
	let previous = { src: "" };
	for (const name of ["Document scan", "Cinematic teal & orange"]) {
		await click("Presets");
		const cards = page.locator(".preset-card");
		assert.equal(await cards.count(), 16);
		const card = cards.filter({ has: page.getByRole("heading", { name, exact: true }) });
		await card.getByRole("button", { name: "Apply" }).click();
		await click("Close presets modal");
		await click("Process");
		const selector = 'img[alt="bridge.png processed"]';
		await page.waitForFunction(([sel, old]) => {
			const img = document.querySelector(sel);
			return img?.naturalWidth && img.src !== old;
		}, [selector, previous.src]);
		const result = await page.locator(selector).evaluate(async img => {
			const blob = await (await fetch(img.src)).blob();
			const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
			return { src: img.src, hash: String(new Uint8Array(hash)) };
		});
		previous = result;
		results.add(result.hash);
	}
	assert.equal(results.size, 2);
});
