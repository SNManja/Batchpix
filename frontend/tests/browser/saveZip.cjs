const JSZip = require("jszip");

// Substitute only the OS dialog. Chromium writes to a real file handle.
module.exports = async function saveZip(page) {
	await page.evaluate(() => {
		window.showSaveFilePicker = async ({ suggestedName }) => {
			if (!suggestedName.endsWith(".zip")) throw new Error("Missing ZIP extension");
			const root = await navigator.storage.getDirectory();
			return root.getFileHandle("test.zip", { create: true });
		};
	});
	const download = page.getByRole("button", { name: "Download", exact: true });
	await download.click();
	await page.getByRole("button", { name: ".zip", exact: true }).click();
	await download.waitFor();
	const bytes = await page.evaluate(async () => {
		const root = await navigator.storage.getDirectory();
		const handle = await root.getFileHandle("test.zip");
		const file = await handle.getFile();
		const data = await file.arrayBuffer();
		await root.removeEntry("test.zip");
		return Array.from(new Uint8Array(data));
	});
	return JSZip.loadAsync(Buffer.from(bytes), { checkCRC32: true });
};
