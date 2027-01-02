const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");

const root = path.resolve(__dirname, "../../..");
const build = path.resolve(root, process.env.BUILD_DIR || "build");
const bundle = path.resolve(root, process.env.WASM_DIR || "frontend/wasm");
const cli = path.join(build, "imgengine");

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
                execFileSync(cli, ["--threads", "1"], { cwd, timeout: 30000, stdio: "pipe" });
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
                await new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(Error("WASM timeout")), 30000);
                    engine.processImage(job.pipeline, name, error => error ? reject(Error(error)) : resolve());
                });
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
