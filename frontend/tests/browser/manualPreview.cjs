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
