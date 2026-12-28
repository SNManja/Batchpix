import { me, updateUsername } from "../controllers/user-controller.js";

export default async function userRoutes(app) {
	app.addHook("preHandler", app.requireAuth);
	app.get("/api/me", me);
	app.patch("/api/me/updateUsername", { bodyLimit: 2048 }, updateUsername);
}
