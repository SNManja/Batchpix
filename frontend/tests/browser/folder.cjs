const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const saveZip = require("./saveZip.cjs");

test("Folder reviews before writing, rechecks destinations and preserves partial results", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	const button = name => page.getByRole("button", { name, exact: true });
	const click = name => button(name).click();
	const idle = () => button("Download").waitFor();
	const folder = async () => {
		await click("Download");
		await click("Folder");
	};
	const dialog = page.locator(".conflict-dialog");
	const action = name => dialog.getByRole("button", { name, exact: true }).click();
	await page.goto(process.env.BATCHPIX_URL || "http://127.0.0.1:5173/");
	await page.locator(".thumb").first().waitFor();
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		window.destination = await root.getDirectoryHandle("Pictures", { create: true });
		window.showDirectoryPicker = async options => {
			if (options.mode !== "readwrite" || !navigator.userActivation.isActive) throw new Error("Invalid picker call");
			return destination;
		};
		window.showSaveFilePicker = undefined;
		window.put = async (name, text) => {
			const file = await destination.getFileHandle(name, { create: true });
			const writer = await file.createWritable();
			await writer.write(text);
			await writer.close();
		};
		window.list = async dir => {
			const files = {};
			for await (const [name, handle] of dir) {
				if (handle.kind === "directory") files[name] = await list(handle);
				else files[name] = Array.from(new Uint8Array(await (await handle.getFile()).arrayBuffer()));
			}
			return files;
		};
	});
	const list = () => page.evaluate(() => list(destination));
	for (const zip of [false, true]) {
		for (const dir of [false, true]) {
			await page.evaluate(({ zip, dir }) => {
				window.picker ??= window.showDirectoryPicker;
				window.showDirectoryPicker = dir ? picker : undefined;
				window.showSaveFilePicker = zip ? () => {} : undefined;
			}, { zip, dir });
			await click("Download");
			assert.equal(await button(".zip").isEnabled(), zip);
			assert.equal(await button("Folder").isEnabled(), dir);
			if (zip && dir && process.env.SCREENSHOTS) {
				await page.mouse.move(0, 0);
				await page.locator('.download-dialog header').click({ position: { x: 4, y: 4 } });
				await page.locator(".download-dialog").screenshot({ path: process.env.SCREENSHOTS + "/download.png" });
			}
			await page.keyboard.press("Escape");
		}
	}
	await click("Clear");
	await click("Yes, delete all");
	const buffer = Buffer.from("P6\n2 1\n255\nabcdef");
	await page.locator('input[type="file"]').setInputFiles(["a.ppm", "b.ppm", "c.ppm", "a (1).ppm"]
		.map(name => ({ name, mimeType: "image/x-portable-pixmap", buffer })));
	await click("a.ppm");
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText('{"pipeline":[{"filter":"invert"}],"statistics":{}}');
	await click("Process");
	await page.locator('img[alt="a.ppm processed"]').waitFor();
	await page.evaluate(async () => {
		await put("a.ppm", "old");
		await put("b.ppm", "other");
		await put("a (2).ppm", "unrelated");
		await put("stats", "blocked");
	});
	await folder();
	await dialog.getByText(/would share/).waitFor();
	assert.equal(Object.keys(await list()).length, 4);
	await page.evaluate(() => destination.removeEntry("stats"));
	await action("Choose another folder");
	await button("Ask for each file").waitFor();
	assert.ok(await button("Process").isDisabled());
	const before = await list();
	if (process.env.SCREENSHOTS) await dialog.screenshot({ path: process.env.SCREENSHOTS + "/conflicts.png" });
	await page.setViewportSize({ width: 390, height: 740 });
	await action("Ask for each file");
	assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
	await dialog.getByText("a (3).ppm").waitFor();
	if (process.env.SCREENSHOTS) await dialog.screenshot({ path: process.env.SCREENSHOTS + "/single.png" });
	await page.setViewportSize({ width: 1280, height: 800 });
	await action("Keep both");
	await dialog.getByText(/Conflict 2 of 2/).waitFor();
	await page.keyboard.press("Escape");
	await idle();
	assert.deepEqual(await list(), before);
	await folder();
	await action("Ask for each file");
	await action("Keep both");
	await action("Skip");
	await idle();
	const mixed = await list();
	assert.deepEqual(mixed["a.ppm"], before["a.ppm"]);
	assert.deepEqual(mixed["b.ppm"], before["b.ppm"]);
	assert.deepEqual(mixed["a (3).ppm"], mixed["c.ppm"]);
	assert.ok(mixed.stats["a_stats.json"]);
	await folder();
	await button("Replace all").waitFor();
	await page.evaluate(() => put("a.ppm", "external change"));
	await action("Replace all");
	await dialog.getByText(/folder changed/).waitFor();
	await action("Skip existing");
	await idle();
	assert.equal(Buffer.from((await list())["a.ppm"]).toString(), "external change");
	await folder();
	await action("Replace all");
	await idle();
	const complete = await list();
	assert.deepEqual(complete["a.ppm"], mixed["c.ppm"]);
	assert.deepEqual(complete["a (2).ppm"], before["a (2).ppm"]);
	await folder();
	await action("Ask for each file");
	await dialog.getByRole("checkbox").check();
	await action("Keep both");
	await idle();
	assert.deepEqual((await list())["b (1).ppm"], complete["b.ppm"]);
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		window.destination = await root.getDirectoryHandle("Partial", { create: true });
		const proto = FileSystemFileHandle.prototype;
		const original = proto.createWritable;
		let count = 0;
		proto.createWritable = async function () {
			if (++count === 2) {
				proto.createWritable = original;
				await new Promise(resolve => { window.resumeCopy = resolve; });
			}
			return original.call(this);
		};
	});
	await folder();
	await page.waitForFunction(() => !!window.resumeCopy);
	await click("Cancel");
	await page.evaluate(() => resumeCopy());
	await idle();
	assert.deepEqual((await list())["a.ppm"], complete["a.ppm"]);
	await page.evaluate(() => {
		window.showDirectoryPicker = async () => { throw new DOMException("Denied", "NotAllowedError"); };
	});
	await folder();
	await idle();
	await page.evaluate(() => {
		window.showDirectoryPicker = picker;
		const proto = FileSystemFileHandle.prototype;
		const original = proto.createWritable;
		proto.createWritable = function () {
			proto.createWritable = original;
			throw new DOMException("Full", "QuotaExceededError");
		};
	});
	await folder();
	await action("Replace all");
	await idle();
	assert.deepEqual((await list())["a.ppm"], complete["a.ppm"]);
	// A new file arriving during the first copy must never be overwritten by the second.
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		window.destination = await root.getDirectoryHandle("Concurrent", { create: true });
		const proto = FileSystemFileHandle.prototype;
		const original = proto.createWritable;
		proto.createWritable = async function () {
			proto.createWritable = original;
			await put("b.ppm", "concurrent");
			return original.call(this);
		};
	});
	await folder();
	await idle();
	const concurrent = await list();
	assert.deepEqual(concurrent["a.ppm"], complete["a.ppm"]);
	assert.equal(Buffer.from(concurrent["b.ppm"]).toString(), "concurrent");
	// Simulate another writer changing an authorized replacement before our close.
	await page.evaluate(() => {
		const proto = FileSystemFileHandle.prototype;
		const original = proto.createWritable;
		proto.createWritable = async function () {
			proto.createWritable = original;
			const writer = await original.call(this);
			await put(this.name, "external update");
			return writer;
		};
	});
	await folder();
	await action("Replace all");
	await idle();
	assert.equal(Buffer.from((await list())["a.ppm"]).toString(), "external update");
	const zip = await saveZip(page);
	for (const [path, file] of Object.entries(zip.files)) {
		const data = path.split("/").reduce((dir, name) => dir[name], complete);
		assert.deepEqual(await file.async("nodebuffer"), Buffer.from(data));
	}
	assert.deepEqual(errors, []);
});
