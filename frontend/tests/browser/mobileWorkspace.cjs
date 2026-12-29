const loadImages = require("./imageFixtures.cjs");
const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("Mobile pipeline opens over the preview and preserves edits across resizes", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	const button = name => page.getByRole("button", { name, exact: true });
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page, ["bridge.png", "capuchin.png", "thinking.jpeg"]);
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
		await button("Images").waitFor();
		assert.equal(await radius.inputValue(), "0.35");
		const processButton = await button("Process").boundingBox();
		assert.ok(processButton.y + processButton.height <= height);
		await button("Images").tap();
		await button("Pipeline").waitFor();
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await button("Enlarge capuchin.png original").waitFor();
	await button("Enlarge capuchin.png processed").waitFor();
	assert.equal(await radius.inputValue(), "0.35");
	assert.equal(await button("Pipeline").count(), 0);
});

test("Swipes select adjacent photos in the viewer and fullscreen without changing comparison mode", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	page.setDefaultTimeout(12000);
	const session = await page.context().newCDPSession(page);
	const button = name => page.getByRole("button", { name, exact: true });
	async function swipe(dx, dy = 0, fingers = 1) {
		const points = Array.from({ length: fingers }, (_, id) => ({ x: 190, y: 380 + id * 50, id }));
		await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
		for (let i = 1; i <= 6; i++) {
			await page.waitForTimeout(25);
			await session.send("Input.dispatchTouchEvent", { type: "touchMove",
				touchPoints: points.map(p => ({ ...p, x: p.x + dx * i / 6, y: p.y + dy * i / 6 })) });
		}
		await page.waitForTimeout(100);
		await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		await page.waitForTimeout(100);
	}
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page, ["bridge.png", "capuchin.png", "thinking.jpeg"]);
	await button("Enlarge bridge.png original").waitFor();
	await swipe(-110);
	await button("Enlarge capuchin.png original").tap();
	const dialog = page.locator("dialog[open]");
	await dialog.waitFor();
	await swipe(110);
	await dialog.getByText("bridge.png").waitFor();
	await button("Close preview").tap();
	await button("Pipeline").tap();
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await button("+ Add filter").tap();
	await button("Preview").tap();
	await button("Enlarge bridge.png preview").waitFor();
	await swipe(-110);
	await button("Enlarge capuchin.png original").waitFor();
	await swipe(110);
	await button("Enlarge bridge.png original").waitFor();
	assert.equal(await button("Discard preview").count(), 0);
	await button("Pipeline").tap();
	await button("Process").tap();
	await button("Enlarge bridge.png processed").waitFor();
	await swipe(-110);
	await button("Enlarge capuchin.png processed").waitFor();
	await button("Original").tap();
	await swipe(110);
	await button("Enlarge bridge.png original").waitFor();
	for (const gesture of [[110], [-20], [-60, 110], [-110, 0, 2]]) {
		await swipe(...gesture);
		assert.equal(await button("bridge.png").getAttribute("aria-pressed"), "true");
	}
	await button("thinking.jpeg").tap();
	await swipe(-110);
	assert.equal(await button("thinking.jpeg").getAttribute("aria-pressed"), "true");
});
