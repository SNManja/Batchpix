const { resolve } = require("node:path");

module.exports = async function loadImages(page, names = ["bridge.png"]) {
	const files = names.map(name => resolve(__dirname, "../../../assets/exportedPics", name));
	await page.locator('input[type="file"]').setInputFiles(files);
	await page.locator(".thumb").nth(files.length - 1).waitFor();
};
