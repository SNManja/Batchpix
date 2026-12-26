// Linux. Run from the repository root. One fresh Chromium per trial.
const { chromium } = require("playwright");
const { readFile } = require("node:fs/promises");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const assert = require("node:assert/strict");
const frontend = createRequire(resolve("frontend/package.json"));
const { execFileSync } = require("node:child_process");
const method = process.argv[2];
assert.ok(["stream", "blob"].includes(method), "Specify stream or blob");
const bundle = frontend("esbuild").buildSync({
	stdin: {
		contents: method === "blob"
			? execFileSync("git", ["show", "4e0de73:frontend/src/storage/OutputStorage.ts"], { encoding: "utf8" })
			: 'export { zipExporter } from "./export/ZipExporter"; export { OutputStorage } from "./storage/OutputStorage"',
		resolveDir: resolve(method === "blob" ? "frontend/src/storage" : "frontend/src"), loader: "ts",
	},
	bundle: true, write: false, minify: true, globalName: "bench",
}).outputFiles[0].text;
const reader = frontend("esbuild").buildSync({
	stdin: {
		contents: 'export { ZipReader, BlobReader, Uint8ArrayWriter } from "@zip.js/zip.js"',
		resolveDir: resolve("frontend"),
	},
	bundle: true, write: false, minify: true, globalName: "verify",
}).outputFiles[0].text;
async function pss(cdp) {
	const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
	const values = await Promise.all(processInfo.map(async ({ id }) => {
		try {
			const smaps = await readFile("/proc/" + id + "/smaps_rollup", "utf8");
			return Number(smaps.match(/^Pss:\s+(\d+)/m)[1]);
		} catch (error) {
			if (error.code === "ENOENT" || error.code === "ESRCH") return 0;
			throw error;
		}
	}));
	const total = values.reduce((a, b) => a + b, 0);
	assert.ok(total > 0);
	return total;
}

async function measure(page, cdp, download) {
	await cdp.send("SystemInfo.getProcessInfo");
	await sleep(250);
	const idle = [];
	for (let i = 0; i < 5; i++) {
		idle.push(await pss(cdp));
		await sleep(25);
	}
	const baselineKiB = idle.sort((a, b) => a - b)[2];
	const start = performance.now();
	let done = false;
	const samples = [];
	const sample = async () => {
		while (!done) {
			const value = await pss(cdp);
			if (!done) samples.push([performance.now() - start, value]);
			await sleep(15);
		}
	};
	const exportZip = (async () => {
		if (download) {
			await page.evaluate(() => store.download("result.zip"));
			return (await download).path();
		}
		await page.evaluate(async () => {
			await bench.zipExporter.export(store.entries(), {
				suggestedName: "result", signal: new AbortController().signal, onProgress() {},
			});
		});
	})().finally(() => { done = true; });
	const [ms] = await Promise.all([exportZip.then(() => performance.now() - start), sample()]);
	assert.ok(samples.length, "No samples during export");
	const peakKiB = Math.max(...samples.map(([, value]) => value));
	const gaps = [...samples, [ms]].map(([time], i) => time - (i ? samples[i - 1][0] : 0));
	return { baselineKiB, peakKiB, deltaKiB: peakKiB - baselineKiB, ms: Math.round(ms),
		samples: samples.length, maxGapMs: Math.ceil(Math.max(...gaps)) };
}

async function trial(fixture, count, repeat) {
	const bytes = await readFile("assets/exportedPics/" + fixture);
	const context = await chromium.launchPersistentContext("", { executablePath: process.env.CHROMIUM_PATH });
	try {
		const browser = context.browser();
		const page = context.pages()[0];
		await page.route("https://bench.test/**", route => route.request().url().endsWith("/fixture")
			? route.fulfill({ body: bytes }) : route.fulfill({ contentType: "text/html", body: "<html></html>" }));
		await page.goto("https://bench.test/");
		await page.addScriptTag({ content: bundle });
		await page.evaluate(async ({ fixture, count }) => {
			const data = new Uint8Array(await (await fetch("/fixture")).arrayBuffer());
			const root = await navigator.storage.getDirectory();
			window.target = await root.getFileHandle("result.zip", { create: true });
			window.showSaveFilePicker = async () => target;
			window.store = await bench.OutputStorage.create();
			for (let i = 0; i < count; i++) {
				await store.save([{ name: i + "-" + fixture, stats: false, bytes: data }]);
			}
		}, { fixture, count });
		const renderer = await page.context().newCDPSession(page);
		await renderer.send("HeapProfiler.collectGarbage");
		const download = method === "blob" && page.waitForEvent("download", { timeout: 300000 });
		const stats = await measure(page, await browser.newBrowserCDPSession(), download);
		if (download) {
			await page.evaluate(() => {
				const input = document.createElement("input");
				input.type = "file";
				document.body.appendChild(input);
			});
			await page.locator("input").setInputFiles(await (await download).path());
		}
		await page.addScriptTag({ content: reader });
		const zipBytes = await page.evaluate(async ({ fixture, count }) => {
			const file = document.querySelector("input")?.files[0] ?? await target.getFile();
			const archive = new verify.ZipReader(new verify.BlobReader(file));
			const entries = await archive.getEntries();
			if (entries.length !== count) throw new Error("Wrong file count");
			const source = new Uint8Array(await (await fetch("/fixture")).arrayBuffer());
			for (const [index, entry] of entries.entries()) {
				const data = await entry.getData(new verify.Uint8ArrayWriter(), { checkSignature: true });
				if (entry.filename !== index + "-" + fixture || data.length !== source.length) throw new Error(entry.filename);
				for (let i = 0; i < data.length; i++) {
					if (data[i] !== source[i]) throw new Error("Mismatch in " + entry.filename);
				}
			}
			await archive.close();
			await store.dispose();
			return file.size;
		}, { fixture, count });
		console.log(JSON.stringify({ chromium: browser.version(), method, fixture, count, repeat,
			inputBytes: bytes.length * count, zipBytes, ...stats }));
	} finally {
		await context.close();
	}
}

async function main() {
	for (let repeat = 1; repeat <= 3; repeat++) {
		for (const count of repeat === 2 ? [200, 100, 20] : [20, 100, 200]) {
			for (const fixture of ["mountain.jpg", "miles.ppm"]) await trial(fixture, count, repeat);
		}
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
