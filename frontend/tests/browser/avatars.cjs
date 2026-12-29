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
	assert.equal(await page.getByTitle("Capybara").count(), 0);
	for (const creature of ["Pup", "Dragon", "Gecko", "Giraffe", "Bear", "Penguin"]) await click(creature);
	await click("Face");
	await click("Cross-eyed");
	await click("Amber");
	await click("Smirk");
	await click("Judgmental");
	await click("Rainbow");
	await click("Anime eyes");
	assert.equal(await page.getByTitle("Anime smile").count(), 0);
	await click("Disgusted");
	await click("Extras");
	await click("Santa");
	await click("Reindeer");
	await click("Brain");
	for (const hat of ["Party hat", "Fedora", "Baseball cap", "Cowboy hat"]) await click(hat);
	await click("Creature");
	await click("Monkey");
	await page.getByLabel("Body spectrum").fill("#a86846");
	await click("Scene");
	for (const scene of ["Flames", "Ice", "Water", "Earth", "Plasma", "Castle",
		"Enchanted forest", "Cyberpunk", "Cemetery", "Desert", "Japan", "Swamp", "Crystal cave", "Jurassic", "Vaporwave", "Matrix", "Gaming room", "Apocalypse"]) await click(scene);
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
			if (tab === "Scene") {
				const grid = dialog.locator("[data-part=bg] .variants");
				const positions = () => dialog.locator(".portrait-main, .swatches, .rgb-input, footer").evaluateAll(
					nodes => nodes.map(node => node.getBoundingClientRect().top),
				);
				const before = await positions();
				await grid.evaluate(el => { el.scrollTop = el.scrollHeight; });
				if (process.env.AVATAR_SCREENSHOTS) await dialog.screenshot({path:process.env.AVATAR_SCREENSHOTS+"/scene-"+width+".png"});
				assert.ok(await grid.evaluate(el => el.clientHeight > 0 && el.scrollTop > 0));
				assert.ok(await grid.evaluate(el => {
					const tiles = el.querySelectorAll("button");
					return tiles[5].getBoundingClientRect().top >= tiles[0].getBoundingClientRect().bottom;
				}));
				assert.deepEqual(await positions(), before);
				assert.ok(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight));
			}
			if (tab === "Extras") {
				const grid = dialog.locator("[data-part=extra] .variants");
				assert.equal(await grid.locator("button svg").evaluateAll(
					tiles => new Set(tiles.map(tile => tile.innerHTML)).size,
				), 32);
				await grid.evaluate(el => { el.scrollTop = el.scrollHeight; });
				assert.ok(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight));
			}
			if (tab === "Face") {
				assert.equal(await dialog.getByTitle("Lollipop").count(), 0);
				const save = dialog.locator("footer button");
				const initial = await save.boundingBox();
				for (const [part, count] of [["eyes", 27], ["mouth", 25]]) {
					const grid = dialog.locator(`[data-part=${part}] .variants`);
					assert.equal(await grid.locator('button svg[viewBox="0 0 32 32"]:has(path)').count(), count);
					const preview = await dialog.locator(".portrait-main svg").innerHTML();
					assert.equal(await grid.locator('button[aria-pressed="true"] svg').innerHTML(), preview);
					assert.equal(await grid.locator("button svg").evaluateAll(
						tiles => new Set(tiles.map(tile => tile.innerHTML)).size,
					), count);
					await grid.evaluate(el => { el.scrollTop = el.scrollHeight; });
					assert.ok(await grid.evaluate(el => el.scrollTop > 0 && el.firstElementChild.clientWidth >= 55));
					assert.deepEqual(await save.boundingBox(), initial);
				}
				if (process.env.AVATAR_SCREENSHOTS) await dialog.screenshot({path:process.env.AVATAR_SCREENSHOTS+"/face-"+width+".png"});
				assert.equal(await dialog.evaluate(el => el.scrollHeight <= el.clientHeight), true);
			}
			assert.equal(await tabTop(), top);
		}
	}
	assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), true);
	if (process.env.AVATAR_SCREENSHOTS) await dialog.screenshot({ path: process.env.AVATAR_SCREENSHOTS + "/editor-desktop.png" });
	await click("Save avatar");
	await checkImage(".account-trigger img", 2);
	const profile = await db("user_avatars").where({ user_id: user.id }).first();
	assert.equal(profile.config.species, "tiger");
	assert.equal(profile.config.eyes, "anime");
	assert.equal(profile.config.mouth, "disgusted");
	assert.equal(profile.config.extra, "cowboy-hat");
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
