const { test } = require("node:test");
const assert = require("node:assert/strict");
const saveZip = require("./saveZip.cjs");
const { chromium } = require("playwright");
const { resolve } = require("node:path");

test("Analysis follows the visible processed image, reads on demand and clears stale data", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ locale: "en-US" });
	page.setDefaultTimeout(12000);
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	await page.locator(".empty-batch").waitFor();
	await page.evaluate(() => {
		window.readStats = [];
		const get = FileSystemFileHandle.prototype.getFile;
		FileSystemFileHandle.prototype.getFile = function () {
			if (this.name.endsWith("_stats.json")) readStats.push(this.name);
			return get.call(this);
		};
	});
	const names = ["bridge.png", "thinking.jpeg"];
	await page.locator('input[type="file"]').setInputFiles(names.map(n => resolve(__dirname, "../../../assets/exportedPics", n)));
	await click(names[0]);
	await click("JSON");
	const processBatch = async statistics => {
		await page.locator(".cm-content").click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.insertText(JSON.stringify({ pipeline: [{ filter: "invert" }], statistics }, null, 2));
		await click("Process");
		await page.getByRole("button", { name: "Process", exact: true, disabled: false }).waitFor();
	};
	const histograms = { redChannel: true, greenChannel: true, blueChannel: true, greyscale: true };
	const descriptive = { channels: ["greyscale", "redChannel"] };
	await processBatch({ histograms, descriptive });
	await click("Friendly");
	assert.deepEqual(await page.evaluate(() => readStats), []);
	await click("Analysis");
	const graph = page.getByLabel("Histogram channel", { exact: true });
	const metrics = page.locator(".analysis-metrics");
	await graph.waitFor();
	assert.equal(await graph.inputValue(), "rgb");
	const checkIndependentScroll = async () => {
		const chart = page.locator(".analysis-plot");
		const before = await chart.boundingBox();
		await metrics.locator("summary").click();
		await metrics.evaluate(el => { el.scrollTop = el.scrollHeight; });
		assert.ok(await metrics.evaluate(el => el.scrollTop > 0));
		assert.deepEqual(await chart.boundingBox(), before);
		assert.equal(await page.locator("#analysis-body").evaluate(el => el.scrollTop), 0);
		await metrics.evaluate(el => { el.scrollTop = 0; });
		await metrics.locator("summary").click();
		await metrics.evaluate(el => { el.scrollTop = 0; });
	};
	await checkIndependentScroll();
	const first = await metrics.locator("dd").first().innerText();
	assert.deepEqual(await page.evaluate(() => readStats), ["bridge.png_stats.json"]);
	if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/analysis.png" });
	await page.getByLabel("Inspect intensity").focus();
	await page.keyboard.press("End");
	await page.getByText("Level 255").waitFor();
	await page.getByLabel("Histogram scale").selectOption("log");
	await graph.selectOption("greyscale");
	await click("Expand analysis");
	await click("Shrink analysis");
	await click(names[1]);
	await page.waitForFunction(value => {
		const mean = document.querySelector(".analysis-metrics dd");
		return mean && mean.textContent !== value;
	}, first);
	assert.deepEqual(await page.evaluate(() => readStats), names.map(name => name + "_stats.json"));
	assert.equal(await graph.inputValue(), "greyscale");
	const zip = await saveZip(page);
	const means = [first, await metrics.locator("dd").first().innerText()];
	for (const [i, name] of names.entries()) {
		const json = JSON.parse(await zip.file("stats/" + name + "_stats.json").async("string"));
		assert.equal(means[i], new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(json.descriptive.greyscale.mean));
		assert.ok(!zip.file("stats/" + name + "_greyscale.png"));
		if (i === 1) {
			await page.getByLabel("Inspect intensity").focus();
			await page.keyboard.press("End");
			await page.getByText("Greyscale · " + json.greyscale[255].toLocaleString("en-US") + " px", { exact: false }).waitFor();
		}
	}
	await graph.selectOption("rgb");
	await page.setViewportSize({ width: 390, height: 844 });
	await page.locator("#pipeline-panel").waitFor({ state: "hidden" });
	await checkIndependentScroll();
	assert.ok(await page.locator("#analysis-body").evaluate(el => el.scrollWidth <= el.clientWidth));
	if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/analysis-mobile.png" });
	await click("Expand analysis");
	await click("Shrink analysis");
	await click("Original");
	assert.ok(await graph.isHidden());
	await click("Processed");
	await graph.waitFor();
	await page.setViewportSize({ width: 1280, height: 720 });
	await click("JSON");
	await processBatch({ descriptive });
	await metrics.waitFor();
	assert.ok(await graph.isHidden());
	await processBatch({ histograms });
	await graph.waitFor();
	assert.ok(await metrics.isHidden());
	await processBatch(undefined);
	await page.getByText(/Select Histograms or Descriptive metrics/).waitFor();
	assert.ok(await graph.isHidden());
	assert.deepEqual(errors, []);
});
