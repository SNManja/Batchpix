const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");

const root = path.resolve(__dirname, "../../..");
const build = path.resolve(root, process.env.BUILD_DIR || "build");
const bundle = path.resolve(root, process.env.WASM_DIR || "frontend/wasm");
const cli = path.join(build, "imgengine");
const profile = process.env.GOLDEN_PROFILE === "1";

function verifyProfile(report, name, recipe) {
    const steps = recipe.pipeline.flatMap(({filter, enabled}, index) =>
        enabled === false ? [] : [[index, filter]]);
    const times = Object.values(report.stagesMs);
    const sum = times.reduce((a, b) => a + b, 0);
    if (report.input !== name || !Number.isFinite(report.totalMs) ||
        !times.every(t => Number.isFinite(t) && t >= 0) || Math.abs(sum - report.totalMs) > 1e-5 ||
        !isDeepStrictEqual(steps, report.filters.map(s => [s.index, s.filter]))) {
        throw Error("Invalid image profile for " + name);
    }
}

function native(work) {
    const cwd = path.join(work, "native");
    for (const dir of ["pics", "output"]) fs.mkdirSync(path.join(cwd, dir), { recursive: true });
    return {
        filters: execFileSync(cli, ["--list"], { encoding: "utf8" }).trim().split("\n").map(line => line.split(" ")[0]),
        render(name, data, recipe) {
            const input = path.join(cwd, "pics", name);
            const output = path.join(cwd, "output", "input.png");
            fs.writeFileSync(input, data);
            fs.writeFileSync(path.join(cwd, "pipeline.json"), JSON.stringify(recipe));
            try {
                const args = ["--threads", "1"];
                if (profile) args.push("--profile");
                const result = execFileSync(cli, args, { cwd, timeout: 30000, stdio: "pipe" });
                if (profile) verifyProfile(JSON.parse(result).images[0], name, recipe);
                return fs.readFileSync(output);
            } finally {
                fs.unlinkSync(input);
                fs.rmSync(output, { force: true });
            }
        },
    };
}

async function wasm(work, presets) {
    // Load the shipped pthread build under Node, independent of frontend/package.json's module type.
    for (const ext of ["js", "wasm", "data"]) {
        fs.copyFileSync(path.join(bundle, "engine." + ext), path.join(work, "engine." + (ext === "js" ? "cjs" : ext)));
    }
    const engine = await require(path.join(work, "engine.cjs"))({ locateFile: file => path.join(work, file) });
    const { FS } = engine;
    const loaded = Object.fromEntries(FS.readdir("/presets").filter(f => f.endsWith(".json"))
        .map(f => [f.slice(0, -5), JSON.parse(FS.readFile("/presets/" + f, { encoding: "utf8" }))]));
    if (!isDeepStrictEqual(loaded, presets)) throw Error("Bundled presets differ from assets/presets. Rebuild WASM.");
    FS.mkdir("/pics");
    FS.mkdir("/output");
    return {
        filters: Object.keys(JSON.parse(engine.ccall("get_filter_registry_json", "string", [], []))),
        async render(name, data, recipe) {
            const job = engine.createPipeline(JSON.stringify(recipe), [name]);
            if (job.error) throw Error(job.error);
            const output = "/output/" + job.outputs[0];
            FS.writeFile("/pics/" + name, data);
            let timer;
            try {
                const report = await new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(Error("WASM timeout")), 30000);
                    const done = (error, data) => error ? reject(Error(error)) : resolve(data);
                    if (profile) engine.processImageProfiled(job.pipeline, name, done);
                    else engine.processImage(job.pipeline, name, done);
                });
                if (profile) verifyProfile(JSON.parse(report), name, recipe);
                return Buffer.from(FS.readFile(output));
            } finally {
                clearTimeout(timer);
                job.pipeline.delete();
                FS.unlink("/pics/" + name);
                if (FS.analyzePath(output).exists) FS.unlink(output);
            }
        },
    };
}

module.exports = { root, build, native, wasm };
