const { chromium } = require("playwright");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const backend = createRequire(require.resolve("../../../backend/package.json"));
const connection = process.env.BATCHPIX_TEST_DATABASE_URL;

// Run against the full frontend. Route the preset API through Fastify without Google OAuth.
test("Community likes, ranking and personal library", { skip: !connection }, async t => {
	const schema = "likes_" + randomUUID().replaceAll("-", "");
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
	for (const table of ["users", "sessions", "presets"]) {
		const sql = await readFile(backend.resolve("./src/db/sql/" + table + ".sql"), "utf8");
		await db.raw(sql.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""));
	}
	const migration = await import("../../../backend/src/db/migrations/20261226000000_create_preset_likes.js");
	await migration.up(db);
	await (await import("../../../backend/src/db/migrations/20261228000001_create_user_avatars.js")).up(db);
	app.decorate("db", db);
	app.register(backend("@fastify/cookie"));
	app.register(backend("@fastify/rate-limit"), { max: 100 });
	app.register((await import("../../../backend/src/plugins/auth.js")).default);
	app.register((await import("../../../backend/src/routes/preset-routes.js")).default);
	const [user] = await db("users").insert({ username: "tester", email: "likes@example.test" }).returning("*");
	const { createSession } = await import("../../../backend/src/repos/sessions.repository.js");
	const session = await createSession(db, user.id);
	const [preset] = await db("presets").insert({
		name: "Night Sky", creator_id: user.id, hash: randomUUID(), pipeline: JSON.stringify([{ filter: "invert" }]),
	}).returning("id");
	const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
	t.after(() => browser.close());
	const page = await browser.newPage();
	page.setDefaultTimeout(8000);
	let signedIn = false;
	let fail = false;
	await page.route(url => url.pathname.startsWith("/api/"), async route => {
		const req = route.request();
		const url = new URL(req.url());
		if (url.pathname === "/api/me") return route.fulfill({ status: signedIn ? 200 : 401, json: { user } });
		if (url.pathname.endsWith("health")) return route.fulfill({ json: {} });
		if (fail && req.method() === "PUT") return route.fulfill({ status: 500 });
		const res = await app.inject({
			method: req.method(), url: url.pathname + url.search, cookies: signedIn ? { session_id: session } : {},
		});
		await route.fulfill({ status: res.statusCode, body: res.body, contentType: "application/json" });
	});
	const click = name => page.getByRole("button", { name, exact: true }).click();
	const like = page.locator(".preset-card__like");
	const open = async () => {
		await page.goto(process.env.BATCHPIX_URL || "http://localhost:5184/");
		await click("Presets");
		await click("Community");
		assert.equal(await page.getByLabel("Sort presets").inputValue(), "popular");
		assert.equal(await page.getByLabel("Likes received").inputValue(), "7d");
		await like.waitFor();
	};
	await open();
	await like.click();
	await page.getByText("Sign in to like presets").waitFor();
	assert.equal(await page.getByRole("button", { name: "Liked", exact: true }).count(), 0);
	signedIn = true;
	await open();
	fail = true;
	await like.click();
	await page.getByText("Couldn’t update like").waitFor();
	assert.equal(await like.getAttribute("aria-pressed"), "false");
	fail = false;
	await like.click();
	await page.locator(".preset-card__like[aria-pressed=true]:enabled").waitFor();
	await page.getByText("· +1 last 7 days").waitFor();
	await page.mouse.move(0, 0);
	await like.hover();
	await page.getByRole("tooltip").filter({ hasText: "in the last 7 days" }).waitFor();
	await db("preset_likes").where({ preset_id: preset.id }).update({ created_at: db.raw("now() - interval '2 days'") });
	await page.getByLabel("Likes received").selectOption("24h");
	await page.getByText("· +0 last 24 hours").waitFor();
	await click("Liked");
	await like.click();
	await page.getByText("No liked presets yet").waitFor();
	assert.equal((await db("preset_likes")).length, 0);
	const extra = await db("presets").insert(Array.from({ length: 21 }, (_, index) => ({
		name: "Preset " + index, creator_id: user.id, hash: randomUUID(), pipeline: JSON.stringify([{ filter: "invert" }]),
	}))).returning("id");
	await db("preset_likes").insert(extra.map(row => ({ preset_id: row.id, user_id: user.id })));
	await click("Community");
	assert.equal(await page.getByLabel("Sort presets").inputValue(), "popular");
	assert.equal(await page.getByLabel("Likes received").inputValue(), "7d");
	await click("Liked");
	await click("Next");
	await page.getByText("Page 2 of 2").waitFor();
	await like.click();
	await page.getByText("Page 1 of 1").waitFor();
	assert.equal(await like.count(), 20);
	await click("Community");
	await page.getByText("Page 1 of 2").waitFor();
	const names = page.locator(".preset-card__name");
	const before = await names.allTextContents();
	await like.first().click();
	await page.locator(".preset-card__like[aria-pressed=false]:enabled").first().waitFor();
	assert.deepEqual(await names.allTextContents(), before);
	await migration.down(db);
});
