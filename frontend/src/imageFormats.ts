import type { EngineModule } from "./wasm";

const outputFormats = new WeakMap<EngineModule, readonly string[]>();

export function getOutputFormats(engine: EngineModule): readonly string[] {
	const cached = outputFormats.get(engine);
	if (cached) return cached;
	const raw = engine.ccall?.("get_output_formats_json", "string", [], []);
	const formats: unknown = typeof raw === "string" ? JSON.parse(raw) : null;
	if (!Array.isArray(formats) || !formats.length || !formats.every(format => typeof format === "string")) {
		throw new Error("Output formats unavailable.");
	}
	outputFormats.set(engine, formats);
	return formats;
}

export const formatGroups = {
	JPEG: ["jpg", "jpeg", "jpe", "jfif"],
	PNG: ["png"],
	Bitmap: ["bmp", "tga"],
	Netpbm: ["ppm", "pgm"],
};

export const imageExtensions = Object.values(formatGroups).flat().map(ext => "." + ext);

// A fixed output format replaces only the last extension, preserving case.
export function hasPotentialNameConflict(images: readonly { name: string }[]): boolean {
	const bases = new Set<string>();
	for (const { name } of images) {
		const dot = name.lastIndexOf(".");
		const base = dot >= 0 ? name.slice(0, dot) : name;
		if (bases.has(base)) return true;
		bases.add(base);
	}
	return false;
}

export function isPpm(path: string): boolean {
	return path.toLowerCase().endsWith(".ppm");
}
