import { avatarImage, editAvatar, myAvatar } from "../controllers/avatar-controller.js";

export default async function avatarRoutes(app) {
	app.get("/api/me/avatar", { preHandler: app.requireAuth }, myAvatar);
	app.put(
		"/api/me/avatar",
		{
			preHandler: app.requireAuth,
			bodyLimit: 2048,
			config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
		},
		editAvatar,
	);
	app.get("/api/avatars/:userId/:revision.png", avatarImage);
}
