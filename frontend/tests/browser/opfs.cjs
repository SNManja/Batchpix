const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { chromium } = require("playwright");
const saveZip = require("./saveZip.cjs");

test("OPFS commits complete batches, isolates tabs and rolls back failed writes", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const context = await browser.newContext();
	const url = process.env.BATCHPIX_URL || "http://127.0.0.1:5173/";
	const page = await context.newPage();
	page.setDefaultTimeout(15000);
	const errors = [];
	page.on("pageerror", error => errors.push(error.message));
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const idle = () => page.waitForFunction(() => !document.querySelector(".panel-toolbar button").disabled &&
		document.querySelector(".status-pill")?.textContent.trim() === "idle");
	const list = tab => tab.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const sessions = await root.getDirectoryHandle("batchpix-sessions");
		const files = {};
		async function walk(dir, prefix) {
			for await (const [name, entry] of dir) {
				if (entry.kind === "directory") await walk(entry, prefix + name + "/");
				else files[prefix + name] = (await entry.getFile()).size;
			}
		}
		await walk(sessions, "");
		return files;
	});
	await page.goto(url);
	await page.locator(".empty-batch").waitFor();
	const sample = name => require("node:fs").readFileSync(resolve(__dirname, "../../../assets/exportedPics", name));
	await page.locator('input[type="file"]').setInputFiles([
		{ name: "bridge.png", mimeType: "image/png", buffer: sample("bridge.png") },
		{ name: "bridge.jpg", mimeType: "image/jpeg", buffer: sample("thinking.jpeg") },
	]);
	await click("bridge.png");
	await page.getByRole("button", { name: "JSON", exact: true }).click();
	const pipeline = async filter => {
		await page.locator(".cm-content").click();
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.insertText(JSON.stringify({
			pipeline: [{ filter }], output_suffix: "_out",
			statistics: { histograms: { greyscale: true } },
		}));
		await click("Process");
		await idle();
	};
	await pipeline("invert");
	await page.locator('img[alt="bridge_out.png processed"]').waitFor();
	const first = await list(page);
	const paths = Object.keys(first);
	const session = paths[0].split("/")[0];
	const expected = ["bridge_out.png", "bridge_out.jpg", "stats/bridge_out.png_stats.json",
		"stats/bridge_out.jpg_stats.json", "stats/bridge_out.png_greyscale.png", "stats/bridge_out.jpg_greyscale.png"];
	assert.deepEqual(paths.sort(), expected.map(name => session + "/" + name).sort());
	assert.ok(Object.values(first).every(size => size > 0));
	await pipeline("invalid-filter");
	await page.getByText("Pipeline rejected", { exact: true }).waitFor();
	assert.deepEqual(await list(page), first);
	await page.evaluate(() => {
		const proto = FileSystemWritableFileStream.prototype;
		const write = proto.write;
		let count = 0;
		proto.write = function (bytes) {
			if (++count !== 2) return write.call(this, bytes);
			proto.write = write;
			return Promise.reject(new DOMException("Test quota", "QuotaExceededError"));
		};
	});
	await pipeline("bnw");
	await page.getByText(/Browser storage is full/).waitFor();
	assert.deepEqual(await list(page), first);
	await page.evaluate(() => {
		window.showSaveFilePicker = undefined;
		window.showDirectoryPicker = undefined;
	});
	await click("Download");
	const zipOption = page.getByRole("button", { name: ".zip", exact: true });
	await page.getByText(/browser doesn’t support ZIP export/).waitFor();
	assert.ok(await zipOption.isDisabled());
	assert.ok(await page.getByRole("button", { name: "Folder", exact: true }).isDisabled());
	await page.keyboard.press("Escape");
	await page.getByRole("dialog").waitFor({ state: "hidden" });
	await idle();
	assert.deepEqual(await list(page), first);
	await page.evaluate(() => {
		window.showSaveFilePicker = async () => { throw new DOMException("Dismissed", "AbortError"); };
	});
	const failures = page.getByText("Download failed", { exact: true });
	await failures.waitFor({ state: "hidden" });
	await click("Download");
	await click(".zip");
	await idle();
	assert.equal(await failures.count(), 0);
	await page.evaluate(() => {
		window.showSaveFilePicker = async () => ({
			createWritable: async () => new WritableStream({
				write() { throw new Error("Destination full"); },
			}),
		});
	});
	await click("Download");
	await click(".zip");
	await failures.waitFor();
	await idle();
	assert.deepEqual(await list(page), first);
	await t.diagnostic("Unavailable picker, dismissed dialog and failed write retained the batch");
	// Pause the second input so Cancel runs after one entry was written.
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const target = await root.getFileHandle("existing.zip", { create: true });
		const stream = await target.createWritable();
		await stream.write("original");
		await stream.close();
		window.showSaveFilePicker = async () => target;
		const proto = FileSystemFileHandle.prototype;
		const getFile = proto.getFile;
		let reads = 0;
		proto.getFile = async function () {
			if (++reads === 2) {
				proto.getFile = getFile;
				await new Promise(resolve => { window.resumeRead = resolve; });
			}
			return getFile.call(this);
		};
	});
	await click("Download");
	await click(".zip");
	await page.getByText(/Exporting 1 \/ /).waitFor();
	await page.waitForFunction(() => !!window.resumeRead);
	assert.ok(await page.getByRole("button", { name: "Process", exact: true }).isDisabled());
	await click("Cancel");
	await page.evaluate(() => window.resumeRead());
	await page.getByRole("button", { name: "Download", exact: true }).waitFor();
	assert.equal(await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const handle = await root.getFileHandle("existing.zip");
		const text = await (await handle.getFile()).text();
		await root.removeEntry("existing.zip");
		return text;
	}), "original");
	assert.deepEqual(await list(page), first);
	// Exercise the same processed JPEG, PNG, histograms and JSON through both exporters.
	await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		window.showDirectoryPicker = () => root.getDirectoryHandle("folder-export", { create: true });
	});
	await click("Download");
	await click("Folder");
	await idle();
	const zip = await saveZip(page);
	await page.getByText("Saved test.zip", { exact: true }).waitFor();
	for (const name of expected) {
		const bytes = await zip.file(name).async("nodebuffer");
		assert.equal(bytes.length, first[session + "/" + name]);
		const exported = await page.evaluate(async path => {
			const root = await navigator.storage.getDirectory();
			let dir = await root.getDirectoryHandle("folder-export");
			const parts = path.split("/");
			if (parts.length === 2) dir = await dir.getDirectoryHandle(parts[0]);
			const file = await (await dir.getFileHandle(parts.at(-1))).getFile();
			return Array.from(new Uint8Array(await file.arrayBuffer()));
		}, name);
		assert.deepEqual(bytes, Buffer.from(exported));
		if (name.endsWith(".json")) assert.ok(JSON.parse(bytes).greyscale);
	}
	await t.diagnostic("Rejected pipeline and quota failure retained the previous images, JSON and histograms");
	await page.evaluate(() => {
		const root = navigator.storage.getDirectory;
		navigator.storage.getDirectory = () => {
			navigator.storage.getDirectory = root;
			return Promise.reject(new DOMException("Storage disabled", "SecurityError"));
		};
	});
	await pipeline("bnw");
	await page.getByText("Private storage unavailable", { exact: true }).waitFor();
	assert.deepEqual(await list(page), first);
	await pipeline("bnw");
	const second = await list(page);
	assert.equal(Object.keys(second).length, 6);
	assert.ok(Object.keys(second).every(path => !path.startsWith(session)));
	await click("Remove bridge.jpg");
	await page.locator('.thumb[title="bridge.jpg"]').waitFor({ state: "detached" });
	const remaining = await list(page);
	assert.equal(Object.keys(remaining).length, 3);
	assert.ok(Object.keys(remaining).every(path => path.includes("bridge_out.png")));
	const other = await context.newPage();
	await other.goto(url);
	await other.locator(".empty-batch").waitFor();
	assert.deepEqual(await list(other), remaining);
	await page.close();
	await other.reload();
	await other.locator(".empty-batch").waitFor();
	await other.waitForFunction(async () => {
		const root = await navigator.storage.getDirectory();
		const sessions = await root.getDirectoryHandle("batchpix-sessions");
		return (await sessions.keys().next()).done;
	});
	assert.deepEqual(errors, []);
	await t.diagnostic("Reprocessing, individual removal, concurrent tab and abandoned session cleanup passed");
});
