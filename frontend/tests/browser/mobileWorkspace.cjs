const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("Mobile pipeline opens over the preview and preserves edits across resizes", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	const button = name => page.getByRole("button", { name, exact: true });
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await button("capuchin.png").tap();
	await button("Pipeline").tap();
	await page.getByLabel("Filter", { exact: true }).selectOption("vignette");
	await button("+ Add filter").tap();
	const radius = page.getByLabel("radius", { exact: true });
	await radius.fill("0.35");
	await button("Process").tap();
	await button("Pipeline").waitFor();
	await button("Original").tap();
	await button("Enlarge capuchin.png original").waitFor();
	await button("Processed").tap();
	await button("Enlarge capuchin.png processed").waitFor();
	for (const [width, height] of [[320, 568], [844, 390]]) {
		await page.setViewportSize({ width, height });
		await button("Pipeline").tap();
		await button("Preview").waitFor();
		assert.equal(await radius.inputValue(), "0.35");
		const processButton = await button("Process").boundingBox();
		assert.ok(processButton.y + processButton.height <= height);
		await button("Preview").tap();
		await button("Pipeline").waitFor();
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await button("Enlarge capuchin.png original").waitFor();
	await button("Enlarge capuchin.png processed").waitFor();
	assert.equal(await radius.inputValue(), "0.35");
	assert.equal(await button("Pipeline").count(), 0);
});
