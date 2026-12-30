const readWorkspace = require("./workspaceFixture.cjs");
const loadImages = require("./imageFixtures.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

test("Local folder checks destinations and applies all three conflict policies to manual and live runs", async (t) => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(6500);
	// Folder processing runs entirely in the browser, independently of the API.
	await page.route(/\/api\/(db-)?health$/, route => route.fulfill({ json: { ok: true } }));
	const errors = [];
	page.on("pageerror", (e) => errors.push(e.message));
	const button = (name) => page.getByRole("button", { name, exact: true });
	const click = (name) => button(name).click();
	const capture = async (name) => {
		if (process.env.SCREENSHOTS)
			await page.screenshot({ path: process.env.SCREENSHOTS + "/" + name + ".png" });
	};
	t.after(async () => {
		if (!page.isClosed()) await capture("folder-end");
	});
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	await loadImages(page);
	const count = await page.locator(".thumb").count();
	await page.evaluate(async () => {
		// Use real file handles in an isolated browser profile instead of opening OS dialogs.
		const root = await navigator.storage.getDirectory();
		const make = (parent, name) => parent.getDirectoryHandle(name, { create: true });
		window.input = await make(root, "Originals");
		window.output = await make(root, "Edited");
		window.sub = await make(input, "Nested");
		window.put = async (dir, name, data) => {
			const f = await dir.getFileHandle(name, { create: true });
			const w = await f.createWritable();
			await w.write(data);
			await w.close();
		};
		window.read = async (dir, name) =>
			Array.from(
				new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer()),
			).join(",");
		const canvas = document.createElement("canvas");
		canvas.width = 8;
		canvas.height = 8;
		canvas.getContext("2d").fillRect(0, 0, 8, 8);
		window.png = await new Promise((resolve) => canvas.toBlob(resolve));
		await put(input, "a.png", png);
		await put(sub, "a.png", png);
		await put(output, "a.png", "keep");
		window.target = input;
		window.showDirectoryPicker = async ({ mode }) => {
			if (!navigator.userActivation.isActive) throw Error("Missing user activation");
			return mode === "read" ? input : target;
		};
	});
	const original = await page.evaluate(() => read(input, "a.png"));
	const untouched = await page.evaluate(() => read(output, "a.png"));
	await click("Image source");
	await click("Local folder");
	const dialog = page.locator(".source-dialog");
	const action = (name) => dialog.getByRole("button", { name, exact: true }).click();
	await action("Input folder");
	assert.equal(await button("Confirm").isEnabled(), false);
	await action("Output folder");
	await action("Confirm");
	await dialog.getByText(/two different folders/).waitFor();
	await action("Cancel");
	assert.equal(await page.locator(".thumb").count(), count);
	await click("Image source");
	await click("Local folder");
	await action("Input folder");
	await page.evaluate(() => (window.target = sub));
	await action("Output folder");
	await dialog.getByLabel("Include subfolders").check();
	await action("Confirm");
	await dialog.getByText(/outside the input/).waitFor();
	await page.evaluate(() => (window.target = output));
	await action("Output folder");
	await capture("folder-setup");
	await dialog.getByText(/Process and Auto Process write directly to the output folder/).waitFor();
	assert.equal(await dialog.locator("select").inputValue(), "ask");
	await action("Confirm");
	await button("Refresh").waitFor();
	const connected = (await readWorkspace(page)).source;
	assert.equal(connected.mode, "folder");
	assert.equal(connected.input, "Originals");
	assert.equal(connected.output, "Edited");
	assert.equal(connected.recursive, true);
	assert.equal("files" in connected, false);
	assert.equal(await page.locator(".thumb").count(), 2);
	assert.equal(await button("Download").count(), 0);
	await click("JSON");
	async function edit(pipeline, statistics) {
		await page.locator(".cm-content").click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.insertText(JSON.stringify({ pipeline, output_extension: "png", statistics }));
	}
	const idle = () =>
		page.waitForFunction(() => !document.querySelector(".batch-panel .panel-toolbar button").disabled);
	const list = () =>
		page.evaluate(async () => {
			const result = [];
			for await (const name of output.keys()) result.push(name);
			return result.sort();
		});
	const policy = async (mode) => {
		await click("Local folder");
		await dialog.locator("select").selectOption(mode);
		await action("Confirm");
		await dialog.waitFor({ state: "hidden" });
		await idle();
	};
	const conflict = page.getByRole("dialog", { name: "Replace existing file?" });
	await page.getByLabel("Automation mode").selectOption("process");
	const live = page.getByRole("switch", { name: "Auto Process" });
	await edit([]);
	await click("Preview");
	await page.locator('img[alt$=" preview"]').waitFor();
	assert.deepEqual(await list(), ["a.png"]);
	assert.equal(await page.evaluate(() => read(output, "a.png")), untouched);
	await click("Process");
	await conflict.waitFor();
	await capture("folder-conflict");
	await click("Cancel run");
	await idle();
	assert.equal(await page.evaluate(() => read(output, "a.png")), untouched);

	await click("Process");
	await click("Keep both");
	await idle();
	assert.deepEqual(await list(), ["a (1).png", "a (2).png", "a.png"]);
	assert.equal(await page.evaluate(() => read(output, "a.png")), untouched);
	await click("Process");
	await conflict.getByRole("checkbox").check();
	await click("Replace");
	await idle();
	assert.equal((await list()).length, 3);
	assert.notEqual(await page.evaluate(() => read(output, "a.png")), untouched);

	// Decisions last one run. If the file changes while awaiting approval, stop.
	await click("Process");
	await conflict.waitFor();
	await page.evaluate(() => put(output, "a.png", "changed externally"));
	await click("Replace");
	await page.getByText(/Destination changed/).waitFor();
	await idle();
	assert.equal(
		await page.evaluate(async () => (await (await output.getFileHandle("a.png")).getFile()).text()),
		"changed externally",
	);

	await policy("overwrite");
	await click("Process");
	await idle();
	const before = await page.evaluate(() => read(output, "a.png"));
	await live.click();
	await edit([{ filter: "invert" }]);
	await page.waitForFunction(async (before) => (await read(output, "a.png")) !== before, before);
	await idle();
	await page.waitForFunction(() => {
		const img = document.querySelector('img[alt="a.png processed"]');
		if (!img?.naturalWidth) return false;
		const ctx = document.createElement("canvas").getContext("2d");
		ctx.drawImage(img, 0, 0);
		return ctx.getImageData(0, 0, 1, 1).data[0] === 255;
	});
	await capture("folder-active");
	assert.deepEqual(await list(), ["a (1).png", "a (2).png", "a.png"]);
	assert.equal(await page.evaluate(() => read(input, "a.png")), original);

	await policy("rename");
	await click("Process");
	await idle();
	assert.equal((await list()).length, 5);
	await edit([]);
	await page.locator('img[alt="a (4).png processed"]').waitFor();
	await idle();
	assert.equal((await list()).length, 7);
	await policy("ask");
	await edit([{ filter: "invert" }]);
	await conflict.waitFor();
	await click("Cancel run");
	await idle();
	await live.click();
	assert.equal((await list()).length, 7);
	await policy("overwrite");
	await page.evaluate(() => put(input, "new.png", png));
	await click("Refresh");
	await button("new.png").waitFor();
	const stats = { histograms: { greyscale: true }, descriptive: { channels: ["greyscale"] } };
	await edit([{ filter: "invert" }], stats);
	await click("Process");
	await idle();
	assert.ok((await list()).includes("new.png"));
	await click("Remove new.png");
	await policy("rename");
	await edit([], stats);
	await click("Process");
	await idle();
	const saved = await list();
	await click("Analysis");
	const mean = page.locator(".analysis-metrics dd").first();
	await mean.waitFor();
	assert.equal(await mean.textContent(), "0");
	const files = await page.evaluate(async () => {
		const dir = await output.getDirectoryHandle("stats");
		const names = [];
		for await (const name of dir.keys()) names.push(name);
		return names;
	});
	assert.equal(files.length, 5);
	assert.ok(files.every(path => path.endsWith(".json")));
	assert.equal(await button("new.png").count(), 0);
	assert.equal(await page.locator(".thumb").count(), 2);
	await click("Image source");
	await click("Upload files");
	await action("Cancel");
	assert.equal(await button("Refresh").count(), 1);
	await page.locator(".thumb").last().click();
	const selected = await page.locator(".thumb[aria-pressed=true]").innerText();
	await page.getByText("Saved locally").waitFor();
	await page.reload();
	await page.locator(".thumb").nth(1).waitFor();
	assert.equal(await page.locator(".thumb").count(), 2);
	assert.equal(await page.locator(".thumb[aria-pressed=true]").innerText(), selected);
	await page.locator('img[alt$=" processed"]').waitFor();
	await click("Analysis");
	await mean.waitFor();
	assert.equal(await mean.textContent(), "0");
	await page.evaluate(async () => {
		window.output = await (await navigator.storage.getDirectory()).getDirectoryHandle("Edited");
	});
	await click("Clear");
	await action("Disconnect");
	await page.getByText("Select input and output folders to start").waitFor();
	assert.deepEqual(await list(), saved);
	await click("Image source");
	await click("Upload files");
	await button("Download").waitFor();
	assert.deepEqual((await readWorkspace(page)).source, { mode: "upload", files: [], selectedImageId: null });
	assert.deepEqual(JSON.parse(await page.locator(".cm-content").innerText()), { pipeline: [], output_extension: "png", statistics: stats });
	assert.deepEqual(errors, []);
});

