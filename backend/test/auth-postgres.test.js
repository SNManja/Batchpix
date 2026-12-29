import { up as migrateAvatars } from "../src/db/migrations/20261228000001_create_user_avatars.js";
import avatarRoutes from "../src/routes/avatar-routes.js";
import { encodeAvatar, randomAvatar } from "../build/creatures.js";
import { up as migrateUsernames } from "../src/db/migrations/20261228000000_username_changes.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import cookie from "@fastify/cookie";
import fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import knex from "knex";
import { OAuth2Client } from "google-auth-library";
import authPlugin from "../src/plugins/auth.js";
import { createSession, revokeSession } from "../src/repos/sessions.repository.js";
import presetRoutes from "../src/routes/preset-routes.js";
import userRoutes from "../src/routes/user-routes.js";
import { resolveLoginUser } from "../src/services/auth.services.js";

// Opt in with an isolated PostgreSQL test database, never the application URL.
const connection = process.env.BATCHPIX_TEST_DATABASE_URL;

test("Google identities and private routes", { skip: !connection }, async (t) => {
	const schema = "auth_" + randomUUID().replaceAll("-", "");
	const db = knex({ client: "pg", connection, searchPath: [schema] });
	const app = fastify();
	// Publish fixtures deliberately exceed its five-request limit.
	app.register(rateLimit, { allowList: req => req.url === "/api/publishPreset" });
	t.after(async () => {
		await app.close();
		try {
			await db.raw("DROP SCHEMA IF EXISTS ?? CASCADE", [schema]);
		} finally {
			await db.destroy();
		}
	});
	await db.raw("CREATE SCHEMA ??", [schema]);
	for (const table of ["users", "user_identities", "sessions", "presets", "preset_likes"]) {
		const sql = await readFile(new URL(`../src/db/sql/${table}.sql`, import.meta.url), "utf8");
		// PostgreSQL 16 provides gen_random_uuid() without installing extensions.
		await db.raw(sql.replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""));
	}
	await migrateUsernames(db);
	await migrateAvatars(db);
	app.decorate("db", db);
	app.register(cookie);
	app.register(authPlugin);
	const oauthConfig = {
		GOOGLE_CLIENT_ID: "test-client",
		GOOGLE_CLIENT_SECRET: "test-secret",
		GOOGLE_REDIRECT_URI: "https://example.test/api/auth/google/callback",
		PUBLIC_BASE_URL: "https://example.test",
	};
	for (const [key, value] of Object.entries(oauthConfig)) {
		const original = process.env[key];
		process.env[key] = value;
		t.after(() => {
			if (original === undefined) delete process.env[key];
			else process.env[key] = original;
		});
	}
	const { default: authRoutes } = await import("../src/routes/auth-routes.js");
	app.register(authRoutes);
	app.register(userRoutes);
	app.register(avatarRoutes);
	app.register(presetRoutes);

	const identity = {
		provider: "google",
		provider_user_id: "google-a",
		email: "Sample@example.test",
		email_verified: true,
	};
	const login = (changes = {}) => resolveLoginUser(db, { ...identity, ...changes });

	await t.test("unverified or incomplete signups create nothing", async () => {
		assert.equal(await login({ email_verified: false }), null);
		assert.equal(await login({ email_verified: undefined }), null);
		assert.equal(await login({ provider_user_id: "" }), null);
		assert.equal((await db("users")).length, 0);
	});

	const id = await login();
	assert.ok(id);
	await t.test("the same subject keeps its account and an email match cannot link another", async () => {
		assert.equal(await login({ email: "changed@example.test" }), id);
		assert.equal(await login({ email: " sample@example.test ", provider_user_id: "google-b" }), null);
		assert.equal((await db("users")).length, 1);
		assert.equal((await db("user_identities")).length, 1);
	});

	await t.test("a different Google subject cannot start a session by matching the email", async (t) => {
		t.mock.method(globalThis, "fetch", async () => Response.json({ id_token: "test-token" }));
		t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
			getPayload: () => ({ email: identity.email, email_verified: true, sub: "other-subject" }),
		}));
		const response = await app.inject({
			url: "/api/auth/google/callback?state=test-state&code=test-code",
			cookies: { oauth_state: "test-state", oauth_provider: "google", oauth_verifier: "test-verifier" },
		});
		assert.equal(response.statusCode, 403);
		assert.equal(response.cookies.some((c) => c.name === "session_id"), false);
		assert.equal((await db("sessions")).length, 0);
	});

	await t.test("concurrent signups never leave duplicate or orphan users", async () => {
		const shared = { email: "shared@example.test" };
		const ids = await Promise.all(["one", "two"].map(provider_user_id =>
			login({ ...shared, provider_user_id })));
		assert.equal(ids.filter(Boolean).length, 1);
		const concurrent = await Promise.all(["first", "second", "first"].map(name =>
			login({ email: name + "@example.test", provider_user_id: "same" })));
		assert.ok(concurrent[0]);
		assert.equal(new Set(concurrent).size, 1);
		assert.equal((await db("users")).length, 3);
		assert.equal((await db("user_identities")).length, 3);
	});

	await t.test("all private routes reject missing, malformed, unknown, expired and revoked sessions", async () => {
		const expired = await createSession(db, id, null, -1);
		const revoked = await createSession(db, id);
		await revokeSession(db, revoked);
		for (const session_id of [null, "invalid", randomUUID(), expired, revoked]) {
			for (const [method, url] of [
				["GET", "/api/me"],
				["GET", "/api/me/avatar"],
				["PUT", "/api/me/avatar"],
				["POST", "/api/me/onboarding"],
				["PATCH", "/api/me/updateUsername"],
				["GET", "/api/userPresets"],
				["POST", "/api/publishPreset"],
				["DELETE", "/api/presets/" + randomUUID()],
			]) {
				const res = await app.inject({ method, url, cookies: session_id ? { session_id } : {} });
				assert.equal(res.statusCode, 401, url);
			}
		}
	});

	await t.test("the authenticated session determines the profile and author", async () => {
		const cookies = { session_id: await createSession(db, id) };
		const other = await login({ provider_user_id: "other", email: "other@example.test" });
		const profile = await app.inject({ url: "/api/me", cookies });
		assert.equal(profile.json().user.id, id);
		const avatar = encodeAvatar(randomAvatar());
		const onboard = payload => app.inject({ method: "POST", url: "/api/me/onboarding", cookies, payload });
		const rename = username => app.inject({
			method: "PATCH", url: "/api/me/updateUsername", cookies, payload: { username },
		});
		const put = payload => app.inject({ method: "PUT", url: "/api/me/avatar", cookies, payload });
		assert.equal((await rename("tester")).json().error, "ONBOARDING_REQUIRED");
		assert.equal((await put(avatar)).json().error, "ONBOARDING_REQUIRED");
		assert.equal((await onboard({username:"tester"})).json().error,"AVATAR_REQUIRED");
		const invalid = await onboard({username:"tester",avatar:{...avatar,image:"untrusted"}});
		assert.equal(invalid.statusCode,400);
		assert.equal((await db("users").where({id}).first()).username,null);

		// Force the final image insert to fail and verify the earlier writes roll back.
		await db.raw("ALTER TABLE avatar_images ADD CONSTRAINT test_fail_png CHECK (false)");
		try {
			assert.equal((await onboard({username:"tester",avatar})).statusCode,500);
			const unchanged = await db("users").where({id}).first();
			assert.equal(unchanged.username,null);
			assert.equal(unchanged.username_available_at,null);
			assert.equal(await db("user_avatars").where({user_id:id}).first(),undefined);
		} finally {
			await db.raw("ALTER TABLE avatar_images DROP CONSTRAINT test_fail_png");
		}
		const update = await onboard({username:"tester",userId:other,avatar});
		assert.equal(update.statusCode, 200, update.body);
		const replay = await onboard({username:"renamed",avatar});
		assert.equal(replay.statusCode,409);
		assert.equal(replay.json().error,"ONBOARDING_COMPLETED");
		const mixed = await app.inject({method:"PATCH",url:"/api/me/updateUsername",cookies,payload:{username:"renamed",avatar}});
		assert.equal(mixed.statusCode,400);
		const imageUrl = update.json().user.avatarUrl;
		assert.equal(imageUrl,"/api/avatars/"+id+"/1.png");
		const png=await app.inject({url:imageUrl});
		assert.equal(png.statusCode,200,png.body.slice(0,80));
		assert.equal(png.headers["content-type"],"image/png");
		assert.equal(png.rawPayload.readUInt32BE(16),128);
		const url="/api/me/avatar";
		assert.deepEqual((await app.inject({url,cookies})).json().avatar,avatar);
		assert.equal((await put({...avatar,photo:"data:image/png;base64,AA=="})).statusCode,400);
		assert.equal((await put({...avatar,config:{...avatar.config,body:"url(https://example.test)"}})).statusCode,400);
		assert.equal((await put({...avatar,provider:"uploaded"})).statusCode,400);
		assert.equal((await put({...avatar,config:{...avatar.config,species:"bogus"}})).statusCode,400);
		const saved=await put({...avatar,config:{...avatar.config,body:"#ab01fe"}});
		assert.equal(saved.statusCode,200);
		assert.equal(saved.json().avatarUrl,"/api/avatars/"+id+"/2.png");
		assert.equal((await app.inject({url:imageUrl})).statusCode,404);
		assert.equal((await app.inject({url:"/api/me",cookies})).json().user.avatarUrl,saved.json().avatarUrl);
		assert.equal(await db("user_avatars").where({user_id:other}).first(),undefined);
		const available = update.json().user.username_available_at;
		assert.ok(Math.abs(Date.parse(available) - Date.now() - 30 * 86400000) < 10000);
		assert.equal((await rename(" TESTER ")).json().user.username_available_at, available);
		assert.equal((await rename("next_name")).json().availableAt, available);
		assert.equal((await rename(42)).statusCode, 400);
		await db("users").where({ id: other }).update({username: "reserved"});
		await db("users").where({ id }).update({username_available_at: db.fn.now()});
		assert.equal((await rename("Reserved")).json().error, "USERNAME_TAKEN");
		const concurrent = await Promise.all([rename("new_name"), rename("second_name")]);
		assert.deepEqual(concurrent.map(r=>r.statusCode).sort(), [200,409]);
		assert.equal((await app.inject({ url: "/api/me", cookies })).json().user.username,
			concurrent.find(r=>r.statusCode===200).json().user.username);
		const winner = concurrent.find(r => r.statusCode === 200).json().user;
		assert.equal(winner.avatarUrl, saved.json().avatarUrl);
		assert.equal((await rename("one_more")).json().availableAt, winner.username_available_at);
		assert.equal((await app.inject({url,cookies})).json().avatar.config.body, "#ab01fe");
		const rejected = await app.inject({
			method: "POST", url: "/api/publishPreset", cookies,
			payload: { name: "Invalid", pipeline: '[{"filter":"bnw","params":{"typo":1}}]' },
		});
		assert.equal(rejected.statusCode, 400, rejected.body);
		assert.equal(rejected.json().issues[0].parameter, "typo");
		assert.equal(await db("presets").where({ creator_id: id }).first(), undefined);
		const publish = await app.inject({
			method: "POST", url: "/api/publishPreset", cookies,
			payload: { name: "Test preset", pipeline: JSON.stringify([{ filter: "invert" }]), creator_id: other },
		});
		assert.equal(publish.statusCode, 201, publish.body);
		const mine = await app.inject({ url: "/api/userPresets", cookies });
		assert.equal(mine.json().items[0].creator_id, id);
		assert.equal(mine.json().items[0].creator_avatar_url,saved.json().avatarUrl);
		const theirs = await app.inject({
			url: "/api/userPresets", cookies: { session_id: await createSession(db, other) },
		});
		assert.equal(theirs.json().items.length, 0);
		const community = await app.inject({ url: "/api/communityPresets" });
		assert.equal(community.json().items.length, 1);
		const pipeline = await app.inject({ url: "/api/pipeline/" + publish.json().id });
		assert.equal(pipeline.statusCode, 200);
	});

	await t.test("likes are personal, ranked by time and removed on owner deletion", async () => {
		const cookies = { session_id: await createSession(db, id) };
		const otherId = await login({ provider_user_id: "other", email: "other@example.test" });
		const other = { session_id: await createSession(db, otherId) };
		const publish = await app.inject({
			method: "POST", url: "/api/publishPreset", cookies,
			payload: { name: "Delete me", pipeline: JSON.stringify([{ filter: "invert" }]) },
		});
		assert.equal(publish.statusCode, 201);
		const presetId = publish.json().id;
		const url = "/api/presets/" + presetId;
		const invalid = await app.inject({ method: "DELETE", url: "/api/presets/bad-id", cookies });
		assert.equal(invalid.statusCode, 400);
		const denied = await app.inject({
			method: "DELETE", url, cookies: other, payload: { creator_id: id },
		});
		assert.equal(denied.statusCode, 404);
		const pipeline = "/api/pipeline/" + presetId;
		assert.equal((await app.inject({ url: pipeline })).statusCode, 200);
		const like = (method, session) => app.inject({ method, url: url + "/like", cookies: session });
		assert.equal((await like("PUT")).statusCode, 401);
		assert.equal((await app.inject({ url: "/api/likedPresets" })).statusCode, 401);
		assert.equal((await like("PUT", cookies)).json().votes, 1);
		await db("preset_likes").where({ preset_id: presetId }).update({ created_at: db.raw("now() - interval '8 days'") });
		assert.equal((await like("PUT", cookies)).json().votes, 1);
		assert.equal((await like("PUT", other)).json().votes, 2);
		const list = async (path, session) => (await app.inject({ url: "/api/" + path, cookies: session })).json();
		const ranked = await list("communityPresets?sort=votes&period=7d");
		assert.equal(ranked.items[0].id, presetId);
		assert.equal(ranked.items[0].period_votes, 1);
		assert.equal(ranked.items[0].votes, 2);
		assert.equal(ranked.items[0].liked, false);
		assert.equal((await list("communityPresets?sort=votes&period=30d", other)).items[0].period_votes, 2);
		assert.equal((await list("likedPresets?q=Delete", cookies)).items[0].liked, true);
		assert.equal((await like("DELETE", other)).json().votes, 1);
		assert.equal((await like("DELETE", other)).json().votes, 1);
		assert.equal((await list("likedPresets", other)).pagination.total, 0);
		assert.equal((await list("likedPresets", cookies)).pagination.total, 1);
		// The second account has already made one PUT and two DELETE requests.
		for (let i = 0; i < 27; i++) {
			assert.equal((await like(i % 2 ? "DELETE" : "PUT", other)).statusCode, 200);
		}
		const limited = await like("DELETE", other);
		assert.equal(limited.statusCode, 429);
		assert.ok(Number(limited.headers["retry-after"]) > 0);
		assert.equal((await like("PUT", cookies)).statusCode, 200);
		const success = await app.inject({ method: "DELETE", url, cookies });
		assert.equal(await db("preset_likes").where({ preset_id: presetId }).first(), undefined);
		assert.equal((await like("PUT", cookies)).statusCode, 404);
		assert.equal(success.statusCode, 204);
		assert.equal(success.body, "");
		assert.equal((await app.inject({ method: "DELETE", url, cookies })).statusCode, 404);
		assert.equal((await app.inject({ url: pipeline })).statusCode, 404);
		for (const list of ["/api/communityPresets", "/api/userPresets"]) {
			const res = await app.inject({ url: list, cookies });
			assert.equal(res.statusCode, 200);
			assert.equal(res.json().items.some(item => item.id === presetId), false);
		}
	});
});
