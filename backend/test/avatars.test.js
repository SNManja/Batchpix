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
	for (let i = 0; i < 18; i++) {
		const input = encodeAvatar({ ...randomAvatar(), species: i, body: "#00ffe2", bg: 16 + (i % 10) });
		assert.deepEqual(encodeAvatar(decodeAvatar(input)), input);
		const { png } = prepareAvatar(input);
		assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
		assert.equal(png.readUInt32BE(16), 128);
		assert.equal(png.readUInt32BE(20), 128);
	}
});
