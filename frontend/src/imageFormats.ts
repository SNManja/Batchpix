export const imageExtensions = [".jpg", ".jpeg", ".png", ".ppm"];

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
