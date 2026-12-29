import { getAvatar, getAvatarImage, updateAvatar } from "../services/avatar.services.js";

export async function myAvatar(request, reply) {
	const avatar = await getAvatar(request.server.db, request.user.id);
	return reply.header("Cache-Control", "no-store").send({ avatar });
}

export async function editAvatar(request, reply) {
	const result = await updateAvatar(request.server.db, request.user.id, request.body);
	if (!result) return reply.code(401).send({ error: "Unauthorized" });
	if (result.error === "INVALID_AVATAR") return reply.code(400).send(result);
	if (result.error) return reply.code(409).send(result);
	return reply.send(result);
}

export async function avatarImage(request, reply) {
	const { userId, revision } = request.params;
	if (
		!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(userId) ||
		!/^\d{1,10}$/.test(revision) ||
		Number(revision) > 2147483647
	)
		return reply.code(404).send();

	const png = await getAvatarImage(request.server.db, userId, Number(revision));
	if (!png) return reply.code(404).send();
	return reply
		.header("Cache-Control", "public, max-age=86400, immutable")
		.header("X-Content-Type-Options", "nosniff")
		.type("image/png")
		.send(png);
}
