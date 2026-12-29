const loadImages = require("./imageFixtures.cjs");
// Run against the standalone demo with Playwright and Chromium installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { resolve } = require("node:path");
const { readFile } = require("node:fs/promises");
const saveZip = require("./saveZip.cjs");

test("only selected images own preview URLs throughout a WASM batch", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	page.setDefaultTimeout(15000);
	await page.addInitScript(() => {
		const urls = new Map();
		const create = URL.createObjectURL.bind(URL);
		const revoke = URL.revokeObjectURL.bind(URL);
		URL.createObjectURL = blob => {
			const url = create(blob);
			if (blob instanceof File || blob.type.startsWith("image/")) urls.set(url, blob);
			return url;
		};
		URL.revokeObjectURL = url => {
			urls.delete(url);
			revoke(url);
		};
		window.previewURLs = urls;
	});
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const count = n => page.waitForFunction(n => window.previewURLs.size === n, n);
	const clear = async () => {
		await click("Clear");
		await click("Yes, delete all");
		await count(0);
		assert.equal(await page.locator(".thumb").count(), 0);
	};
	const select = async (name, n) => {
		await page.locator('.thumb[title="' + name + '"]').click();
		await page.waitForFunction(({ name, n }) => {
			const previews = [...document.querySelectorAll(".image-slot-img")];
			return previews.length === n && previews[0].alt === name + " original" &&
				previews.every(img => img.naturalWidth && window.previewURLs.has(img.src));
		}, { name, n });
		await count(n);
	};
	const fullscreen = async index => {
		const trigger = page.locator(".preview-trigger").nth(index);
		const url = await trigger.locator("img").getAttribute("src");
		await trigger.click();
		const modal = page.locator("dialog[open]");
		assert.equal(await modal.locator("img").getAttribute("src"), url);
		if (index) await page.keyboard.press("Escape");
		else await modal.getByRole("button", { name: "Close preview", exact: true }).click();
		await modal.waitFor({ state: "hidden" });
	};
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	await loadImages(page, require("node:fs").readdirSync(resolve(__dirname, "../../../assets/exportedPics")));
	assert.equal(await page.locator(".thumb").count(), 9);
	await count(1);
	const thumbs = page.locator(".thumb");
	const selected = () => page.locator(".thumb[aria-pressed=true]").textContent();
	assert.equal(await selected(), await thumbs.first().textContent());
	await page.keyboard.press("ArrowRight");
	assert.equal(await selected(), await thumbs.nth(1).textContent());
	await page.locator(".preview-trigger").first().click();
	await page.keyboard.press("ArrowLeft");
	await page.locator("dialog[open] img").waitFor();
	assert.equal(await selected(), await thumbs.first().textContent());
	await page.keyboard.press("Escape");
	for (const name of await page.locator(".thumb").allTextContents()) await select(name, 1);
	await fullscreen(0);
	await clear();
	await t.diagnostic("All examples and fullscreen passed");

	const fixture = name => resolve(__dirname, "../../../assets/exportedPics", name);
	const upload = files => page.locator('input[type="file"]').setInputFiles(files);
	const names = ["bridge.png", "thinking.jpeg", "miles.ppm"];
	await upload(names.map(fixture));
	await page.locator(".thumb").nth(2).waitFor();
	await upload([fixture("bridge.png")]);
	await page.getByText("Image already loaded", { exact: true }).waitFor();
	await upload([{ name: "bad.ppm", mimeType: "image/x-portable-pixmap", buffer: Buffer.from("P6") }]);
	await page.getByText("Invalid PPM skipped", { exact: true }).waitFor();
	assert.equal(await page.locator(".thumb").count(), 3);
	await count(1);
	await select(names[0], 1);
	// Hold a real PPM conversion until another original has already rendered.
	await page.evaluate(() => {
		const encode = HTMLCanvasElement.prototype.toBlob;
		HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
			HTMLCanvasElement.prototype.toBlob = encode;
			encode.call(this, blob => { window.finishPreview = () => callback(blob); }, ...args);
		};
	});
	await click(names[2]);
	await page.waitForFunction(() => !!window.finishPreview);
	await select(names[1], 1);
	await page.evaluate(() => window.finishPreview());
	await count(1);
	assert.equal(await page.locator(".image-slot-img").getAttribute("alt"), "thinking.jpeg original");
	await t.diagnostic("Late PPM completion did not replace the JPEG or leak a URL");
	await page.locator('select[aria-label="Filter"]').selectOption("invert");
	await click("+ Add filter");
	await click("Process");
	await count(2);
	for (const name of names) {
		await select(name, 2);
		await fullscreen(0);
		await fullscreen(1);
	}
	await t.diagnostic("Mixed upload, duplicate, invalid PPM, invert and both fullscreen views passed");

	await page.locator(".friendly-output select").selectOption("png");
	await click("Process");
	await page.locator('img[alt="miles.png processed"]').waitFor();
	await count(2);
	await page.evaluate(() => {
		const buttons = document.querySelectorAll(".thumb");
		for (let i = 0; i < 30; i++) buttons[i % 3].click();
		buttons[1].click();
	});
	await select(names[1], 2);
	await click("Remove thinking.jpeg");
	await select(names[2], 2);
	const zip = await saveZip(page);
	assert.deepEqual(Object.keys(zip.files).filter(name => !name.includes("/")).sort(), ["bridge.png", "miles.png"]);
	await clear();
	await t.diagnostic("Reprocessing, rapid selection, removal and ZIP contents passed");

	const buffer = await readFile(fixture("bridge.png"));
	await upload(Array.from({ length: 100 }, (_, i) => ({ name: i + ".png", mimeType: "image/png", buffer })));
	await page.locator(".thumb").nth(99).waitFor();
	await count(1);
	await select("99.png", 1);
	await select("0.png", 1);
	await click("Process");
	await count(2);
	await select("99.png", 2);
	await select("50.png", 2);
	await t.diagnostic("100 PNGs processed with only two active preview URLs");
	await clear();
	assert.deepEqual(errors, []);
});
