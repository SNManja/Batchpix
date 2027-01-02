const { test } = require("node:test");
const assert = require("node:assert/strict");
const { PNG } = require("pngjs");
const { decode, compare } = require("./compare.cjs");

function sample(data, width = 2, level = 6) {
    const image = { width, height: 2 / width, data: Buffer.from(data) };
    return decode(PNG.sync.write(image, { deflateLevel: level }));
}

const bytes = [9, 8, 7, 0, 1, 2, 3, 255];
test("Compression is irrelevant. Dimensions remain part of the comparison", () => {
    assert.equal(compare(sample(bytes), sample(bytes, 2, 0)), null);
    assert.equal(compare(sample(bytes), sample(bytes, 1)).changed, 2);
});
test("Measure invisible RGB and alpha independently and count each pixel once", () => {
    const diff = compare(sample(bytes), sample([10, 8, 7, 0, 1, 2, 0, 254]));
    assert.deepEqual(diff.max, [1, 0, 3, 1]);
    assert.equal(diff.changed, 2);
    assert.equal(diff.alpha, 1);
    assert.equal(diff.percent, 100);
    assert.equal(compare(sample(bytes), sample([...bytes.slice(0, 7), 254])).percent, 50);
});
