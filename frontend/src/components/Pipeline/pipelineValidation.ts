import { imageFormats } from "../../imageFormats";

export function pipelineError(text: string, formats: readonly string[]): string | null {
	if (!text.trim()) return "Enter a JSON pipeline.";

	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch (error) {
		return error instanceof Error ? error.message : "Invalid JSON.";
	}

	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return "Expected a JSON object.";
	}
	if (!("pipeline" in value) || !Array.isArray(value.pipeline)) {
		return 'Expected a "pipeline" array.';
	}
	const invalid = value.pipeline.findIndex(step => step?.enabled !== undefined && typeof step.enabled !== "boolean");
	if (invalid !== -1) return `Step ${invalid + 1}: enabled must be true or false.`;
	const options = value as Record<string, unknown>;
	for (const { quality, modeField, compression } of imageFormats.encoders) {
		if (quality && quality.field in options) {
			const n = options[quality.field];
			if (typeof n !== "number" || !Number.isInteger(n) || n < quality.min || n > quality.max)
				return `${quality.field} must be an integer from ${quality.min} to ${quality.max}.`;
		}
		if (modeField && modeField in options) {
			const mode = options[modeField];
			if (typeof mode !== "string" || !compression.includes(mode))
				return `${modeField} must be ${compression.join(" or ")}.`;
		}
	}
	if (value.pipeline.length === 0) {
		const format = "output_extension" in value ? value.output_extension : undefined;
		if (typeof format !== "string" || !formats.includes(format)) {
			return "Add a filter or choose a specific output format instead of Auto.";
		}
	}
	return null;
}
