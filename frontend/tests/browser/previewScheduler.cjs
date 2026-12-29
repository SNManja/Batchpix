const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");

// Run against Vite so the scheduler can be tested before it is wired to the UI.
test("Preview isolates one result from both batch destinations and cleans up on cancellation", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	const url = process.env.BATCHPIX_URL || "http://localhost:5173/";
	await page.route(url, async route => {
		const response = await route.fetch();
		await route.fulfill({ response, body: "<!doctype html><title>Scheduler test</title>" });
	});
	await page.goto(url);
	const result = await page.evaluate(async () => {
		const { initEngine } = await import("/src/engineInitializers/initEngine.ts");
		const { MemfsAccessor } = await import("/src/memfs/MemfsAccessor.ts");
		const { runBatch } = await import("/src/engine/BatchScheduler.ts");
		const { runPreview } = await import("/src/engine/PreviewScheduler.ts");
		const engine = await initEngine();
		const memfs = new MemfsAccessor(engine);
		const { items } = await memfs.uploadFiles(["a.ppm", "b.ppm"].map(name =>
			new File(["P6\n4 1\n255\n", new Uint8Array([0, 255, 0, 255, 0, 255]), "abcdef"], name)), []);
		const root = await navigator.storage.getDirectory();
		const output = await root.getDirectoryHandle("destination", { create: true });
		const list = async dir => {
			const names = [];
			for await (const name of dir.keys()) names.push(name);
			return names.sort();
		};
		const base = { engine, memfs, signal: new AbortController().signal, onWarning() {} };
		let definitive;
		const batch = {
			...base, images: items, document: JSON.stringify({ pipeline: [], output_extension: "ppm" }),
			onProgress(images) { definitive = images; },
		};
		const storage = await runBatch(batch);
		const original = definitive[1].processed;
		const bytes = async handle => Array.from(new Uint8Array(await (await handle.getFile()).arrayBuffer()));
		const before = await bytes(original);
		const sessions = await root.getDirectoryHandle("batchpix-sessions");
		const [saved] = await list(sessions);
		const names = [];
		const process = engine.processImage.bind(engine);
		engine.processImage = (pipeline, name, done) => {
			names.push(name);
			process(pipeline, name, done);
		};
		const request = {
			...base, image: definitive[1], folder: { output, conflicts: "overwrite" },
			document: JSON.stringify({ pipeline: [{ filter: "invert" }], statistics: {} }),
		};
		const preview = await runPreview(request);
		const temporary = (await list(sessions)).find(name => name !== saved);
		const files = await list(await sessions.getDirectoryHandle(temporary));
		const inverted = await bytes(preview.result);
		const changed = inverted.slice(-12, -6).every((value, i) => value === 255 - before.slice(-12)[i]);
		const processed = names.slice();
		await preview.dispose();
		const controller = new AbortController();
		const pending = runPreview({ ...request, signal: controller.signal });
		const concurrent = await runBatch(batch).catch(error => error.message);
		controller.abort();
		const cancelled = await pending.catch(error => error.name);
		const invalid = await runPreview({ ...request, document: "{" }).catch(error => error.constructor.name);
		const preserved = definitive[1].processed === original &&
			JSON.stringify(before) === JSON.stringify(await bytes(original));
		const remaining = await list(sessions);
		await storage.dispose();
		const reference = await runBatch({ ...batch, document: request.document });
		const matchesBatch = JSON.stringify(inverted) === JSON.stringify(await bytes(reference.image("b.ppm")));
		await reference.dispose();
		return { files, processed, matchesBatch, changed, preserved, concurrent, cancelled, invalid, id: preview.imageId,
			isolated: remaining.length === 1 && remaining[0] === saved, external: await list(output) };
	});
	assert.deepEqual(result, {
		files: ["b.ppm"], processed: ["b.ppm"], matchesBatch: true, changed: true, preserved: true,
		concurrent: "The image engine is busy.", cancelled: "AbortError", invalid: "PipelineError",
		id: "b.ppm", isolated: true, external: [],
	});
});
