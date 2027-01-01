const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadImages = require("./imageFixtures.cjs");

for (const mobile of [false, true]) {
	test("Manual Preview is temporary on " + (mobile ? "mobile" : "desktop"), async t => {
		const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
		t.after(() => browser.close());
		const page = await browser.newPage(mobile ? {
			viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true,
		} : {});
		page.setDefaultTimeout(8000);
		const button = name => page.getByRole("button", { name, exact: true });
		const click = name => button(name).click();
		const countSessions = expected => page.waitForFunction(async expected => {
			const root = await navigator.storage.getDirectory();
			const sessions = await root.getDirectoryHandle("batchpix-sessions", { create: true });
			let count = 0;
			for await (const name of sessions.keys()) if (name.startsWith("batch-")) count++;
			return count === expected;
		}, expected);
		await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
		await loadImages(page, ["bridge.png", "capuchin.png"]);
		if (mobile) await click("Pipeline");
		await page.getByLabel("Filter", { exact: true }).selectOption("invert");
		await click("+ Add filter");
		await click("Preview");
		await button("Enlarge bridge.png preview").waitFor();
		await countSessions(1);
		if (mobile) await click("capuchin.png");
		else await page.keyboard.press("ArrowRight");
		await countSessions(0);
		await click("bridge.png");
		assert.equal(await button("Enlarge bridge.png preview").count(), 0);
		if (mobile) await click("Pipeline");
		await click("Process");
		await button("Enlarge bridge.png processed").waitFor();
		if (mobile) await click("Pipeline");
		await click("Preview");
		await button("Enlarge bridge.png preview").waitFor();
		await countSessions(2);
		await click("Discard preview");
		await button("Enlarge bridge.png processed").waitFor();
		await countSessions(1);
		if (mobile) await click("Pipeline");
		await click("Preview");
		await button("Enlarge bridge.png preview").waitFor();
		await click("capuchin.png");
		await click("bridge.png");
		await button("Enlarge bridge.png processed").waitFor();
		await countSessions(1);
	});
}

test("Tooltips explain temporary and batch actions, Live Preview follows selection", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(6000);
	const button = name => page.getByRole("button", { name, exact: true });
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page, ["bridge.png", "capuchin.png"]);
	for (const [name, text] of [["Preview", "only the selected image"], ["Process", "entire batch"]]) {
		await button(name).hover();
		await page.getByRole("tooltip").filter({ hasText: text }).waitFor();
	}
	await page.mouse.move(0, 0);
	await button("Preview").focus();
	await page.keyboard.press("Tab");
	await page.getByRole("tooltip").filter({ hasText: "entire batch" }).waitFor();
	await page.keyboard.press("Escape");
	await page.getByRole("tooltip").waitFor({ state: "hidden" });
	await page.getByRole("switch", { name: "Live Preview" }).check();
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await button("+ Add filter").click();
	await button("Enlarge bridge.png preview").waitFor();
	await button("capuchin.png").click();
	await button("Enlarge capuchin.png preview").waitFor();
	await page.getByLabel("Automation mode").selectOption("process");
	await button("bridge.png").click();
	await page.waitForTimeout(600);
	assert.equal(await page.locator('img[alt$=" processed"]').count(), 0);
	await page.reload();
	await page.getByRole("switch", { name: "Auto Process" }).waitFor();
	assert.ok(await page.getByRole("switch").isChecked());
});

test("The eye bypasses a filter in Live Preview and preserves the step in JSON", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(12000);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await click("+ Add filter");
	const eye = page.locator(".friendly-card button[aria-pressed]");
	await page.getByRole("switch", { name: "Live Preview" }).check();
	await eye.click();
	const preview = page.locator('img[alt="bridge.png preview"]');
	const sample = image => image.evaluate(async img => {
		await img.decode();
		const ctx = document.createElement("canvas").getContext("2d");
		ctx.drawImage(img, 0, 0, 8, 8);
		return Array.from(ctx.getImageData(0, 0, 8, 8).data);
	});
	assert.deepEqual(await sample(preview), await sample(page.locator('img[alt="bridge.png original"]')));
	await click("JSON");
	assert.deepEqual(JSON.parse(await page.locator(".cm-content").innerText()).pipeline[0].enabled, false);
	await click("Friendly");
	assert.equal(await eye.getAttribute("aria-pressed"), "false");
	const previous = await preview.getAttribute("src");
	await eye.click();
	await page.waitForFunction(src => document.querySelector('img[alt="bridge.png preview"]')?.src !== src, previous);
	assert.notDeepEqual(await sample(preview), await sample(page.locator('img[alt="bridge.png original"]')));
});