test("Only Upload files accepts dropped images in the empty workspace", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const empty = page.locator(".empty-batch");
	await page.evaluate(() => { window.showOpenFilePicker = undefined; });
	const picker = page.waitForEvent("filechooser");
	await empty.click();
	assert.equal((await picker).isMultiple(), true);
	await empty.waitFor();
	assert.equal(await page.locator(".thumb").count(), 0);
	const drop = async () => {
		const dataTransfer = await page.evaluateHandle(() => {
			const data = new DataTransfer();
			for (const name of ["a.ppm", "b.ppm"]) data.items.add(new File(["P6\n2 1\n255\nabcdef"], name));
			return data;
		});
		await empty.dispatchEvent("dragover", { dataTransfer });
		await empty.dispatchEvent("drop", { dataTransfer });
	};
	await drop();
	await page.locator(".thumb").nth(1).waitFor();
	assert.equal(await page.locator(".thumb[aria-pressed=true]").textContent(), "a.ppm");
	const uploaded = await readWorkspace(page);
	assert.deepEqual(uploaded.source.files.map(file => file.name), ["a.ppm", "b.ppm"]);
	assert.ok(uploaded.source.files.every(file => file.handle === null));
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const input = await root.getDirectoryHandle("read", { create: true });
		const file = await input.getFileHandle("a.ppm", { create: true });
		const writer = await file.createWritable();
		await writer.write("P6\n2 1\n255\nabcdef");
		await writer.close();
		window.showDirectoryPicker = opts => root.getDirectoryHandle(opts.mode, { create: true });
	});
	for (const name of ["Image source", "Local folder", "Input folder", "Output folder", "Confirm"])
		await page.getByRole("button", { name, exact: true }).click();
	await page.getByRole("button", { name: "Refresh" }).waitFor();
	await page.addInitScript(() => {
		let allowed = false;
		FileSystemDirectoryHandle.prototype.queryPermission = async () => allowed ? "granted" : "prompt";
		FileSystemDirectoryHandle.prototype.requestPermission = async () => {
			allowed = navigator.userActivation.isActive;
			return allowed ? "granted" : "denied";
		};
	});
	await page.reload();
	await page.getByText("Choose folders").waitFor();
	await drop();
	assert.equal(await page.locator(".thumb").count(), 0);
	await page.getByRole("button", { name: "Reconnect" }).click();
	await page.locator(".thumb").waitFor();
	assert.equal(await page.locator(".thumb").innerText(), "a.ppm");
	await page.evaluate(async () => {
		const input = await (await navigator.storage.getDirectory()).getDirectoryHandle("read");
		await input.removeEntry("a.ppm");
	});
	await page.reload();
	await page.getByRole("button", { name: "Reconnect" }).click();
	await page.getByText("Could not reopen read/a.ppm", { exact: false }).waitFor();
	assert.equal(await page.locator(".thumb").count(), 0);
});
