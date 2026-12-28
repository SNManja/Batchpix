export const colors = {
	skin: ["#ffdfba", "#ffc595", "#e69c68", "#bf754e", "#94523e", "#683c35"],
	dye: ["#302636", "#844338", "#e27541", "#ffcb62", "#ede5d9", "#539b92", "#6060bc", "#eb759a"],
	shirt: ["#446de0", "#305d62", "#cf5941", "#8560cc", "#f49a37", "#353847", "#e479a1"],
	bg: ["#96c9ef", "#ffbb90", "#ac9de9", "#8fd6b7", "#ef96ab", "#f6d56c", "#bcc9d3"],
};
export const catalog = {
	hair: ["Crop", "Bangs", "Curls", "Mohawk", "Bob", "Bald", "Tuft", "Buns"],
	eyes: ["Bright", "Sleepy", "Happy", "Wink", "Focused"],
	mouth: ["Smile", "Grin", "Surprise", "Calm", "Beard"],
	extra: ["None", "Glasses", "Shades", "Headphones", "Blush", "Earring"],
	...colors,
};
export type Part = keyof typeof catalog;
export type Avatar = Record<Part, number>;
export const parts = Object.keys(catalog) as Part[];
export function randomAvatar(): Avatar {
	return Object.fromEntries(
		parts.map((k) => [k, Math.floor(Math.random() * catalog[k].length)]),
	) as Avatar;
}
export function validAvatar(x: unknown): x is Avatar {
	if (!x || typeof x !== "object") return false;
	const value = x as Avatar;
	return parts.every((k) => Number.isInteger(value[k]) && value[k] >= 0 && value[k] < catalog[k].length);
}
