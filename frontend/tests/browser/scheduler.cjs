const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");

test("validation gates all I/O, single-image scheduling and cancellation", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(20000);
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	// Observe the actual module without exposing the engine in production.
	await page.route("**/wasm/engine.js", async route => {
		const response = await route.fetch();
		await route.fulfill({ response, body: await response.text() + `
			if (typeof window !== "undefined") {
				const factory = createEngine;
				createEngine = async options => {
					const module = await factory(options);
					const { FS, createPipeline, processImage } = module;
					const list = dir => FS.analyzePath(dir).exists
						? FS.readdir(dir).filter(n => ![".", "..", "stats"].includes(n)) : [];
					window.scratch = () => [list("/pics"), list("/output"), list("/output/stats")];
					window.trace = { validated: 0, images: [], released: 0 };
					module.createPipeline = (...args) => {
						trace.validated++;
						const result = createPipeline(...args);
						if (result.pipeline) {
							const release = result.pipeline.delete.bind(result.pipeline);
							result.pipeline.delete = () => { trace.released++; release(); };
						}
						return result;
					};
					module.processImage = (pipeline, name, callback) => {
						trace.images.push({ name, scratch: scratch() });
						processImage(pipeline, name, error => {
							if (window.pauseAt === name) window.resume = () => callback(error);
							else callback(error);
						});
					};
					return module;
				};
			}` });
	});
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const idle = () => page.getByRole("button", { name: "Process", exact: true, disabled: false }).waitFor();
	await page.locator(".empty-batch").waitFor();
	const upload = files => page.locator('input[type="file"]').setInputFiles(files);
	const buffer = await readFile(resolve(__dirname, "../../../assets/exportedPics/bridge.png"));
	const names = Array.from({ length: 10 }, (_, i) => i + ".png");
	await upload(names.map(name => ({ name, mimeType: "image/png", buffer })));
	await click(names[0]);
	assert.deepEqual(await page.evaluate(() => scratch()), [[], [], []]);
	await page.getByRole("button", { name: "JSON", exact: true }).click();
	async function edit(config) {
		await page.locator(".cm-content").click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.insertText(JSON.stringify(config));
	}
	async function start(config) {
		await edit(config);
		await click("Process");
	}
	await start({ pipeline: [{ filter: "blur", params: { size: 4 } }] });
	await page.getByText("Pipeline rejected", { exact: true }).waitFor();
	assert.deepEqual(await page.evaluate(() => trace), { validated: 1, images: [], released: 0 });
	await start({ pipeline: [{ filter: "blur", params: { stride: 2 } }, { filter: "alphaBlending" }] });
	await page.getByText(/Requires original dimensions.*stride to 1 at step 1/).waitFor();
	assert.deepEqual(await page.evaluate(() => trace), { validated: 2, images: [], released: 0 });
	assert.deepEqual(await page.evaluate(() => scratch()), [[], [], []]);
	await start({ pipeline: [], output_extension: "ppm" });
	await page.locator('img[alt="0.ppm processed"]').waitFor();
	await idle();
	const completed = await page.evaluate(() => trace);
	assert.equal(completed.validated, 3);
	assert.equal(completed.released, 1);
	assert.deepEqual(completed.images, names.map(name => ({ name, scratch: [[name], [], []] })));
	assert.deepEqual(await page.evaluate(() => scratch()), [[], [], []]);
	await page.evaluate(() => { window.pauseAt = "1.png"; });
	await start({ pipeline: [{ filter: "invert" }] });
	await page.waitForFunction(() => !!window.resume);
	await page.getByText("Processing 1 / 10").waitFor();
	await page.locator('img[alt="0.png processed"]').waitFor();
	assert.ok(await page.getByRole("button", { name: "Download", exact: true }).isDisabled());
	await click("Cancel");
	await page.evaluate(() => window.resume());
	await idle();
	await page.locator('img[alt="0.ppm processed"]').waitFor();
	assert.equal(await page.evaluate(() => trace.images.length), 12);
	assert.equal(await page.evaluate(() => trace.released), 2);
	assert.deepEqual(await page.evaluate(() => scratch()), [[], [], []]);
	await upload([{ name: "0.ppm", mimeType: "image/x-portable-pixmap", buffer: Buffer.from("P6\n1 1\n255\nabc") }]);
	await page.locator(".thumb").nth(10).waitFor();
	await start({ pipeline: [{ filter: "invert" }], statistics: {} });
	await page.getByText(/would both generate stats\/0_stats.json/).waitFor();
	assert.equal(await page.evaluate(() => trace.images.length), 12);
	await t.test("Auto Process debounces edits and runs the entire batch once", async () => {
		await click("Remove 0.ppm");
		await idle();
		await page.evaluate(() => { window.pauseAt = null; });
		await page.getByLabel("Automation mode").selectOption("process");
		const live = page.getByRole("switch", { name: "Auto Process" });
		assert.equal(await live.isChecked(), false);
		await page.getByLabel("Automation mode").hover();
		await page.getByRole("tooltip").filter({ hasText: "automatically processes all images" }).waitFor();
		await live.click();
		await edit({ pipeline: [] });
		await page.waitForTimeout(450);
		const before = await page.evaluate(() => trace.validated);
		await edit({ pipeline: [{ filter: "invert" }] });
		await edit({ pipeline: [], output_extension: "ppm" });
		await page.waitForFunction(() => trace.images.length >= 22);
		await idle();
		await page.waitForTimeout(450);
		assert.equal(await page.evaluate(() => trace.validated), before + 1);
		assert.deepEqual(await page.evaluate(() => trace.images.slice(12).map(i => i.name)), names);
		await edit({ pipeline: [{ filter: "invert" }] });
		await live.click();
		await page.waitForTimeout(450);
		assert.equal(await page.evaluate(() => trace.validated), before + 1);
	});
	await t.test("Two slow automatic batches suggest manual processing without turning Auto Process off", async () => {
		const live = page.getByRole("switch", { name: "Auto Process" });
		const warning = page.getByRole("button", { name: "Dismiss Auto Process warning" });
		await live.click();
		async function slowEdit(count) {
			await page.evaluate(() => { window.pauseAt = "0.png"; window.resume = null; });
			await edit({ pipeline: Array.from({ length: count }, () => ({ filter: "invert" })) });
			await page.waitForFunction(() => !!window.resume);
			await page.waitForTimeout(1050);
			await page.evaluate(() => window.resume());
			await idle();
		}
		await slowEdit(2);
		assert.equal(await warning.count(), 0);
		await slowEdit(3);
		await warning.waitFor();
		assert.ok(await live.isChecked());
		await warning.click();
		await slowEdit(4);
		assert.equal(await warning.count(), 0);
		await click("Remove 9.png");
		await slowEdit(5);
		assert.equal(await warning.count(), 0);
		await slowEdit(6);
		await warning.waitFor();
		await live.click();
		assert.equal(await warning.count(), 0);
	});
	await t.test("Swapping a color pair schedules a single batch", async () => {
		await page.evaluate(() => { window.pauseAt = null; });
		await edit({ pipeline: [{ filter: "duotone" }] });
		await click("Friendly");
		const live = page.getByRole("switch", { name: "Auto Process" });
		await live.click();
		await page.waitForTimeout(500);
		await idle();
		const before = await page.evaluate(() => trace.validated);
		await page.getByRole("button", { name: /Swap colors/ }).click();
		await page.waitForFunction(n => trace.validated > n, before);
		await idle();
		await page.waitForTimeout(450);
		assert.equal(await page.evaluate(() => trace.validated), before + 1);
		await live.click();
	});
	await t.test("Navigation cancels a pending preview even when returning to the same photo", async () => {
		await click("0.png");
		await page.evaluate(() => { window.pauseAt = "0.png"; window.resume = null; });
		await click("Preview");
		await page.waitForFunction(() => !!window.resume);
		await click("1.png");
		await click("0.png");
		await page.evaluate(() => window.resume());
		await idle();
		assert.equal(await page.locator('img[alt$=" preview"]').count(), 0);
		assert.deepEqual(await page.evaluate(() => scratch()), [[], [], []]);
	});
	assert.deepEqual(errors, []);
});
