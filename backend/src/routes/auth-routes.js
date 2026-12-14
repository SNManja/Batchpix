import {
	authCallback,
	authStart,
	logout,
} from "../controllers/auth-controller.js";

// Fastify logs raw query strings and exception messages by default.
// OAuth callbacks carry a temporary authorization code and state.
export function skipAuthRequestLogs(request) {
	return (request.routeOptions?.url ?? request.url ?? "").startsWith("/api/auth/");
}

export default async function authRoutes(app) {
	app.get("/api/auth/:provider/start", authStart);
	app.get("/api/auth/:provider/callback", authCallback);
	app.post("/api/auth/logout", logout);
}
