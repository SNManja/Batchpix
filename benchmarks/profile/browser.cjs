// Profile the production browser API, pairing each run with an uninstrumented control.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const http = require('node:http');
const { input } = require('../threads/matrix.cjs');

async function measure() {
    const engine = await createEngine({mainScriptUrlOrBlob: location.origin + '/engine.js'});
    const { FS } = engine;
    FS.mkdir('/pics');
    FS.mkdir('/output');
    FS.writeFile('/pics/source.ppm', new Uint8Array(await (await fetch('/input')).arrayBuffer()));
    const pipeline = [
        {filter:'whiteBalance', params:{temperature:0.25, tint:-0.1}},
        {filter:'linearAdjustment', params:{scale:1.2, offset:-0.05}},
        {filter:'saturation', params:{amount:1.25}},
        {filter:'sepia', params:{amount:0.7}},
    ];
    async function run(file, recipe, profile) {
        const job = engine.createPipeline(JSON.stringify(recipe), [file]);
        if (job.error || job.warnings) throw Error(job.error || job.warnings);
        let timer;
        try {
            const start = performance.now();
            const report = await new Promise((resolve, reject) => {
                timer = setTimeout(() => reject(Error('Timeout: ' + file)), 30000);
                const done = (error, data) => error ? reject(Error(error)) : resolve(data);
                if (profile) engine.processImageProfiled(job.pipeline, file, done);
                else engine.processImage(job.pipeline, file, done);
            });
            const wallMs = performance.now() - start;
            const path = '/output/' + job.outputs[0];
            const bytes = FS.readFile(path);
            FS.unlink(path);
            return {bytes, wallMs, report: profile ? JSON.parse(report) : null};
        } finally {
            clearTimeout(timer);
            job.pipeline.delete();
        }
    }
    const results = [];
    for (const ext of ['ppm', 'png', 'jpg', 'webp']) {
        const file = 'input.' + ext;
        const {bytes} = await run('source.ppm', {pipeline:[], output_extension:ext}, false);
        FS.writeFile('/pics/'+file, bytes);
        for (let round = -1; round < 5; ++round) {
            const runs = {};
            for (const profile of round % 2 ? [true,false] : [false,true])
                runs[profile] = await run(file, {pipeline}, profile);
            const normal = runs.false, measured = runs.true;
            if (normal.bytes.length !== measured.bytes.length ||
                normal.bytes.some((value,i) => value !== measured.bytes[i])) throw Error('Output mismatch: '+ext);
            if (round >= 0) results.push({normalMs:normal.wallMs, profiledMs:measured.wallMs, ...measured.report});
        }
        FS.unlink('/pics/'+file);
    }
    return {cores:navigator.hardwareConcurrency, pipeline, results};
}

async function main() {
    const dir = process.env.WASM_DIR || 'frontend/wasm';
    const files = new Map([
        ['/', ['text/html', '<script src="/engine.js"></script>']],
        ['/input', ['application/octet-stream', input(1920,1080)]],
    ]);
    for (const [ext,mime] of Object.entries({js:'text/javascript',wasm:'application/wasm',data:'application/octet-stream'}))
        files.set('/engine.'+ext, [mime, fs.readFileSync(dir+'/engine.'+ext)]);
    const server = http.createServer((req,res) => {
        const file = files.get(req.url);
        if (!file) return res.writeHead(404).end();
        res.writeHead(200, {'Content-Type':file[0], 'Cross-Origin-Opener-Policy':'same-origin',
            'Cross-Origin-Embedder-Policy':'require-corp'});
        res.end(file[1]);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({executablePath:process.env.CHROME});
        const page = await browser.newPage();
        await page.goto('http://127.0.0.1:'+server.address().port);
        console.log(JSON.stringify({chromium:browser.version(), ...await page.evaluate(measure)}, null, 2));
    } finally {
        if (browser) await browser.close();
        server.close();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
