const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { test } = require("node:test");

test("onboarding and account edits share the username policy", async (t) => {
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
	page.setDefaultTimeout(7000);
	const user = { id: "1", username: null, email: "test@example.test" };
	await page.route("**/api/me", (route) => route.fulfill({ json: { user } }));
	await page.route("**/api/me/updateUsername", (route) => {
		const { username } = route.request().postDataJSON();
		if (username === "taken") return route.fulfill({ status: 409, json: { error: "USERNAME_TAKEN" } });
		user.username = username;
		user.username_available_at = new Date(Date.now() + 30 * 86400000).toISOString();
		return route.fulfill({ json: { user } });
	});
	const click = (name) => page.getByRole("button", { name, exact: true }).click();
	const input = page.getByLabel("Username", { exact: true });
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await input.fill("Taken");
	await click("Save");
	await page.getByText("That username is already taken.").waitFor();
	await input.fill("First");
	await click("Save");
	await click("Account: first");
	await click("Change username");
	await page.getByText(/You can change your username on/).waitFor();
	assert.equal(await input.isDisabled(), true);
	await click("Close");
	user.username_available_at = null;
	await page.reload();
	await click("Account: first");
	await click("Change username");
	await input.fill("Second");
	await click("Save");
	await page.getByRole("button", { name: "Account: second" }).waitFor();
});
