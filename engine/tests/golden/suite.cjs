const fs = require("node:fs");
const path = require("node:path");
const { root } = require("./engines.cjs");
const { sha } = require("./compare.cjs");

function coverage(expected, actual, name) {
    const diff = [...expected.filter(k => !actual.includes(k)), ...actual.filter(k => !expected.includes(k))];
    if (diff.length) throw Error(name + " coverage mismatch: " + diff.join(", "));
}

function suite() {
    const cases = require("./cases.json");
    const dir = path.join(root, "assets/presets");
    const presets = Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith(".json"))
        .map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f)))]));
    coverage(Object.keys(presets), Object.keys(cases.presets), "Preset");
    const inputs = new Map();
    for (const item of require("./manifest.json")) {
        const file = path.join(__dirname, item.path);
        const data = fs.readFileSync(file);
        if (sha(data) !== item.sha256) throw Error("Input checksum mismatch: " + file);
        const id = path.parse(file).name;
        if (inputs.has(id)) throw Error("Duplicate input: " + id);
        inputs.set(id, { ...item, data, name: "input" + path.extname(file) });
    }
    const tests = [];
    function add(id, input, pipeline) {
        if (!inputs.has(input)) throw Error("Missing input: " + input);
        for (const step of pipeline) {
            if (step.filter === "filmGrain" && !Number.isInteger(step.params?.seed))
                throw Error(id + " must specify a grain seed");
        }
        const recipe = { pipeline, output_extension: "png" };
        tests.push({ id, input, source: inputs.get(input), recipe, recipeHash: sha(JSON.stringify(recipe)) });
    }
    for (const [key, input] of Object.entries(cases.presets))
        add("preset-" + key, input, presets[key].pipeline);
    for (const [key, [input, params = {}]] of Object.entries(cases.filters))
        add("filter-" + key, input, [{ filter: key, params }]);
    coverage([...inputs.keys()], tests.map(t => t.input), "Input");
    return { tests, presets, filters: Object.keys(cases.filters) };
}

module.exports = { suite, coverage };
