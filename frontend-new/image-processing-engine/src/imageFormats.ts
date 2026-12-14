export const imageExtensions = [".jpg", ".jpeg", ".png", ".ppm"];

export function isPpm(path: string): boolean {
	return path.toLowerCase().endsWith(".ppm");
}
