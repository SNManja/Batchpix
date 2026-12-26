// Run from the repository root. JSONL on stdout.
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const { performance } = require("node:perf_hooks");
const frontend = createRequire(resolve("frontend/package.json"));
const esbuild = frontend("esbuild");
const JSZip = frontend("jszip");
const assert = require("node:assert/strict");

function bundle(contents, globalName) {
	return esbuild.buildSync({
		stdin: { contents, loader: "ts", resolveDir: resolve("frontend/src/storage") },
		bundle: true, minify: true, write: false, globalName,
	}).outputFiles[0].text;
}

async function main() {
	const baseline = bundle(execFileSync("git", ["show", "4e0de73:frontend/src/storage/OutputStorage.ts"], { encoding: "utf8" }), "baseline");
	const current = bundle('export { zipExporter } from "../export/ZipExporter"', "current");
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	try {
		const page = await browser.newPage();
		await page.route("https://bench.test/**", route => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
		await page.goto("https://bench.test/");
		await page.addScriptTag({ content: baseline });
		await page.addScriptTag({ content: current });
		for (const [fixture, count] of [["thinking.jpeg", 20], ["perito_moreno.png", 20], ["miles.ppm", 20], ["miles.ppm", 100]]) {
			const bytes = readFileSync("assets/exportedPics/" + fixture);
			await page.evaluate(async ({ data, fixture, count }) => {
				const root = await navigator.storage.getDirectory();
				window.target = await root.getFileHandle("result.zip", { create: true });
				window.showSaveFilePicker = async () => target;
				window.store = await baseline.OutputStorage.create();
				const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
				for (let i = 0; i < count; i++) {
					await store.save([{ name: i + "-" + fixture, stats: false, bytes }]);
				}
			}, { data: bytes.toString("base64"), fixture, count });
			for (let repeat = 1; repeat <= 4; repeat++) {
				for (const method of repeat % 2 ? ["blob", "stream"] : ["stream", "blob"]) {
					const download = method === "blob" && page.waitForEvent("download");
					const start = performance.now();
					await page.evaluate(async method => {
						if (method === "blob") return store.download("result.zip");
						await current.zipExporter.export(store.files.entries(), {
							suggestedName: "result", signal: new AbortController().signal, onProgress() {},
						});
					}, method);
					const path = download && await (await download).path();
					const ms = Math.round(performance.now() - start);
					const archive = path ? readFileSync(path) : Buffer.from(await page.evaluate(async () => {
						const reader = new FileReader();
						const done = new Promise((resolve, reject) => {
							reader.onload = () => resolve(reader.result.split(",")[1]);
							reader.onerror = () => reject(reader.error);
						});
						reader.readAsDataURL(await target.getFile());
						return done;
					}), "base64");
					const zip = await JSZip.loadAsync(archive);
					assert.equal(Object.keys(zip.files).length, count);
					for (let i = 0; i < count; i++) {
						assert.ok(bytes.equals(await zip.file(i + "-" + fixture).async("nodebuffer")));
					}
					console.log(JSON.stringify({ chromium: browser.version(), fixture, count, repeat, method, ms, zipBytes: archive.length }));
					if (download) await (await download).delete();
				}
			}
			await page.evaluate(() => store.dispose());
		}
	} finally {
		await browser.close();
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
