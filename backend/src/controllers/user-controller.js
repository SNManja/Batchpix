import { profile } from "../avatars/repository.js";
import { prepareAvatar } from "../avatars/providers.js";
import { findUserByID } from "../repos/user.repository.js";
import { changeUsername } from "../services/user.services.js";

export async function me(request, reply) {
	const { db } = request.server;
	try {
		const user = await findUserByID(db, request.user.id);

		if (!user) return reply.code(401).send({ error: "Unauthorized" });

		return reply.header("Cache-Control","no-store").send({ user: await profile(db,user) });
	} catch {
		request.log.error("GET /me failed");
		return reply.code(500).send({ error: "Internal server error" });
	}
}

export async function updateUsername(request, reply) {
	const value = request.body?.username;
	const username = typeof value === "string" ? value.trim().toLowerCase() : "";
	if (!/^[a-z0-9_]{3,30}$/.test(username)) {
		return reply.code(400).send({ error: "Invalid username" });
	}
	try {
		const avatar = prepareAvatar(request.body.avatar);
		if (request.body.avatar !== undefined && !avatar) return reply.code(400).send({error:"INVALID_AVATAR"});
		const result = await changeUsername(request.server.db, request.user.id, username, avatar);
		if (!result) return reply.code(401).send({ error: "Unauthorized" });
		return reply.code(result.error ? 409 : 200).send(result);
	} catch (err) {
		if (err?.code === "23505") {
			return reply.code(409).send({ error: "USERNAME_TAKEN" });
		}
		request.log.error("PATCH /me/updateUsername failed");
		return reply.code(500).send({ error: "Internal server error" });
	}
}
