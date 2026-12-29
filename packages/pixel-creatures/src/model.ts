const palette = [
	"#f05252",
	"#fb913a",
	"#ffd260",
	"#83c64d",
	"#59dabe",
	"#69bafa",
	"#af8afa",
	"#ff92bc",
	"#211b30",
	"#8d9aaf",
	"#fffaf0",
	"#a86846",
	"#d89d64",
	"#217960",
	"#7242ab",
	"#3452ad",
];
export const colors = { body: palette, accent: palette, bg: palette };
export const scenes = [
	"Flames",
	"Ice",
	"Water",
	"Earth",
	"Plasma",
	"Underwater",
	"Beach",
	"Clouds",
	"Inferno",
	"Rolling hills",
	"Mountains",
	"Castle",
	"Outer space",
	"Fireworks",
	"Sunset",
	"Enchanted forest",
	"Cyberpunk",
	"Cemetery",
	"Desert",
	"Japan",
	"Swamp",
	"Crystal cave",
	"Jurassic",
	"Vaporwave",
	"Matrix",
	"Gaming room",
	"Apocalypse",
] as const;
export type Scene = (typeof scenes)[number];
export const catalog = {
	species: [
		"Axolotl",
		"Imp",
		"Bun",
		"Bat",
		"Kitten",
		"Slime",
		"Pup",
		"Moth",
		"Dragon",
		"Octopus",
		"Monkey",
		"Chicken",
		"Mosquito",
		"Frog",
		"Gorilla",
		"Tiger",
		"Raccoon",
		"Gecko",
		"Giraffe",
		"Bear",
		"Penguin",
	],
	eyes: [
		"Cross-eyed",
		"Side-eye",
		"Spooked",
		"Wink",
		"Cyclops",
		"Amber",
		"Anime eyes",
		"Dead inside",
		"Dizzy",
		"Rage",
		"Sleepy",
		"Heartbroken",
		"Starstruck",
		"KO",
		"Suspicious",
		"Unhinged",
		"Laser",
		"Crybaby",
		"Happy",
		"Hypnotized",
		"Money",
		"Possessed",
		"Reptile",
		"Shocked",
		"Robot",
		"Alien",
		"Judgmental",
	],
	mouth: [
		"Snaggletooth",
		"Grin",
		"Blep",
		"Grump",
		"Oof",
		"Smirk",
		"Derp",
		"Zipped",
		"Vampire",
		"Braces",
		"Buck teeth",
		"Drool",
		"Nervous",
		"Cat",
		"Screaming",
		"Mustache",
		"Missing tooth",
		"Flat",
		"Bubblegum",
		"Pacifier",
		"Shark",
		"Stitched",
		"Whistle",
		"Rainbow",
		"Disgusted",
	],
	extra: [
		"None",
		"Sprout",
		"Crown",
		"Star",
		"Flower",
		"Halo",
		"Party hat",
		"Fedora",
		"Baseball cap",
		"Cowboy hat",
	],
	pattern: ["Plain", "Freckles", "Stripes", "Heart", "Spots"],
	...colors,
	bg: [...colors.bg, ...scenes],
};
// Retired species can still render and round-trip, but never appear in the picker or Shuffle.
export const renderSpecies = [...catalog.species, "Capybara"];
export type Part = keyof typeof catalog;
export type ColorPart = keyof typeof colors;
export type Avatar = Record<Exclude<Part, ColorPart>, number> & Record<ColorPart, number | string>;

export function colorValue(part: ColorPart, value: number | string) {
	return typeof value === "string" ? value : colors[part][value];
}
export const parts = Object.keys(catalog) as Part[];
export function randomAvatar(): Avatar {
	return Object.fromEntries(
		parts.map((k) => [k, Math.floor(Math.random() * catalog[k].length)]),
	) as Avatar;
}
export function validAvatar(x: unknown): x is Avatar {
	if (!x || typeof x !== "object") return false;
	const value = x as Avatar;
	return parts.every((k) => {
		const item = value[k];
		if (typeof item === "string") return k in colors && /^#[a-f0-9]{6}$/i.test(item);
		return (
			Number.isInteger(item) && item >= 0 && item < (k === "species" ? renderSpecies : catalog[k]).length
		);
	});
}
