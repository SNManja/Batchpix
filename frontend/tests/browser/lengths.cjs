const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("Lengths convert, follow the selected image and stride, and persist in nested dithering", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const add = async id => {
		await page.getByLabel("Filter", { exact: true }).selectOption(id);
		await click("+ Add filter");
	};
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await add("pixelate");
	const control = page.locator(".length-control").first();
	const unit = control.locator("select");
	const value = control.locator("input");
	assert.equal(await unit.inputValue(), "px");
	assert.equal(await value.inputValue(), "8");
	await unit.selectOption("percentMin");
	assert.equal(await control.locator("output").count(), 0);
	await click("Undo");
	assert.equal(await unit.inputValue(), "px");
	const files = await page.evaluate(() => [[400, 300], [200, 500]].map(([width, height]) => {
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		return canvas.toDataURL().split(",")[1];
	}));
	await page.locator('input[type="file"]').setInputFiles(files.map((data, i) =>
		({ name: i + ".png", mimeType: "image/png", buffer: Buffer.from(data, "base64") })));
	await page.locator('img[alt="0.png original"]').evaluate(img => img.decode());
	for (const name of ["percentMin", "percentMax", "percentWidth", "percentHeight", "percentDiagonal"]) {
		await unit.selectOption(name);
		assert.equal(await control.locator("output").innerText(), "8 px");
	}
	await unit.selectOption("percentMin");
	await value.fill("1.5");
	await value.blur();
	assert.equal(await control.locator("output").innerText(), "5 px");
	await click("1.png");
	await control.getByText("3 px", {exact: true}).waitFor();
	assert.equal(await value.inputValue(), "1.5");
	await unit.selectOption("px");
	assert.equal(await value.inputValue(), "3");

	await click("JSON");
	const editor = page.locator(".cm-content");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(JSON.stringify({ pipeline: [
		{ filter: "gaussianBlur", params: {
			stride: { value: 1, unit: "percentWidth" },
			size: { value: 2, unit: "percentMin" },
			sigma: { value: 0.625, unit: "percentMin" },
		} },
		{ filter: "pixelate", params: { size: { value: 5, unit: "percentMin" } } },
	]}));
	await click("Friendly");
	const blur = page.locator(".friendly-card").first();
	const pixelSize = page.locator(".friendly-card").nth(1).getByLabel("size in pixels");
	assert.equal(await blur.getByLabel("size in pixels").innerText(), "5 px");
	assert.equal(await blur.getByLabel("sigma in pixels").innerText(), "1.25 px");
	await click("Advanced settings");
	assert.equal(await blur.getByLabel("stride in pixels").innerText(), "2 px");
	assert.equal(await pixelSize.innerText(), "5 px");
	await blur.getByLabel("stride", { exact: true }).fill("2");
	assert.equal(await pixelSize.innerText(), "3 px");
	await blur.locator('[title="Disable filter"]').click();
	assert.equal(await pixelSize.innerText(), "10 px");
	await add("chromaticAberration");
	const shift = page.locator(".friendly-card").last();
	await shift.getByLabel("amount unit").selectOption("percentMin");
	await shift.getByLabel("amount", { exact: true }).fill("-0.625");
	assert.equal(await shift.getByLabel("amount in pixels").innerText(), "-1.25 px");
	await shift.getByLabel("amount unit").selectOption("px");
	assert.equal(await shift.getByLabel("amount", { exact: true }).inputValue(), "-1.25");
	await shift.getByLabel("amount unit").selectOption("percentMin");
	await blur.locator('[title="Enable filter"]').click();
	await add("threshold");
	const card = page.locator(".friendly-card").last();
	const dither = card.getByLabel("Dithering", { exact: true });
	for (const strategy of ["bayer", "halftone"]) {
		await dither.selectOption(strategy);
		await card.getByLabel("size unit").selectOption("percentWidth");
		await card.getByLabel("size", { exact: true }).fill("0.01");
		await card.getByText(strategy === "bayer" ? "1 px (min)" : "2 px (min)").waitFor();
	}
	await click("Preview");
	await page.getByRole("button", {name: "Enlarge 1.png preview"}).waitFor();
	await click("JSON");
	assert.match(await editor.innerText(), /percentWidth/);
});
