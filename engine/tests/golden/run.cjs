const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { root, build, native, wasm } = require("./engines.cjs");
const { suite, coverage } = require("./suite.cjs");
const { compare, decode } = require("./compare.cjs");
const report = require("./report.cjs");

const refs = path.join(__dirname, "references");
const lock = path.join(refs, "baseline.json");
const mode = process.argv[2] || "--both";
const update = mode === "--update";
const probe = mode === "--probe";
const dir = path.join(build, probe ? "golden-probe" : "golden");

function save(name, data) {
    fs.writeFileSync(path.join(dir, name), data);
    return name;
}

function verify(test, target, output, reference, meta) {
    const { id, input, source, recipe, recipeHash } = test;
    const row = { id, target, input, recipe, source: save(input + path.extname(source.path), source.data) };
    const actual = decode(output);
    row.actual = save(id + "-" + target + ".png", output);
    row.size = actual.width + " × " + actual.height;
    row.hash = actual.hash;
    if (!reference || !meta) {
        row.error = "Falta la referencia";
        return row;
    }
    const expected = decode(reference);
    row.expected = save(id + "-reference.png", reference);
    const issues = [];
    if (meta.input !== source.sha256 || meta.recipe !== recipeHash) issues.push("Cambió la entrada o la receta");
    if (meta.rgba !== expected.hash || meta.width !== expected.width || meta.height !== expected.height)
        issues.push("La referencia no coincide con baseline.json");
    const diff = compare(expected, actual);
    if (diff) {
        issues.push("Diferencia visual. Referencia de " + expected.width + " × " + expected.height);
        const { png, ...metrics } = diff;
        row.metrics = metrics;
        row.diff = save(id + "-" + target + "-diff.png", png);
    }
    if (issues.length) row.error = issues.join(". ");
    return row;
}

async function run() {
    if (process.argv.length > 3 || !["--cli", "--wasm", "--both", "--update", "--probe"].includes(mode))
        throw Error("Expected --cli, --wasm, --both, --update or --probe");
    if (update && process.env.CI) throw Error("Reference updates are disabled in CI");
    const { tests, presets, filters } = suite();
    fs.mkdirSync(dir, { recursive: true });
    const work = fs.mkdtempSync(path.join(dir, ".work-"));
    try {
        const engines = {};
        if (mode !== "--wasm") engines.cli = native(work);
        if (mode !== "--cli") engines.wasm = await wasm(work, presets);
        for (const [name, engine] of Object.entries(engines)) coverage(engine.filters, filters, name);
        const baseline = update ? {
            revision: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
            cases: {},
        } : JSON.parse(fs.readFileSync(lock));
        if (!update) coverage(Object.keys(baseline.cases), tests.map(t => t.id), "Baseline");
        const rows = [];
        const candidates = new Map();
        for (const test of tests) {
            const { id, source } = test;
            if (probe && id !== "filter-gamma") continue;
            const file = path.join(refs, id + ".png");
            let reference = !update && fs.existsSync(file) ? fs.readFileSync(file) : null;
            for (const [target, engine] of Object.entries(engines)) {
                const recipe = structuredClone(test.recipe);
                if (probe) recipe.pipeline[0].params.gamma = 0.7;
                const output = await engine.render(source.name, source.data, recipe);
                if (update && target === "cli") {
                    const { width, height, hash } = decode(output);
                    baseline.cases[id] = { width, height, rgba: hash, input: source.sha256, recipe: test.recipeHash };
                    candidates.set(file, output);
                    reference = output;
                }
                const row = verify({ ...test, recipe }, target, output, reference, baseline.cases[id]);
                rows.push(row);
                if (row.error) console.error(id, target, row.error, row.metrics || "");
            }
        }
        report(dir, rows, baseline.revision);
        const failed = rows.filter(row => row.error).length;
        console.log(`${rows.length - failed}/${rows.length} passed. Report: ${dir}/index.html`);
        if (probe && (rows.length !== 2 || rows.some(row => !row.metrics?.changed)))
            throw Error("The gamma probe must change pixels on both engines");
        if (failed) return 1;
        // Never promote a partial run or different results across the two engines.
        if (update) {
            fs.mkdirSync(refs, { recursive: true });
            for (const [file, png] of candidates) fs.writeFileSync(file, png);
            fs.writeFileSync(lock, JSON.stringify(baseline, null, 2) + "\n");
        }
        return 0;
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
}

// Emscripten retains its pthread pool until the Node process exits.
run().then(code => process.exit(code), error => { console.error(error.message); process.exit(2); });
