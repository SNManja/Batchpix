import assert from "node:assert/strict";
import test from "node:test";
import { parsePpm } from "../src/ppmDecoder.ts";

function image(header, samples = [10, 35, 32]) {
	return Buffer.concat([Buffer.from(header), Buffer.from(samples)]);
}

test("P6 comments and separators preserve whitespace and # in the first pixel", () => {
	for (const separator of ["\n", "\r", "\r\n", " "]) {
		const parsed = parsePpm(image("P6\n# size\n1\t1\n255" + separator));
		assert.deepEqual([...parsed.rgb], [10, 35, 32]);
	}
});

test("P6 rejects bad headers and incomplete or extra pixels", () => {
	for (const header of ["P3 1 1 255 ", "P6 0 1 255 ", "P6 1 1 0 ", "P6 1 1 65536 ",
		"P6 2 1 255 ", "P6 1 1 255x", "P6 1 1 10 ", "P6 1 1 255  "]) {
		assert.throws(() => parsePpm(image(header)), /P6/);
	}
});

test("16-bit samples are bounded by the big-endian maximum", () => {
	const header = "P6 1 1 1023\n";
	assert.equal(parsePpm(image(header, [3, 255, 0, 0, 0, 1])).max, 1023);
	assert.throws(() => parsePpm(image(header, [4, 0, 0, 0, 0, 1])), /maximum/);
});
