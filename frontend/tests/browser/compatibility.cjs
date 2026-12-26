const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

test("startup blocks only critical incompatibilities before loading WASM", async t => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 390, height: 600 } });
	page.setDefaultTimeout(8000);
	const url = process.env.BATCHPIX_URL || "http://127.0.0.1:5173/";
	const errors = [];
	let requests = 0;
	page.on("pageerror", error => errors.push(error.message));
	page.on("request", request => {
		if (request.url().endsWith("/wasm/engine.js")) requests++;
	});
	await page.addInitScript(() => {
		if (typeof window === "undefined") return;
		window.showSaveFilePicker = undefined;
		switch (sessionStorage.getItem("scenario")) {
			case "storage":
				navigator.storage.getDirectory = async () => { throw new DOMException("Denied", "SecurityError"); };
				break;
			case "isolation":
				Object.defineProperty(window, "crossOriginIsolated", { value: false });
				Object.defineProperty(navigator, "serviceWorker", { value: undefined });
				break;
			case "memory":
				window.SharedArrayBuffer = undefined;
				break;
			case "optional":
				break;
			default:
				window.WebAssembly = undefined;
				window.Worker = undefined;
				Object.defineProperty(navigator, "locks", { value: undefined });
		}
	});
	await page.goto(url);
	const alert = page.getByRole("alert");
	for (const title of ["WebAssembly unavailable", "Web Workers unavailable", "Web Locks unavailable"]) {
		await alert.getByText(title, { exact: true }).waitFor();
	}
	assert.equal(await page.locator(".app-shell").count(), 0);
	assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
	for (const [scenario, title] of [
		["storage", "Cannot write to private storage"],
		["isolation", "Cross-origin isolation required"],
		["memory", "Shared memory unavailable"],
		["optional", null],
	]) {
		await page.evaluate(value => sessionStorage.setItem("scenario", value), scenario);
		await page.getByRole("button", { name: "Try again" }).click();
		if (title) await alert.getByText(title).waitFor();
		else await page.locator(".thumb").first().waitFor();
		if (title) assert.equal(requests, 0);
		else assert.ok(requests > 0);
	}
	await page.getByRole("button", { name: "Download", exact: true }).click();
	assert.ok(await page.getByRole("button", { name: ".zip", exact: true }).isDisabled());
	assert.deepEqual(errors, []);
});
