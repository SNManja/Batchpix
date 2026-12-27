import pipelineValidator from "../plugins/pipeline-validator.js";
import {
	createPreset,
	deletePreset,
	getPipelineFromPresetID,
	getPresets,
	updateLike,
	getUserPresets,
} from "../controllers/preset-controller.js";

export default async function presetRoutes(app) {
	await app.register(pipelineValidator);
	app.get("/api/communityPresets", getPresets);
	app.get("/api/likedPresets", { preHandler: app.requireAuth }, (request, reply) => getPresets(request, reply, true));
	const checkLikeLimit = app.createRateLimit({
		max: 30,
		timeWindow: "1 minute",
		keyGenerator: request => request.user.id,
	});
	app.route({
		method: ["PUT", "DELETE"],
		url: "/api/presets/:id/like",
		preHandler: [app.requireAuth, async (request, reply) => {
			const limit = await checkLikeLimit(request);
			if (limit.isExceeded) {
				return reply.header("Retry-After", limit.ttlInSeconds).code(429).send({ error: "Too many like requests" });
			}
		}],
		schema: { params: { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } } } },
		handler: updateLike,
	});
	app.get("/api/userPresets", { preHandler: app.requireAuth }, getUserPresets);
	app.post(
		"/api/publishPreset",
		{
			preHandler: app.requireAuth,
			config: {
				rateLimit: {
					max: 5,
					timeWindow: "1 minute",
				},
			},
		},
		createPreset,
	);
	app.delete(
		"/api/presets/:id",
		{
			preHandler: app.requireAuth,
			schema: {
				params: {
					type: "object",
					required: ["id"],
					properties: {
						id: { type: "string", format: "uuid", maxLength: 36 },
					},
				},
			},
		},
		deletePreset,
	);
	app.get("/api/pipeline/:id", getPipelineFromPresetID);
}
