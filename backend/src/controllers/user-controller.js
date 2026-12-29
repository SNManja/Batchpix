import { changeUsername, completeOnboarding, getProfile } from "../services/user.services.js";

export async function me(request, reply) {
	try {
		const user = await getProfile(request.server.db, request.user.id);
		if (!user) return reply.code(401).send({ error: "Unauthorized" });
		return reply.header("Cache-Control", "no-store").send({ user });
	} catch {
		request.log.error("Failed to load profile");
		return reply.code(500).send({ error: "Internal server error" });
	}
}

async function sendProfile(reply, operation) {
	try {
		const result = await operation;
		if (!result) return reply.code(401).send({ error: "Unauthorized" });
		if (["INVALID_USERNAME", "AVATAR_REQUIRED", "INVALID_AVATAR"].includes(result.error)) {
			return reply.code(400).send(result);
		}
		return reply.code(result.error ? 409 : 200).send(result);
	} catch (err) {
		if (err.message === "USERNAME_TAKEN") {
			return reply.code(409).send({ error: "USERNAME_TAKEN" });
		}
		reply.log.error("Failed to save profile");
		return reply.code(500).send({ error: "Internal server error" });
	}
}

export function onboard(request, reply) {
	const { username, avatar } = request.body ?? {};
	return sendProfile(reply, completeOnboarding(request.server.db, request.user.id, username, avatar));
}

export function updateUsername(request, reply) {
	if (request.body?.avatar !== undefined) return reply.code(400).send({ error: "USE_AVATAR_ENDPOINT" });
	return sendProfile(reply, changeUsername(request.server.db, request.user.id, request.body?.username));
}
