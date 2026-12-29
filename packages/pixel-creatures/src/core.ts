import { renderSpecies, catalog, colors, colorValue, scenes, type Avatar } from "./model";
export { Portrait } from "./Portrait";
export { randomAvatar, type Avatar } from "./model";

// Persistence IDs are independent of the display labels and their ordering.
const ids = {
	species: {
		Axolotl: "axolotl",
		Imp: "imp",
		Bun: "bun",
		Bat: "bat",
		Kitten: "kitten",
		Slime: "slime",
		Pup: "pup",
		Moth: "moth",
		Dragon: "dragon",
		Octopus: "octopus",
		Monkey: "monkey",
		Chicken: "chicken",
		Mosquito: "mosquito",
		Frog: "frog",
		Gorilla: "gorilla",
		Tiger: "tiger",
		Capybara: "capybara",
		Raccoon: "raccoon",
		Gecko: "gecko",
		Giraffe: "giraffe",
		Bear: "bear",
		Penguin: "penguin",
	},
	eyes: {
		"Cross-eyed": "cross-eyed",
		"Side-eye": "side-eye",
		Spooked: "spooked",
		Wink: "wink",
		Cyclops: "cyclops",
		Amber: "amber",
		"Anime eyes": "anime",
		"Dead inside": "dead-inside",
		Dizzy: "dizzy",
		Rage: "rage",
		Sleepy: "sleepy",
		Heartbroken: "heartbroken",
		Starstruck: "starstruck",
		KO: "ko",
		Suspicious: "suspicious",
		Unhinged: "unhinged",
		Laser: "laser",
		Crybaby: "crybaby",
		Happy: "happy",
		Hypnotized: "hypnotized",
		Money: "money",
		Possessed: "possessed",
		Reptile: "reptile",
		Shocked: "shocked",
		Robot: "robot",
		Alien: "alien",
		Judgmental: "judgmental",
	},
	mouth: {
		Snaggletooth: "snaggletooth",
		Grin: "grin",
		Blep: "blep",
		Grump: "grump",
		Oof: "oof",
		Smirk: "smirk",
		Derp: "derp",
		Zipped: "zipped",
		Vampire: "vampire",
		Braces: "braces",
		"Buck teeth": "buck-teeth",
		Drool: "drool",
		Nervous: "nervous",
		Cat: "cat",
		Screaming: "screaming",
		Mustache: "mustache",
		"Missing tooth": "missing-tooth",
		Flat: "flat",
		Bubblegum: "bubblegum",
		Pacifier: "pacifier",
		Shark: "shark",
		Stitched: "stitched",
		Whistle: "whistle",
		Rainbow: "rainbow",
		Disgusted: "disgusted",
	},
	extra: {
		None: "none",
		Sprout: "sprout",
		Crown: "crown",
		Star: "star",
		Flower: "flower",
		Halo: "halo",
		"Party hat": "party-hat",
		Fedora: "fedora",
		"Baseball cap": "baseball-cap",
		"Cowboy hat": "cowboy-hat",
		Santa: "santa",
		Reindeer: "reindeer",
		Wizard: "wizard",
		Witch: "witch",
		Pirate: "pirate",
		Chef: "chef",
		Soldier: "soldier",
		Construction: "construction",
		"Top hat": "top-hat",
		Princess: "princess",
		Propeller: "propeller",
		Graduation: "graduation",
		Jester: "jester",
		Beanie: "beanie",
		Ninja: "ninja",
		Headphones: "headphones",
		"Straw hat": "straw-hat",
		UFO: "ufo",
		"Fried egg": "fried-egg",
		Plunger: "plunger",
		Fish: "fish",
		Brain: "brain",
	},
	pattern: { Plain: "plain", Freckles: "freckles", Stripes: "stripes", Heart: "heart", Spots: "spots" },
	bg: {
		Flames: "flames",
		Ice: "ice",
		Water: "water",
		Earth: "earth",
		Plasma: "plasma",
		Underwater: "underwater",
		Beach: "beach",
		Clouds: "clouds",
		Inferno: "inferno",
		"Rolling hills": "rolling-hills",
		Mountains: "mountains",
		Castle: "castle",
		"Outer space": "outer-space",
		Fireworks: "fireworks",
		Sunset: "sunset",
		"Enchanted forest": "enchanted-forest",
		Cyberpunk: "cyberpunk",
		Cemetery: "cemetery",
		Desert: "desert",
		Japan: "japan",
		Swamp: "swamp",
		"Crystal cave": "crystal-cave",
		Jurassic: "jurassic",
		Vaporwave: "vaporwave",
		Matrix: "matrix",
		"Gaming room": "gaming-room",
		Apocalypse: "apocalypse",
	},
} satisfies Record<string, Record<string, string>>;
const features = ["species", "eyes", "mouth", "extra", "pattern"] as const;
type Feature = (typeof features)[number];
type Config = Record<Feature | "body" | "accent" | "bg", string>;
const choices = Object.fromEntries(
	features.map((part) => {
		const names: Record<string, string> = ids[part];
		const entries = part === "species" ? renderSpecies : catalog[part];
		return [part, entries.map((label) => names[label])];
	}),
) as Record<Feature, string[]>;
const backgrounds = scenes.map((label) => ids.bg[label]);
export function encodeAvatar(v: Avatar) {
	const config: Config = {
		species: choices.species[v.species],
		eyes: choices.eyes[v.eyes],
		mouth: choices.mouth[v.mouth],
		extra: choices.extra[v.extra],
		pattern: choices.pattern[v.pattern],
		body: colorValue("body", v.body),
		accent: colorValue("accent", v.accent),
		bg: colorValue("bg", v.bg) ?? backgrounds[Number(v.bg) - colors.bg.length],
	};
	return { provider: "pixel-creatures", version: 1, config } as const;
}

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
	return (
		!!value &&
		typeof value === "object" &&
		!Array.isArray(value) &&
		Object.keys(value).length === keys.length &&
		keys.every((key) => Object.hasOwn(value, key))
	);
}
const hex = (x: unknown): x is string => typeof x === "string" && /^#[a-f0-9]{6}$/i.test(x);
export function decodeAvatar(data: unknown): Avatar | null {
	if (
		!exact(data, ["provider", "version", "config"]) ||
		data.provider !== "pixel-creatures" ||
		data.version !== 1
	)
		return null;
	const c = data.config;
	if (
		!exact(c, [...features, "body", "accent", "bg"]) ||
		!hex(c.body) ||
		!hex(c.accent) ||
		typeof c.bg !== "string"
	)
		return null;
	const scene = backgrounds.indexOf(c.bg);
	if (scene < 0 && !hex(c.bg)) return null;
	const parts = {} as Record<Feature, number>;
	for (const part of features) {
		// Older profiles used retired mouths. Keep the rest of their selections intact.
		const value = part === "mouth" && (c.mouth === "anime" || c.mouth === "lollipop") ? "grin" : c[part];
		if (typeof value !== "string") return null;
		const index = choices[part].indexOf(value);
		if (index < 0) return null;
		parts[part] = index;
	}
	return { ...parts, body: c.body, accent: c.accent, bg: scene < 0 ? c.bg : colors.bg.length + scene };
}
