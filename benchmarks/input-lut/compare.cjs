// Run from the repository root. Keep the previous CLI and WASM in build/lut/before.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { input, sha } = require('../threads/matrix.cjs');

const before = path.resolve('build/lut/before');
const cli = {before: path.join(before, 'imgengine'), after: path.resolve('build/imgengine')};
const wasm = {before, after: path.resolve('build/web')};
const modes = ['before', 'after'];
const rounds = 6;
const pipeline = [
    {filter: 'whiteBalance', params: {temperature: 0.25, tint: -0.1}},
    {filter: 'linearAdjustment', params: {scale: 1.2, offset: -0.05}},
    {filter: 'saturation', params: {amount: 1.25}},
    {filter: 'sepia', params: {amount: 0.7}},
];

function native(cwd, mode, name, profile) {
    const args = ['--threads', '6'];
    if (profile) args.push('--profile');
    const start = performance.now();
    const stdout = execFileSync(cli[mode], args, {cwd, timeout: 30000});
    const ms = performance.now() - start;
    const hash = sha(fs.readFileSync(path.join(cwd, 'output', name)));
    return {ms, hash, linear: profile ? JSON.parse(stdout).images[0].stagesMs.linearize : null};
}

async function prepare({name, pipeline}) {
    const {FS} = engine;
    FS.writeFile('/pics/' + name, new Uint8Array(await (await fetch('/' + name)).arrayBuffer()));
    self.job = engine.createPipeline(JSON.stringify({pipeline}), [name]);
    if (job.error || job.warnings) throw Error(job.error || job.warnings);
}

async function browserRun({name, profile}) {
    const start = performance.now();
    let timer;
    const report = await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(Error('Timed out: ' + name)), 30000);
        const done = (error, data) => error ? reject(Error(error)) : resolve(data);
        if (profile) engine.processImageProfiled(job.pipeline, name, done);
        else engine.processImage(job.pipeline, name, done);
    }).finally(() => clearTimeout(timer));
    const ms = performance.now() - start;
    const output = '/output/' + name;
    const bytes = engine.FS.readFile(output);
    engine.FS.unlink(output);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    return {ms, hash, linear: profile ? JSON.parse(report).stagesMs.linearize : null};
}

async function compare(name, platform, run) {
    const samples = {before: [], after: []};
    let reference;
    for (let round = -1; round < rounds; ++round) {
        const pair = {before: {}, after: {}};
        for (const profile of [false, true]) {
            for (const mode of round % 2 ? ['after', 'before'] : modes) {
                const result = await run(mode, profile);
                reference ??= result.hash;
                if (result.hash !== reference) throw Error('Byte mismatch: '+platform+' '+name+' '+mode);
                if (profile) pair[mode].linearMs = result.linear;
                else pair[mode].wallMs = result.ms;
            }
        }
        if (round >= 0) for (const mode of modes) samples[mode].push(pair[mode]);
    }
    const median = (mode, key) => {
        const a = samples[mode].map(row => row[key]).sort((x,y) => x-y);
        return (a[rounds/2 - 1] + a[rounds/2]) / 2;
    };
    const medians = modes.map(mode => [median(mode,'linearMs'), median(mode,'wallMs')]);
    console.error(platform, name, medians.flat().map(x=>x.toFixed(2)).join(' '));
    return {name, platform, reference, samples};
}

async function main() {
    const assets = new Map();
    for (const mode of modes) {
        assets.set('/'+mode+'/', ['text/html', '<script src="engine.js"></script>']);
        for (const [ext,type] of Object.entries({js:'text/javascript',wasm:'application/wasm',data:'application/octet-stream'})) {
            const file = 'engine.'+ext;
            assets.set('/'+mode+'/'+file,[type,fs.readFileSync(path.join(wasm[mode],file))]);
        }
    }
    const server = http.createServer((req,res) => {
        const asset = assets.get(req.url);
        if (!asset) return res.writeHead(404).end();
        res.writeHead(200, {'Content-Type':asset[0],'Cross-Origin-Opener-Policy':'same-origin',
            'Cross-Origin-Embedder-Policy':'require-corp'});
        res.end(asset[1]);
    });
    const cwd = fs.mkdtempSync(path.resolve('build/lut/run-'));
    const results = {cpu:os.cpus()[0].model, pipeline, rounds, inputs:{}, cases:[]};
    let browser;
    try {
        fs.mkdirSync(path.join(cwd,'pics'));
        fs.mkdirSync(path.join(cwd,'output'));
        const config = path.join(cwd,'pipeline.json');
        const source = path.join(cwd,'pics/source.ppm');
        fs.writeFileSync(source, input(1920,1080));
        const names = ['ppm','png','jpg','webp'].map(ext => 'input.'+ext);
        for (const name of names) {
            const ext = name.split('.')[1];
            fs.writeFileSync(config,JSON.stringify({pipeline:[],output_extension:ext}));
            execFileSync(cli.before,['--threads','6'],{cwd});
            const bytes = fs.readFileSync(path.join(cwd,'output/source.'+ext));
            assets.set('/'+name,['application/octet-stream',bytes]);
            results.inputs[name] = sha(bytes);
        }
        fs.unlinkSync(source);
        fs.writeFileSync(config,JSON.stringify({pipeline}));
        for (const name of names) {
            const file = path.join(cwd,'pics',name);
            fs.writeFileSync(file,assets.get('/'+name)[1]);
            results.cases.push(await compare(name,'native',(mode,p) => native(cwd,mode,name,p)));
            fs.unlinkSync(file);
        }

        await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
        browser = await chromium.launch({executablePath:process.env.CHROME});
        results.chromium = browser.version();
        const pages = {};
        for (const mode of modes) {
            const page = pages[mode] = await browser.newPage();
            await page.goto('http://127.0.0.1:'+server.address().port+'/'+mode+'/');
            await page.evaluate(async () => {
                self.engine = await createEngine({mainScriptUrlOrBlob:new URL('engine.js',location.href).href});
                engine.FS.mkdir('/pics');
                engine.FS.mkdir('/output');
                return navigator.hardwareConcurrency;
            }).then(cores => { if (cores < 6) throw Error('Expected at least six logical processors'); });
        }
        for (const name of names) {
            for (const page of Object.values(pages)) await page.evaluate(prepare,{name,pipeline});
            results.cases.push(await compare(name,'chromium',(mode,profile) =>
                pages[mode].evaluate(browserRun,{name,profile})));
            for (const page of Object.values(pages)) await page.evaluate(() => self.job.pipeline.delete());
        }
        console.log(JSON.stringify(results,null,2));
    } finally {
        if (browser) await browser.close();
        server.close();
        fs.rmSync(cwd,{recursive:true,force:true});
    }
}
main().catch(error => {console.error(error);process.exitCode=1;});
