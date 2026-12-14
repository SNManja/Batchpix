import {
	createPreset,
	getPipelineFromPresetID,
	getPresets,
	getUserPresets,
} from "../controllers/preset-controller.js";

export default async function presetRoutes(app) {
	app.get("/api/communityPresets", getPresets);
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
	app.get("/api/pipeline/:id", getPipelineFromPresetID);
}
