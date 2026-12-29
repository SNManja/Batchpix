const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const backend = createRequire(require.resolve("../../../backend/package.json"));
const connection = process.env.BATCHPIX_TEST_DATABASE_URL;

test("Create, edit and display a server-rendered avatar", { skip: !connection }, async (t) => {
	const schema = "profiles_" + randomUUID().replaceAll("-", "");
	const db = backend("knex")({ client: "pg", connection, searchPath: [schema] });
	const app = backend("fastify")();
	t.after(async () => {
		await app.close();
		try {
			await db.raw("DROP SCHEMA IF EXISTS ?? CASCADE", [schema]);
		} finally {
			await db.destroy();
		}
	});
	await db.raw("CREATE SCHEMA ??", [schema]);
	for (const table of ["users", "sessions", "presets", "preset_likes"]) {
		const sql = await readFile(backend.resolve("./src/db/sql/" + table + ".sql"), "utf8");
		await db.raw(sql.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""));
	}
	await (await import("../../../backend/src/db/migrations/20261228000000_username_changes.js")).up(db);
	await (
		await import("../../../backend/src/db/migrations/20261228000001_create_user_avatars.js")
	).up(db);
	app.decorate("db", db);
	app.register(backend("@fastify/cookie"));
	app.register(backend("@fastify/rate-limit"), { max: 100 });
	app.register((await import("../../../backend/src/plugins/auth.js")).default);
	for (const route of ["user", "avatar", "preset"])
		app.register((await import("../../../backend/src/routes/" + route + "-routes.js")).default);
	const [user] = await db("users").insert({ email: "avatar@example.test" }).returning("*");
	const { createSession } = await import("../../../backend/src/repos/sessions.repository.js");
	const session = await createSession(db, user.id);
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
	});
	page.setDefaultTimeout(8000);
	const errors = [];
	page.on("pageerror", (err) => errors.push(err.message));
	await page.route(
		(url) => url.pathname.startsWith("/api/"),
		async (route) => {
			const req = route.request();
			const url = new URL(req.url());
			if (url.pathname.endsWith("health")) return route.fulfill({ json: true });
			const res = await app.inject({
				method: req.method(),
				url: url.pathname + url.search,
				cookies: { session_id: session },
				payload: req.postData() ? req.postDataJSON() : undefined,
			});
			await route.fulfill({
				status: res.statusCode,
				body: res.rawPayload,
				contentType: res.headers["content-type"],
			});
		},
	);
	const click = (name) => page.getByRole("button", { name, exact: true }).click();
	const checkImage = async (selector, rev) => {
		await page.waitForFunction(
			([selector, rev]) => {
				const img = document.querySelector(selector);
				return img?.naturalWidth === 128 && img.src.endsWith("/" + rev + ".png");
			},
			[selector, rev],
		);
	};
	await page.goto(process.env.BATCHPIX_URL || "http://localhost:5173/");
	await page.getByLabel("Username", { exact: true }).fill("avatar_tester");
	await click("Customize");
	await click("Monkey");
	await page.getByLabel("Body spectrum").fill("#a86846");
	await click("Scene");
	await click("Rolling hills");
	assert.equal(await page.locator(".avatar-dialog").evaluate(el=>el.scrollWidth<=el.clientWidth),true);
	await click("Done");
	if (process.env.AVATAR_SCREENSHOTS) await page.screenshot({path:process.env.AVATAR_SCREENSHOTS+"/onboarding.png"});
	await click("Save");
	await checkImage(".account-trigger img", 1);
	await page.reload();
	await click("Account: avatar_tester");
	await click("Edit avatar");
	await page.getByTitle("Monkey").waitFor();
	assert.equal(await page.getByTitle("Monkey").getAttribute("aria-pressed"), "true");
	assert.equal(await page.getByLabel("Body spectrum").inputValue(), "#a86846");
	await click("Tiger");
	await click("Cancel");
	await click("Account: avatar_tester");
	await click("Edit avatar");
	assert.equal(await page.getByTitle("Monkey").getAttribute("aria-pressed"),"true");
	await click("Tiger");
	if(process.env.AVATAR_SCREENSHOTS) await page.screenshot({path:process.env.AVATAR_SCREENSHOTS+"/edit.png"});
	const dialog = page.locator(".avatar-dialog");
	const tabTop = () => dialog.locator("nav").evaluate(el => el.getBoundingClientRect().top);
	for (const [width, height] of [[390, 844], [1280, 800]]) {
		await page.setViewportSize({ width, height });
		const top = await tabTop();
		for (const tab of ["Face", "Extras", "Style", "Scene", "Creature"]) {
			await click(tab);
			assert.equal(await tabTop(), top);
		}
	}
	assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true);
	if (process.env.AVATAR_SCREENSHOTS) await dialog.screenshot({ path: process.env.AVATAR_SCREENSHOTS + "/editor-desktop.png" });
	await click("Save avatar");
	await checkImage(".account-trigger img", 2);
	const profile = await db("user_avatars").where({ user_id: user.id }).first();
	assert.equal(profile.config.species, "tiger");
	assert.equal(profile.config.bg, "rolling-hills");
	await db("presets").insert({
		creator_id: user.id,
		name: "Test preset",
		pipeline: "[]",
		hash: randomUUID(),
	});
	await page.setViewportSize({ width: 1280, height: 800 });
	await click("Presets");
	await click("Community");
	await checkImage(".preset-card img.profile-avatar", 2);
	assert.deepEqual(errors, []);
	await db("users").where({ id: user.id }).delete();
	assert.equal(await db("avatar_images").first(), undefined);
});
