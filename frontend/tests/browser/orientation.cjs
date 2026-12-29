const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("JPEG and PNG orientation survives conversion to PNG", async (t) => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	const click = (name) => page.getByRole("button", { name, exact: true }).click();
	await click("Clear");
	await click("Yes, delete all");
	await page.evaluate(async () => {
		const c = document.createElement("canvas");
		c.width = 48;
		c.height = 32;
		const ctx = c.getContext("2d");
		["red", "lime", "blue", "white"].forEach((color, i) => {
			ctx.fillStyle = color;
			ctx.fillRect((i % 2) * 24, Math.floor(i / 2) * 16, 24, 16);
		});
		function crc(data) {
			let value = -1;
			for (const byte of data) {
				value ^= byte;
				for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
			}
			return ~value;
		}
		const files = new DataTransfer();
		const root = await navigator.storage.getDirectory();
		const inputDir = await root.getDirectoryHandle("portrait-input", { create: true });
		const outputDir = await root.getDirectoryHandle("portrait-output", { create: true });
		window.showDirectoryPicker = async ({ mode }) => (mode === "read" ? inputDir : outputDir);
		for (const format of ["jpeg", "png"]) {
			const blob = await new Promise((resolve) => c.toBlob(resolve, "image/" + format, 1));
			const bytes = new Uint8Array(await blob.arrayBuffer());
			for (let n = 1; n <= 8; n++) {
				const le = n % 2 === 0;
				const tiff = new Uint8Array(26);
				const view = new DataView(tiff.buffer);
				view.setUint16(0, le ? 0x4949 : 0x4d4d);
				view.setUint16(2, 42, le);
				view.setUint32(4, 8, le);
				view.setUint16(8, 1, le);
				view.setUint16(10, 0x112, le);
				view.setUint16(12, 3, le);
				view.setUint32(14, 1, le);
				view.setUint16(18, n, le);
				const png = format === "png";
				const chunk = [101, 88, 73, 102, ...tiff];
				const sum = crc(chunk);
				const metadata = png
					? [0, 0, 0, tiff.length, ...chunk, sum >>> 24, sum >>> 16, sum >>> 8, sum]
					: [255, 225, 0, 8 + tiff.length, 69, 120, 105, 102, 0, 0, ...tiff];
				const pos = png ? 33 : 2;
				const file = new File(
					[bytes.slice(0, pos), new Uint8Array(metadata), bytes.slice(pos)],
					format + n + "." + format,
					{ type: blob.type },
				);
				files.items.add(file);
				if (n === 6) {
					const handle = await inputDir.getFileHandle(file.name, { create: true });
					const writer = await handle.createWritable();
					await writer.write(file);
					await writer.close();
				}
			}
		}
		const input = document.querySelector('input[type="file"]');
		input.files = files.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	});
	await page.locator(".thumb").nth(15).waitFor();
	await click("JSON");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(JSON.stringify({ pipeline: [], output_extension: "png" }));
	await click("Process");
	await page.locator('img[alt="jpeg1.png processed"]').waitFor();
	const observed = {};
	for (const format of ["jpeg", "png"]) {
		for (let n = 1; n <= 8; n++) {
			const name = format + n;
			await click(name + "." + format);
			const img = page.locator('img[alt="' + name + '.png processed"]');
			observed[name] = await img.evaluate(async (el) => {
				await el.decode();
				const c = document.createElement("canvas");
				const ctx = c.getContext("2d");
				ctx.drawImage(el, 0, 0, 48, 32);
				const corners = [
					[12, 8],
					[36, 8],
					[12, 24],
					[36, 24],
				].map(([x, y]) => {
					const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
					return Math.min(r, g, b) > 180 ? "W" : r > 180 ? "R" : g > 180 ? "G" : "B";
				});
				return [el.naturalWidth, el.naturalHeight, corners.join("")];
			});
		}
	}
	const expected = {};
	for (const format of ["jpeg", "png"]) {
		["RGBW", "GRWB", "WBGR", "BWRG", "RBGW", "BRWG", "WGBR", "GWRB"].forEach((order, i) => {
			expected[format + (i + 1)] = [...(i < 4 ? [48, 32] : [32, 48]), order];
		});
	}
	assert.deepEqual(observed, expected);

	// Exercise a filter and direct writes, then decode the actual files from disk.
	await click("Image source");
	await click("Local folder");
	await click("Input folder");
	await click("Output folder");
	await click("Confirm");
	await page.locator(".cm-content").click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText(
		JSON.stringify({ pipeline: [{ filter: "invert" }], output_extension: "png" }),
	);
	await click("Process");
	await page.waitForFunction(
		() =>
			document.querySelector(".status-pill")?.textContent.trim() === "idle" &&
			document.querySelector('img[alt="jpeg6.png processed"]'),
	);
	const exported = await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle("portrait-output");
		const sizes = [];
		for (const name of ["jpeg6.png", "png6.png"]) {
			const file = await (await dir.getFileHandle(name)).getFile();
			const bitmap = await createImageBitmap(file);
			const ctx = document.createElement("canvas").getContext("2d");
			ctx.drawImage(bitmap, 0, 0);
			const [r, g, b] = ctx.getImageData(8, 12, 1, 1).data;
			sizes.push([bitmap.width, bitmap.height, r > 180 && g > 180 && b < 50]);
			bitmap.close();
		}
		return sizes;
	});
	assert.deepEqual(exported, [
		[32, 48, true],
		[32, 48, true],
	]);
});
