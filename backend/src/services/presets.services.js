import { insertPreset } from "../repos/preset.repository.js";
import { findUserByID } from "../repos/user.repository.js";

const MAX_DESCRIPTION_LEN = 500;
const MAX_NAME_LEN = 70;
const MAX_PIPELINE_BYTES = 50 * 1024;

export class InvalidPipeline extends Error {
	constructor(message, issues = []) {
		super(message);
		this.issues = issues;
	}
}

export async function validateAndCreatePreset(
	db,
	validatePipeline,
	userID,
	name,
	description = "",
	pipeline,
) {
	// Validate input
	if (!userID || !name || !pipeline) {
		throw new Error("All fields are required");
	}
	if (!description) {
		description = "";
	}

	if (name.length > MAX_NAME_LEN) {
		throw new Error("Name is too long");
	}
	if (description.length > MAX_DESCRIPTION_LEN) {
		throw new Error("Description is too long");
	}

	// The client sends the steps as JSON text. Validate exactly what goes to jsonb.
	if (typeof pipeline !== "string") {
		throw new InvalidPipeline("Expected pipeline to be a JSON string containing an array of steps.");
	}
	if (Buffer.byteLength(pipeline, "utf8") > MAX_PIPELINE_BYTES) {
		throw new InvalidPipeline("Pipeline exceeds 50 KiB.");
	}

	// A literal NUL terminates the C++ JSON parser before the end of the input.
	if (pipeline.includes("\0")) {
		throw new InvalidPipeline("Invalid pipeline JSON.");
	}

	const { valid, issues } = validatePipeline(pipeline);
	if (!valid) {
		const first = issues.find((issue) => issue.severity === "error");
		const location = first.step
			? `Step ${first.step} ${[first.filter, first.parameter].filter(Boolean).join(".")}`.trim()
			: "Pipeline";
		throw new InvalidPipeline(`${location}: ${first.message}`, issues);
	}

	const user = await findUserByID(db, userID);
	if (!user) {
		throw new Error("User not found");
	}
	if (!user.username) {
		throw new Error("Cant upload without an username");
	}

	const res = await insertPreset(db, userID, name, description, pipeline);
	if (!res) {
		throw new Error("Failed to create preset");
	}
	return { id: res, issues };
}
