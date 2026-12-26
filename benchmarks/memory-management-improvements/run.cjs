// Linux, Node 22, Playwright. Usage in README.md. Each row is one independent run.
const { chromium } = require("playwright");
const { readFile, mkdtemp, copyFile, rm, stat, appendFile } = require("node:fs/promises");
const { resolve, join, extname } = require("node:path");
const { tmpdir } = require("node:os");
const assert = require("node:assert/strict");
const { setTimeout: sleep } = require("node:timers/promises");
const { performance } = require("node:perf_hooks");
const { createRequire } = require("node:module");
const zip = createRequire(resolve(__dirname, "../../frontend/package.json"))("jszip");
const [builds, report, before = "df91d0a", after = "9db0ab2"] = process.argv.slice(2);
const sizes = (process.env.SIZES || "1,10,50,100").split(",").map(Number);
const repeats = Number(process.env.REPEATS || 3);
const source = resolve(process.env.FIXTURE || resolve(__dirname, "../../assets/exportedPics/miles.ppm"));
const filter = process.env.FILTER || "invert";
const origin = "http://127.0.0.1:5175/";
const mime = { ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm",
	".html": "text/html", ".svg": "image/svg+xml" };

// Only serve the local demo assets. No changes to the production bundle on disk.
async function serve(context, rev) {
	const root = resolve(builds, rev, "frontend/dist-demo");
	await context.route("**/*", async route => {
		const url = new URL(route.request().url());
		if (!url.href.startsWith(origin)) return route.abort();
		const path = join(root, url.pathname === "/" ? "index.html" : url.pathname);
		let body = await readFile(path);
		if (path.endsWith("/wasm/engine.js")) body = body.toString() + `
			if (typeof window !== "undefined") {
				const factory = createEngine;
				createEngine = async options => {
					const module = await factory(options);
					window.scratchBytes = () => {
						const fs = module.FS;
						let bytes = 0;
						for (const dir of ["/pics", "/output", "/output/stats"]) {
							if (!fs.analyzePath(dir).exists) continue;
							for (const name of fs.readdir(dir)) {
								const info = fs.stat(dir + "/" + name);
								if (!fs.isDir(info.mode)) bytes += info.size;
							}
						}
						return bytes;
					};
					return module;
				};
			}`;
		await route.fulfill({ body, contentType: mime[extname(path)] || "application/octet-stream",
			headers: { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" } });
	});
	await context.addInitScript(() => {
		WebAssembly.Memory = new Proxy(WebAssembly.Memory, {
			construct(target, args) {
				const memory = new target(...args);
				window.wasmSize = () => memory.buffer.byteLength;
				return memory;
			},
		});
	});
}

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

async function trial(rev, files, repeat, includeZip) {
	const context = await chromium.launchPersistentContext("", {
		headless: true, executablePath: process.env.CHROMIUM_PATH, acceptDownloads: true,
	});
	try {
		await serve(context, rev);
		const page = context.pages()[0];
		const browser = context.browser();
		const cdp = await browser.newBrowserCDPSession();
		const row = { rev, filter, n: files.length, repeat, chromium: browser.version(),
			fixture: source.split("/").pop(), inputBytes: (await stat(source)).size * files.length };
		const errors = [];
		page.on("pageerror", error => errors.push(error.message));
		page.setDefaultTimeout(120000);
		const click = name => page.getByRole("button", { name, exact: true }).click();
		const idle = n => page.waitForFunction(n =>
			document.querySelectorAll(".thumb").length === n &&
			!document.querySelector(".btn-white").disabled &&
			document.querySelector(".status-pill").textContent.trim() === "idle", n);
		await page.goto(origin);
		await page.locator(".thumb").first().waitFor();
		await click("Clear");
		await click("Yes, delete all");
		await idle(0);
		await page.locator('select[aria-label="Filter"]').selectOption(filter);
		await click("+ Add filter");
		await sleep(350);
		async function snapshot() {
			const sizes = await page.evaluate(() => ({ wasmBytes: wasmSize(), memfsBytes: scratchBytes() }));
			return { ...sizes, pssKiB: await pss(cdp) };
		}
		async function stage(action) {
			const samples = [];
			let active = true;
			const sample = (async () => {
				while (active) {
					samples.push(await pss(cdp));
					await sleep(80);
				}
			})();
			const start = performance.now();
			let ms;
			try {
				await action();
				ms = Math.round(performance.now() - start);
			} finally {
				active = false;
				await sample;
			}
			const end = await snapshot();
			return { ...end, ms, samples: samples.length, peakKiB: Math.max(end.pssKiB, ...samples) };
		}
		row.base = await snapshot();
		row.load = await stage(async () => {
			await page.locator('input[type="file"]').setInputFiles(files);
			await idle(files.length);
		});
		row.process = await stage(async () => {
			await page.locator(".btn-white").evaluate(el => el.click());
			await idle(files.length);
		});
		await page.locator(".thumb").last().click();
		await page.waitForFunction(() => document.querySelectorAll(".image-slot-img").length === 2 &&
			[...document.querySelectorAll(".image-slot-img")].every(img => img.naturalWidth > 0));
		row.preview = await snapshot();
		if (includeZip) {
			let download;
			row.zip = await stage(async () => {
				const event = page.waitForEvent("download");
				await click("Download");
				download = await event;
				await download.path();
			});
			const archive = await zip.loadAsync(await readFile(await download.path()));
			const names = Object.keys(archive.files).filter(name => !archive.files[name].dir);
			assert.equal(names.length, files.length);
			if (process.env.HASH_OUTPUT === "1") {
				// Hash uncompressed entries after the timed download, not ZIP metadata.
				const digest = require("node:crypto").createHash("sha256");
				for (const name of names.sort()) {
					digest.update(name);
					digest.update(await archive.file(name).async("nodebuffer"));
				}
				row.outputDigest = digest.digest("hex");
			}
			row.zipBytes = (await stat(await download.path())).size;
		}
		await click("Clear");
		await click("Yes, delete all");
		await idle(0);
		await sleep(500);
		row.clear = await snapshot();
		assert.equal(row.clear.memfsBytes, 0);
		assert.deepEqual(errors, []);
		return row;
	} finally {
		await context.close();
	}
}

async function main() {
	assert.ok(builds && report && sizes.every(n => n > 0 && Number.isInteger(n)));
	const tmp = await mkdtemp(join(tmpdir(), "batchpix-inputs-"));
	try {
		const paths = [];
		for (let i = 0; i < Math.max(...sizes); i++) {
			const path = join(tmp, "image-" + i + extname(source));
			await copyFile(source, path);
			paths.push(path);
		}
		for (let r = 1; r <= repeats; r++) {
			for (const [i, n] of sizes.entries()) {
				for (const rev of (r + i) % 2 ? [before, after] : [after, before]) {
					const row = await trial(rev, paths.slice(0, n), r, process.env.SKIP_ZIP !== "1");
					await appendFile(report, JSON.stringify(row) + "\n");
					console.log(rev, n, r, "ms", row.process.ms, "peak MiB", Math.round(row.process.peakKiB / 1024));
				}
			}
		}
	} finally {
		await rm(tmp, { recursive: true, force: true });
	}
}
main().catch(error => { console.error(error); process.exitCode = 1; });
