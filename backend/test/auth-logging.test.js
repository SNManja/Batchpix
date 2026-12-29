import assert from "node:assert/strict";
import { test } from "node:test";
import cookie from "@fastify/cookie";
import fastify from "fastify";
import { OAuth2Client } from "google-auth-library";
import authPlugin from "../src/plugins/auth.js";
import userRoutes from "../src/routes/user-routes.js";

test("login, profile and logout keep session and OAuth data out of logs", async (t) => {
	const env = {
		GOOGLE_CLIENT_ID: "test-client",
		GOOGLE_CLIENT_SECRET: "test-secret",
		GOOGLE_REDIRECT_URI: "https://example.test/api/auth/google/callback",
		PUBLIC_BASE_URL: "https://example.test",
	};
	for (const [key, value] of Object.entries(env)) {
		const original = process.env[key];
		process.env[key] = value;
		t.after(() => {
			if (original === undefined) delete process.env[key];
			else process.env[key] = original;
		});
	}
	const { default: authRoutes, skipAuthRequestLogs } = await import("../src/routes/auth-routes.js");
	const logs = [];
	t.mock.method(console, "log", (...args) => logs.push(JSON.stringify(args)));
	const app = fastify({
		logger: { stream: { write: (line) => logs.push(line) } },
		disableRequestLogging: skipAuthRequestLogs,
	});
	t.after(() => app.close());
	const session = { id: "ecdb545e-5fc2-40d6-b893-115c581da990", user_id: "private-user" };
	const user = { id: session.user_id, email: "private-email@example.test" };
	const db = (table) => ({
		leftJoin() { return this; },
		where() { return this; },
		whereNull() { return this; },
		select() { return this; },
		insert() { return this; },
		first: () => table === "users" ? user : session,
		returning: () => [session],
		update: () => 1,
	});
	db.transaction = (handler) => handler(db);
	db.fn = { now: () => new Date() };
	db.raw = () => null;
	app.decorate("db", db);
	app.register(cookie);
	app.register(authPlugin);
	app.register(authRoutes);
	app.register(userRoutes);
	t.mock.method(globalThis, "fetch", async () => Response.json({ id_token: "private-token" }));
	t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
		getPayload: () => ({ email: user.email, sub: "private-subject" }),
	}));

	const login = await app.inject({
		url: "/api/auth/google/callback?state=private-state&code=private-code",
		cookies: { oauth_state: "private-state", oauth_provider: "google", oauth_verifier: "private-verifier" },
	});
	assert.equal(login.statusCode, 302);
	const sessionCookie = login.cookies.find((c) => c.name === "session_id");
	assert.equal(sessionCookie.value, session.id);
	assert.equal(sessionCookie.httpOnly, true);
	const cookies = { session_id: sessionCookie.value };
	const profile = await app.inject({ url: "/api/me", cookies });
	assert.equal(profile.statusCode, 200);
	assert.equal(profile.json().user.email, user.email);
	const logout = await app.inject({ method: "POST", url: "/api/auth/logout", cookies });
	assert.equal(logout.statusCode, 204);
	assert.match(logs.join(""), /incoming request/);
	assert.doesNotMatch(logs.join(""), /private-/);
	assert.equal(logs.join("").includes(session.id), false);
});
