import { prepareAvatar } from "../avatars/providers.js";
import { saveAvatar } from "../avatars/repository.js";
import { readImage } from "../avatars/storage.js";

export default async function avatarRoutes(app) {
	app.get("/api/me/avatar", { preHandler: app.requireAuth }, async (request, reply) => {
		const avatar = await app
			.db("user_avatars")
			.where({ user_id: request.user.id })
			.first("provider", "version", "config");
		return reply.header("Cache-Control", "no-store").send({ avatar: avatar ?? null });
	});

	app.put(
		"/api/me/avatar",
		{
			preHandler: app.requireAuth,
			bodyLimit: 2048,
			config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
		},
		async (request, reply) => {
			const avatar = prepareAvatar(request.body);
			if (!avatar) return reply.code(400).send({ error: "INVALID_AVATAR" });
			const avatarUrl = await app.db.transaction((trx) => saveAvatar(trx, request.user.id, avatar));
			return { avatarUrl };
		},
	);

	app.get("/api/avatars/:userId/:revision.png", async (request, reply) => {
		const { userId, revision } = request.params;
		if (
			!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(userId) ||
			!/^\d{1,10}$/.test(revision) ||
			Number(revision) > 2147483647
		)
			return reply.code(404).send();
		const png = await readImage(app.db, userId, Number(revision));
		if (!png) return reply.code(404).send();
		return reply
			.header("Cache-Control", "public, max-age=86400, immutable")
			.header("X-Content-Type-Options", "nosniff")
			.type("image/png")
			.send(png);
	});
}
