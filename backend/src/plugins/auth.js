import fp from "fastify-plugin";
import { validateSessionId } from "../services/sessions.services.js";

export default fp(async function auth(app) {
	app.decorateRequest("user", null);
	app.decorate("requireAuth", async function requireAuth(request, reply) {
		let id;
		try {
			id = await validateSessionId(request.server.db, request.cookies.session_id);
		} catch {
			request.log.error("Session validation failed");
			return reply.code(500).send({ error: "Internal server error" });
		}
		if (!id) return reply.code(401).send({ error: "Unauthorized" });
		request.user = { id };
	});
});
