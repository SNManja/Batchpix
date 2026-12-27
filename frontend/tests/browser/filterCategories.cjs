const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("Friendly and Help share categories and keep pipeline IDs", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const select = page.getByLabel("Filter", { exact: true });
	await select.waitFor();
	const groups = await select.locator("optgroup").evaluateAll(nodes => nodes.map(g => g.label));
	assert.deepEqual(groups, ["Color & Tone", "Blur & Sharpen", "Edge Detection",
		"Dithering & Quantization", "Artistic Effects", "Transform", "Blending"]);
	const filters = await select.locator("option").evaluateAll(options =>
		options.map(o => ({ id: o.value, label: o.textContent, category: o.parentElement.label })));
	assert.deepEqual(filters.map(f => f.id).sort(), [
		"FSDithering", "alphaBlending", "atkinson", "bayerDithering", "bloom",
		"blur", "bnw", "chromaticAberration", "duotone", "emboss",
		"filmGrain", "gamma", "gaussianBlur", "halftone", "invert",
		"linearAdjustment", "lofg", "median", "mirror", "motionblur",
		"pixelate", "posterize", "saturation", "sepia", "sharpen",
		"sobel", "threshold", "unsharpMask", "vignette", "whiteBalance",
	]);
	for (const { id, label } of filters) {
		await select.selectOption(id);
		await click("+ Add filter");
		assert.equal(await page.locator(".friendly-title strong").last().innerText(), label);
	}
	const floyd = page.locator(".friendly-title").filter({ hasText: "Floyd-Steinberg" });
	if (await floyd.getAttribute("aria-expanded") === "false") await floyd.click();
	const seed = page.locator(".friendly-card").filter({ has: floyd }).getByLabel("seed", { exact: true });
	assert.equal(await seed.inputValue(), "0");
	await seed.fill("42");
	await seed.blur();
	const flip = page.locator(".friendly-title").filter({ hasText: "Flip" });
	if (await flip.getAttribute("aria-expanded") === "false") await flip.click();
	const direction = page.getByLabel("direction", { exact: true });
	assert.equal(await direction.inputValue(), "horizontal");
	await direction.selectOption("vertical");
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("ControlOrMeta+c");
	const text = await page.evaluate(() => navigator.clipboard.readText());
	const { pipeline } = JSON.parse(text);
	assert.equal(pipeline.find(step => step.filter === "FSDithering").params.seed, 42);
	assert.equal(pipeline.find(step => step.filter === "mirror").params.direction, "vertical");
	assert.deepEqual(pipeline.map(step => step.filter), filters.map(f => f.id));
	await click("Help");
	const search = page.getByLabel("Search filters");
	for (const { id, label, category } of filters) {
		await search.fill(id);
		await page.locator(".help-body nav").getByRole("button", { name: label, exact: true }).click();
		assert.equal(await page.locator(".help-category").innerText(), category);
		await search.fill(label);
		await click("Copy JSON");
		assert.equal(await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()).filter), id);
	}
});
