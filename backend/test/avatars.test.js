import test from "node:test";
import assert from "node:assert/strict";
import { decodeAvatar, encodeAvatar, randomAvatar } from "../build/creatures.js";
import { prepareAvatar } from "../src/avatars/providers/registry.js";

test("only versioned catalog selections produce PNGs", () => {
	const data = encodeAvatar(randomAvatar());
	for (const invalid of [
		null,
		[],
		"photo",
		{ ...data, version: 2 },
		{ ...data, url: "https://example.test" },
		{ ...data, config: { ...data.config, body: "#fff" } },
		{ ...data, config: { ...data.config, bg: "<svg/>" } },
		{ ...data, config: { ...data.config, species: "../../user.png" } },
		{ ...data, config: { ...data.config, image: "bytes" } },
	]) {
		assert.equal(prepareAvatar(invalid), null);
	}
	for (let i = 0; i < 21; i++) {
		const input = encodeAvatar({ ...randomAvatar(), species: i, body: "#00ffe2", bg: 16 + (i % 15) });
		assert.deepEqual(encodeAvatar(decodeAvatar(input)), input);
		const { png } = prepareAvatar(input);
		assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
		assert.equal(png.readUInt32BE(16), 128);
		assert.equal(png.readUInt32BE(20), 128);
	}
});

test("new species and hats render, and old capybaras remain readable", () => {
	const seed = encodeAvatar(randomAvatar());
	for (const species of ["pup", "dragon", "gecko", "giraffe", "bear", "penguin", "capybara"]) {
		for (const extra of [
			"party-hat",
			"fedora",
			"baseball-cap",
			"cowboy-hat",
			"santa",
			"reindeer",
			"wizard",
			"witch",
			"pirate",
			"chef",
			"soldier",
			"construction",
			"top-hat",
			"princess",
			"propeller",
			"graduation",
			"jester",
			"beanie",
			"ninja",
			"headphones",
			"straw-hat",
			"ufo",
			"fried-egg",
			"plunger",
			"fish",
			"brain",
		]) {
			const input = { ...seed, config: { ...seed.config, species, extra } };
			assert.deepEqual(encodeAvatar(decodeAvatar(input)), input);
			assert.equal(prepareAvatar(input).png.readUInt32BE(16), 128);
		}
	}
});

test("new scenes round-trip with shared amber eyes and smirk", () => {
	const seed = encodeAvatar(randomAvatar());
	for (const bg of [
		"enchanted-forest",
		"cyberpunk",
		"cemetery",
		"desert",
		"japan",
		"swamp",
		"crystal-cave",
		"jurassic",
		"vaporwave",
		"matrix",
		"gaming-room",
		"apocalypse",
	]) {
		const input = { ...seed, config: { ...seed.config, eyes: "amber", mouth: "smirk", bg } };
		assert.deepEqual(encodeAvatar(decodeAvatar(input)), input);
		assert.equal(prepareAvatar(input).png.readUInt32BE(16), 128);
	}
});

test("shared expressions render and retired mouths fall back to Grin", () => {
	const seed = encodeAvatar(randomAvatar());
	const eyes = [
		"dead-inside",
		"dizzy",
		"rage",
		"sleepy",
		"heartbroken",
		"starstruck",
		"ko",
		"suspicious",
		"unhinged",
		"laser",
		"crybaby",
		"happy",
	];
	const mouths = [
		"derp",
		"zipped",
		"vampire",
		"braces",
		"buck-teeth",
		"drool",
		"nervous",
		"cat",
		"screaming",
		"mustache",
		"missing-tooth",
		"flat",
	];
	for (const [i, mouth] of mouths.entries()) {
		const input = { ...seed, config: { ...seed.config, eyes: eyes[i], mouth } };
		assert.deepEqual(encodeAvatar(decodeAvatar(input)), input);
		assert.equal(prepareAvatar(input).png.readUInt32BE(16), 128);
	}
	for (const mouth of ["anime", "lollipop"]) {
		const config = { ...seed.config, eyes: "anime", mouth };
		assert.deepEqual(encodeAvatar(decodeAvatar({ ...seed, config })).config, {
			...config,
			mouth: "grin",
		});
	}
});
