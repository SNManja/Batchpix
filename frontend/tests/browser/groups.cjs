const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");

async function editor(t, hint) {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(9000);
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	if (hint) await page.route("**/wasm/engine.js", async route => {
		const response = await route.fetch();
		await route.fulfill({ response, body: await response.text() + `
			if (typeof window !== "undefined") {
				const factory = createEngine;
				createEngine = async opts => {
					const module = await factory(opts);
					const call = module.ccall;
					module.ccall = (...args) => {
						const raw = call(...args);
						if (args[0] !== "get_filter_registry_json") return raw;
						const registry = JSON.parse(raw);
						registry.threshold.params.mode.uiHint = ${JSON.stringify(hint)};
						return JSON.stringify(registry);
					};
					return module;
				};
			}` });
	});
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const field = name => page.getByLabel(name, { exact: true });
	const add = async id => { await field("Filter").selectOption(id); await click("+ Add filter"); };
	const read = async () => {
		await click("JSON");
		await page.locator(".cm-content").click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.press("ControlOrMeta+c");
		return page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()).pipeline);
	};
	return { page, click, field, add, read };
}

test("Convolution sections reset only their fields and serialize flat keys", async t => {
	const { page, click, field, add, read } = await editor(t);
	await add("gaussianBlur");
	await field("size").fill("9");
	assert.equal(await field("stride").isVisible(), false);
	await click("Advanced settings");
	await field("stride").fill("2");
	await field("border").selectOption("mirror");
	await click("Advanced settings");
	assert.equal(await page.locator(".param-count").textContent(), "2");
	await click("Reset Advanced settings");
	assert.equal(await page.locator(".param-count").count(), 0);
	assert.equal(await field("size").inputValue(), "9");
	await click("Advanced settings");
	assert.equal(await field("stride").inputValue(), "1");
	await field("stride").fill("3");
	const [step] = await read();
	assert.equal(step.params.stride, 3);
	assert.ok(!("convolution" in step.params));
});

test("Threshold keeps inactive drafts out of the recipe and restores them within the card", async t => {
	const { page, click, field, add, read } = await editor(t);
	await add("threshold");
	assert.equal(await field("center").count(),0);
	await click("Magnitude");
	await field("center").fill("0.31");
	await click("Output range");
	await field("minVal").fill("0.15");
	await click("Absolute");
	assert.equal(await field("center").count(),0);
	await click("Magnitude");
	assert.equal(await field("center").inputValue(),"0.31");
	await click("Absolute");
	const [step] = await read();
	assert.deepEqual(step.params.mode, { type: "absolute", params: {} });
	assert.deepEqual(step.params.outputRange, { minVal: 0.15, maxVal: 1 });
	await click("Friendly");
	await click("Magnitude");
	await field("center").fill("0.4");
	await click("Output range");
	await click("Reset Output range");
	assert.equal(await field("center").inputValue(),"0.4");
	assert.equal(await field("minVal").inputValue(),"0");
	for (const width of [1280,390]) {
		await page.setViewportSize({ width, height: 820 });
		assert.ok(await page.locator(".param-selector, .param-group").evaluateAll(nodes =>
			nodes.length === 3 && nodes.every(n => n.scrollWidth <= n.clientWidth+1)));
	}
	await page.setViewportSize({ width: 1280, height: 820 });
	assert.deepEqual((await read())[0].params.mode, { type:"magnitude", params:{ center:0.4 } });
});

for (const hint of ["auto", "toggle"]) test("Selector presentation " + hint, async t => {
	const { page, field, add, read } = await editor(t, hint);
	await add("threshold");
	if (hint === "auto") await field("Mode").selectOption("magnitude");
	else await page.getByRole("switch", { name:"Mode" }).click();
	await field("center").fill("0.25");
	assert.equal((await read())[0].params.mode.params.center, .25);
});
