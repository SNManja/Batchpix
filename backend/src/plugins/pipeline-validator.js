import fp from "fastify-plugin";
import createValidator from "../wasm/validator.mjs";

export default fp(async function pipelineValidator(app) {
	// Load once at startup. A missing or incompatible module must prevent publishing.
	const validator = await createValidator();
	app.decorate("validatePresetPipeline", (text) => JSON.parse(validator.validatePreset(text)));
});
