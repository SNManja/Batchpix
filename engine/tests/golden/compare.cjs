const { createHash } = require("node:crypto");
const { PNG } = require("pngjs");

const sha = data => createHash("sha256").update(data).digest("hex");
function decode(bytes) {
    const { width, height, data } = PNG.sync.read(bytes, { skipRescale: true });
    return { width, height, data, hash: sha(data) };
}

function compare(a, b) {
    const width = Math.max(a.width, b.width);
    const height = Math.max(a.height, b.height);
    const sameSize = a.width === b.width && a.height === b.height;
    if (sameSize && a.hash === b.hash) return null;
    const map = new PNG({ width, height });
    const max = [0, 0, 0, 0];
    let changed = 0, alpha = 0, total = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const inA = x < a.width && y < a.height;
            const inB = x < b.width && y < b.height;
            map.data[i + 3] = 255;
            if (!inA && !inB) continue;
            total++;
            if (!inA || !inB) {
                changed++;
                map.data[i] = map.data[i + 2] = 255;
                continue;
            }
            let rgb = 0, da = 0;
            for (let c = 0; c < 4; c++) {
                const delta = Math.abs(a.data[(y * a.width + x) * 4 + c] - b.data[(y * b.width + x) * 4 + c]);
                max[c] = Math.max(max[c], delta);
                if (c === 3) da = delta;
                else rgb = Math.max(rgb, delta);
            }
            if (rgb || da) changed++;
            if (da) alpha++;
            if (rgb) map.data[i] = Math.min(255, 80 + 8 * rgb);
            if (da) map.data[i + 1] = map.data[i + 2] = Math.min(255, 80 + 8 * da);
        }
    }
    return { changed, alpha, max, percent: 100 * changed / total, png: PNG.sync.write(map) };
}

module.exports = { sha, decode, compare };
