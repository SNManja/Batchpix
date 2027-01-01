const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadImages = require("./imageFixtures.cjs");

async function setup(t) {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(5000);
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	t.after(() => assert.deepEqual(errors, []));
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const button = name => page.getByRole("button", { name, exact: true });
	const click = name => button(name).click();
	const add = async id => {
		await page.getByLabel("Filter", { exact: true }).selectOption(id);
		await click("+ Add filter");
	};
	return { page, button, click, add, cards: page.locator(".friendly-card") };
}

test("History crosses editor modes, restores invalid JSON and branches", async t => {
	const { page, button, click, add, cards } = await setup(t);
	assert.ok(await button("Undo").isDisabled());
	await add("invert");
	await click("JSON");
	const editor = page.locator(".cm-content");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText('{"pipeline":[');
	await page.waitForTimeout(700);
	await page.keyboard.insertText('{"filter":"blur"}]}');
	await click("Friendly");
	await add("invert");
	await click("Undo");
	assert.equal(await cards.count(), 1);
	await page.keyboard.press("ControlOrMeta+z");
	await editor.waitFor();
	assert.equal(await editor.innerText(), '{"pipeline":[');
	await page.keyboard.press("ControlOrMeta+z");
	assert.match(await editor.innerText(), /invert/);
	await page.keyboard.press("ControlOrMeta+Shift+z");
	assert.equal(await editor.innerText(), '{"pipeline":[');
	await page.keyboard.press("ControlOrMeta+y");
	await click("Friendly");
	await add("mirror");
	assert.ok(await button("Redo").isDisabled());
	page.once("dialog", dialog => dialog.accept());
	await click("Clear pipeline");
	await click("Undo");
	assert.equal(await cards.count(), 2);
});

test("One undo per drag or numeric edit, with card state preserved", async t => {
	const { page, click, add, cards } = await setup(t);
	await add("vignette");
	const dial = page.locator(".dial-face").first();
	const original = await dial.getAttribute("aria-valuenow");
	const box = await dial.boundingBox();
	await page.mouse.move(box.x + 10, box.y + 10);
	await page.mouse.down();
	await page.mouse.move(box.x + 10, box.y - 50, { steps: 12 });
	await page.mouse.up();
	assert.notEqual(await dial.getAttribute("aria-valuenow"), original);
	await click("Undo");
	assert.equal(await dial.getAttribute("aria-valuenow"), original);
	const input = page.locator(".dial input").first();
	await input.fill("0.3");
	await input.fill("0.4");
	await page.keyboard.press("ControlOrMeta+z");
	assert.equal(Number(await input.inputValue()), Number(original));
	const pad = page.locator(".point-pad").first();
	const x = page.getByLabel("center X", { exact: true }).first();
	const initialX = await x.inputValue();
	const rect = await pad.boundingBox();
	await page.mouse.move(rect.x + rect.width / 4, rect.y + 10);
	await page.mouse.down();
	await page.mouse.move(rect.x + rect.width * .75, rect.y + 20, { steps: 8 });
	await page.mouse.up();
	assert.notEqual(await x.inputValue(), initialX);
	await click("Undo");
	assert.equal(await x.inputValue(), initialX);
	await cards.first().locator(".friendly-title").click();
	await cards.first().locator('[title="Duplicate filter"]').click();
	await click("Undo");
	await click("Redo");
	assert.equal(await cards.count(), 2);
	assert.equal(await cards.first().locator(".friendly-title").getAttribute("aria-expanded"), "false");
});

test("Undo refreshes the live preview", async t => {
	const { page, click, add } = await setup(t);
	await loadImages(page);
	await page.getByRole("switch", { name: "Live Preview" }).check();
	await add("invert");
	const preview = page.locator('img[alt="bridge.png preview"]');
	await preview.waitFor();
	await add("mirror");
	const current = await preview.getAttribute("src");
	await page.waitForFunction(src => document.querySelector('img[alt="bridge.png preview"]')?.src !== src, current);
	await preview.waitFor();
	const changed = await preview.getAttribute("src");
	await click("Undo");
	await page.waitForFunction(src => document.querySelector('img[alt="bridge.png preview"]')?.src !== src, changed);
	await preview.waitFor();
});

test("History navigation never launches Auto Process", async t => {
	const { page, click, add, cards } = await setup(t);
	await loadImages(page);
	await add("invert");
	await add("mirror");
	await page.getByLabel("Automation mode").selectOption("process");
	await page.getByRole("switch", { name: "Auto Process" }).check();
	for (const direction of ["Undo", "Redo"]) {
		await click(direction);
		await page.waitForTimeout(800);
		assert.equal(await cards.count(), direction === "Undo" ? 1 : 2);
		assert.equal(await page.locator('img[alt$=" processed"]').count(), 0);
	}
});

test("JSON typing is one edit across repeated editor switches without late updates", async t => {
	const { page, click, add } = await setup(t);
	await add("invert");
	await click("JSON");
	const editor = page.locator(".cm-content");
	const before = await editor.innerText();
	await editor.click();
	await page.keyboard.press("ControlOrMeta+End");
	await page.keyboard.type("   ");
	await click("Friendly");
	await click("JSON");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+z");
	await page.waitForTimeout(650);
	assert.equal(await editor.innerText(), before);
	await page.keyboard.press("ControlOrMeta+y");
	assert.equal(await editor.innerText(), before + "   ");
});

for (const mobile of [false, true]) {
	test("History jumps and branches on " + (mobile ? "mobile" : "desktop"), async t => {
		const { page, click, add, cards, button } = await setup(t);
		if (mobile) {
			await page.setViewportSize({width: 320, height: 640});
			await click("Pipeline");
		}
		await add("invert");
		await add("mirror");
		await add("blur");
		await click("History");
		const list = page.getByRole("listbox", { name: "Pipeline history" });
		const options = list.getByRole("option");
		await list.waitFor();
		await options.first().waitFor();
		const bounds = await list.boundingBox();
		assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width);
		assert.equal(await options.count(), 4);
		await options.nth(1).click();
		assert.equal(await cards.count(), 1);
		assert.equal(await options.nth(1).getAttribute("aria-selected"), "true");
		await page.keyboard.press("ArrowDown");
		assert.equal(await cards.count(), 2);
		await page.keyboard.press("Home");
		assert.equal(await cards.count(), 0);
		await page.keyboard.press("End");
		assert.equal(await cards.count(), 3);
		await page.keyboard.press("ArrowUp");
		await page.keyboard.press("Escape");
		await list.waitFor({state: "hidden"});
		await add("invert");
		assert.ok(await button("Redo").isDisabled());
		await click("History");
		await list.waitFor();
		await options.first().waitFor();
		assert.equal(await options.count(), 4);
		assert.match(await options.last().innerText(), /invert/i);
		await page.mouse.click(2, 2);
		await list.waitFor({state: "hidden"});
	});
}
