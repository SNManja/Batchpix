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
	const live = page.getByRole("switch", { name: "Live Preview" });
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

test("Reopens picker and drop handles, skips missing files and forgets the cleared batch", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(7000);
	const button = name => page.getByRole("button", { name, exact: true });
	const thumbs = page.locator(".thumb");
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.locator(".empty-batch").waitFor();
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const files = [];
		for (const name of ["one.ppm", "two.ppm", "three.ppm"]) {
			const handle = await root.getFileHandle(name, { create: true });
			const writer = await handle.createWritable();
			await writer.write("P6\n2 1\n255\nabcdef");
			await writer.close();
			files.push(handle);
		}
		window.showOpenFilePicker = async () => files.slice(1);
		DataTransferItem.prototype.getAsFileSystemHandle = async () => files[0];
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(await files[0].getFile());
		document.querySelector(".empty-batch").dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
	});
	await thumbs.first().waitFor();
	await button("Upload").click();
	await thumbs.nth(2).waitFor();
	await button("three.ppm").click();
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await button("+ Add filter").click();
	await button("Process").click();
	await button("Enlarge three.ppm processed").waitFor();
	await button("Preview").click();
	await button("Enlarge three.ppm preview").waitFor();
	const { source } = await readWorkspace(page);
	for (const file of source.files) assert.deepEqual(Object.keys(file).sort(), ["handle", "name"]);
	await page.reload();
	await thumbs.nth(2).waitFor();
	assert.deepEqual(await thumbs.allInnerTexts(), ["one.ppm", "two.ppm", "three.ppm"]);
	assert.equal(await button("three.ppm").getAttribute("aria-pressed"), "true");
	await button("Enlarge three.ppm original").waitFor();
	assert.equal(await page.locator('img[alt$=" processed"], img[alt$=" preview"]').count(), 0);
	await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("two.ppm"));
	await page.reload();
	await thumbs.nth(1).waitFor();
	assert.deepEqual(await thumbs.allInnerTexts(), ["one.ppm", "three.ppm"]);
	await page.getByText("Some files are unavailable").waitFor();
	await page.getByText(/Could not reopen two\.ppm/).waitFor();
	await page.addInitScript(() => {
		if (sessionStorage.getItem("partial")) return;
		sessionStorage.setItem("partial", "tested");
		FileSystemFileHandle.prototype.queryPermission = async function () {
			return this.name === "three.ppm" ? "denied" : "granted";
		};
	});
	await page.reload();
	await page.getByText(/Could not reopen .*three\.ppm/).waitFor();
	assert.deepEqual(await thumbs.allInnerTexts(), ["one.ppm"]);
	await page.addInitScript(() => {
		let allowed = false;
		FileSystemFileHandle.prototype.queryPermission = async () => allowed ? "granted" : "prompt";
		FileSystemFileHandle.prototype.requestPermission = async () => {
			allowed = navigator.userActivation.isActive;
			return allowed ? "granted" : "denied";
		};
	});
	await page.reload();
	await button("Restore session").click();
	await thumbs.nth(1).waitFor();
	await button("Clear").click();
	await button("Yes, delete all").click();
	await page.locator(".empty-batch").waitFor();
	await page.reload();
	await page.locator(".empty-batch").waitFor();
	assert.deepEqual((await readWorkspace(page)).source.files, []);
});

test("Only one tab autosaves, takeover preserves the old tab and closing never promotes another tab", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const context = await browser.newContext();
	context.setDefaultTimeout(8000);
	const url = process.env.BATCHPIX_URL || "http://localhost:5173/";
	const open = async () => {
		const page = await context.newPage();
		await page.goto(url);
		await page.locator(".empty-batch").waitFor();
		return page;
	};
	const click = (page, name) => page.getByRole("button", { name, exact: true }).click();
	const edit = async (page, value) => {
		await click(page, "JSON");
		await page.locator(".cm-content").click();
		await page.keyboard.press("Control+a");
		await page.keyboard.insertText(value);
	};
	const take = async (page, choice) => {
		await click(page, "Enable autosave");
		await click(page, choice);
		await page.getByText("Temporary session").waitFor({ state: "hidden" });
	};
	const first = await open();
	await edit(first, "first draft");
	await first.getByText("Saved locally").waitFor();
	const second = await open();
	await second.getByText("Temporary session").waitFor();
	assert.equal(await second.locator(".cm-content").count(), 0);
	await edit(second, "temporary draft");
	await loadImages(second);
	await second.waitForTimeout(650);
	assert.equal((await readWorkspace(first)).editor.text, "first draft");
	assert.equal((await readWorkspace(first)).source.files.length, 0);
	await take(second, "Restore saved workspace");
	assert.equal(await second.locator(".cm-content").innerText(), "first draft");
	assert.equal(await second.locator(".thumb").count(), 0);
	await first.getByText("Temporary session").waitFor();
	assert.equal(await first.locator(".cm-content").innerText(), "first draft");
	await edit(first, "old tab draft");
	await edit(second, "second draft");
	await second.getByText("Saved locally").waitFor();
	assert.equal((await readWorkspace(second)).editor.text, "second draft");
	await second.close();
	await first.getByText("Temporary session").waitFor();
	await loadImages(first);
	await take(first, "Save this session");
	const saved = await readWorkspace(first);
	assert.equal(saved.editor.text, "old tab draft");
	assert.equal(saved.source.files[0].name, "bridge.png");
	await first.reload();
	await first.locator(".cm-content").waitFor();
	assert.equal(await first.locator(".cm-content").innerText(), "old tab draft");
});

test("Clear pipeline keeps images and output settings in both editors", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(6000);
	const button = name => page.getByRole("button", { name, exact: true });
	const clear = button("Clear pipeline");
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await loadImages(page);
	await page.locator(".friendly-output select").selectOption({ label: ".jpg" });
	for (const mode of ["Friendly", "JSON"]) {
		assert.ok(await clear.isDisabled());
		await page.getByLabel("Filter", { exact: true }).selectOption("invert");
		await button("+ Add filter").click();
		await button(mode).click();
		page.once("dialog", dialog => dialog.dismiss());
		await clear.click();
		assert.ok(await clear.isEnabled());
		page.once("dialog", dialog => dialog.accept());
		await clear.click();
		await button("Friendly").click();
		assert.ok(await clear.isDisabled());
		assert.equal(await page.locator(".friendly-card").count(), 0);
		assert.equal(await page.locator(".friendly-output option:checked").innerText(), ".jpg");
		assert.ok(await button("bridge.png").isVisible());
	}
});

test("Filter reference appends in both editors and protects unfinished JSON", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(6000);
	const click = name => page.getByRole("button", { name, exact: true }).click();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.getByLabel("Filter", { exact: true }).selectOption("invert");
	await click("+ Add filter");
	await click("Help");
	await page.getByLabel("Search filters").fill("invert");
	await click("+ Add to pipeline");
	assert.equal(await page.locator(".friendly-card").count(), 2);
	await click("JSON");
	await click("Help");
	await click("+ Add to pipeline");
	const editor = page.locator(".cm-content");
	await editor.getByText(/"blur"/).waitFor();
	assert.deepEqual(JSON.parse(await editor.innerText()).pipeline.map(step => step.filter), ["invert", "invert", "blur"]);
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText('{"pipeline": [');
	await click("Help");
	await click("+ Add to pipeline");
	await page.locator('.help-modal [role="alert"]').waitFor();
	await click("Close help");
	assert.equal(await editor.innerText(), '{"pipeline": [');
});
