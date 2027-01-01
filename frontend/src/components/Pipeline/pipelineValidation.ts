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
	if (value.pipeline.length === 0) {
		const format = "output_extension" in value ? value.output_extension : undefined;
		if (typeof format !== "string" || !formats.includes(format)) {
			return "Add a filter or choose a specific output format instead of Auto.";
		}
	}
	return null;
}
