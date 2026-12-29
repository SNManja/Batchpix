const readWorkspace = require("./workspaceFixture.cjs");
const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadImages = require("./imageFixtures.cjs");

test("Workspace restores editor, Live preview and selection without running the pipeline", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(6000);
	const button = name => page.getByRole("button", { name, exact: true });
	const saved = () => page.getByText("Saved locally", { exact: true }).waitFor();
	const live = page.getByRole("switch", { name: "Live preview" });
	const files = ["bridge.png", "capuchin.png"];
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page, files);
	await page.reload();
	await loadImages(page, [...files].reverse());
	assert.equal(await button("bridge.png").getAttribute("aria-pressed"), "true");
	await button("capuchin.png").click();
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await button("+ Add filter").click();
	const format = page.locator(".friendly-output select");
	await format.selectOption({ label: ".jpg" });
	await live.check();
	await saved();
	await page.reload();
	await page.locator(".empty-batch").waitFor();
	assert.equal(await live.isChecked(), true);
	assert.equal(await format.locator("option:checked").innerText(), ".jpg");
	await loadImages(page, files);
	assert.equal(await button("capuchin.png").getAttribute("aria-pressed"), "true");
	await page.waitForTimeout(700);
	assert.equal(await page.locator('img[alt$=" processed"]').count(), 0);
	await button("JSON").click();
	const editor = page.locator(".cm-content");
	assert.match(await editor.innerText(), /invert/);
	await editor.click();
	await page.keyboard.press("Control+a");
	await page.keyboard.insertText('{"pipeline": [');
	await saved();
	await page.reload();
	await editor.waitFor();
	assert.equal(await editor.innerText(), '{"pipeline": [');
});

test("Blocked IndexedDB keeps the editor usable", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.getByRole("button", { name: "JSON", exact: true }).click();
	await page.getByText("Local save unavailable").waitFor();
	await page.locator(".cm-content").waitFor();
});

test("Legacy settings migrate atomically to one versioned workspace", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	const url = process.env.BATCHPIX_URL || "http://localhost:5173/";
	await page.route("**/seed-workspace", route => route.fulfill({ contentType: "text/html", body: "seed" }));
	await page.goto(new URL("seed-workspace", url).href);
	const editor = { text: '{"pipeline":[]}', advanced: true, live: true };
	await page.evaluate(editor => new Promise((resolve, reject) => {
		const request = indexedDB.open("batchpix-workspace", 1);
		request.onupgradeneeded = () => {
			const store = request.result.createObjectStore("settings");
			store.put(editor, "editor");
			store.put("upload", "mode");
			store.put("bridge.png", "selection");
		};
		request.onsuccess = () => { request.result.close(); resolve(); };
		request.onerror = () => reject(request.error);
	}), editor);
	await page.goto(url);
	await page.locator(".cm-content").waitFor();
	const workspace = await readWorkspace(page);
	assert.deepEqual(workspace.keys, ["active"]);
	assert.equal(workspace.version, 1);
	assert.ok(workspace.updatedAt > 0);
	assert.deepEqual(workspace.editor, editor);
	assert.deepEqual(workspace.source, { mode: "upload", files: [], selectedImageId: "bridge.png" });
});
