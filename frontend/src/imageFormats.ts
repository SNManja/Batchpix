import type { EngineModule } from "./wasm";

export type ImageFormat = {
	name: string;
	category: string;
	mime: string;
	extensions: string[];
	canRead: boolean;
	canWrite: boolean;
	alpha: boolean;
	compression: string[];
	preview: "browser" | "wasm" | "ppm";
	maxDimension: number;
	modeField?: "webp_mode";
	quality?: { field: "jpeg_quality" | "webp_quality"; min: number; max: number; default: number };
};

export function buildCatalog(formats: ImageFormat[]) {
	const byExtension = new Map<string, ImageFormat>();
	const groups = new Map<string, string[]>();
	const input: string[] = [];
	const output: string[] = [];
	for (const format of formats) {
		for (const ext of format.extensions) {
			if (!ext || byExtension.has(ext)) throw new Error("Invalid image format extension");
			byExtension.set(ext, format);
			if (format.canRead) input.push("." + ext);
			if (!format.canWrite) continue;
			output.push(ext);
			if (!groups.has(format.category)) groups.set(format.category, []);
			groups.get(format.category)!.push(ext);
		}
	}
	return {
		input, output, groups, byExtension,
		encoders: formats.filter(f => f.canWrite && (f.quality || f.modeField)),
		inputNames: formats.filter(f => f.canRead).map(f => f.name).join(", "),
		alphaNames: new Intl.ListFormat("en").format(formats.filter(f => f.canWrite && f.alpha).map(f => f.name)),
	};
}

// The application initializes one WASM engine before mounting React or restoring files.
export let imageFormats: ReturnType<typeof buildCatalog>;

export function initImageFormats(engine: EngineModule) {
	const raw = engine.ccall?.("get_image_formats_json", "string", [], []);
	const formats = typeof raw === "string" ? JSON.parse(raw) : null;
	if (!Array.isArray(formats) || !formats.length) throw new Error("Image formats unavailable.");
	imageFormats = buildCatalog(formats);
}

export function formatForPath(path: string) {
	return imageFormats.byExtension.get(path.slice(path.lastIndexOf(".") + 1).toLowerCase());
}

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
