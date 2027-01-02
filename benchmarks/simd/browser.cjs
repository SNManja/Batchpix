// Run from the repository root after building both instrumented modules.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const { input, sha } = require('../threads/matrix.cjs');

const rounds = Number(process.env.ROUNDS || 6);
if (!Number.isInteger(rounds) || rounds < 2 || rounds % 2) throw Error('Use an even number of rounds');
const root = process.env.SIMD_ROOT || 'build';
const variants = ['scalar', 'simd'];
const params = {
  invert: {}, linearAdjustment: {scale: 1.2, offset: -0.05}, bnw: {},
  saturation: {amount: 1.25}, gamma: {gamma: 1.4}, whiteBalance: {temperature: 0.25, tint: -0.1},
  sepia: {amount: 0.7}, duotone: {amount: 0.7}, threshold: {threshold: 0.45}
};
const step = filter => ({filter, params: params[filter]});
const jobs = Object.keys(params).map(filter => [filter, [step(filter)]]);
jobs.push(['chain', ['whiteBalance', 'linearAdjustment', 'saturation', 'sepia'].map(step)]);

async function init() {
  if (!crossOriginIsolated) throw Error('Cross-origin isolation is required');
  self.engine = await createEngine({mainScriptUrlOrBlob: new URL('engine.js', location.href).href});
  for (const dir of ['/pics', '/output']) {
    if (!engine.FS.analyzePath(dir).exists) engine.FS.mkdir(dir);
  }
}

async function run(threads) {
  const [filter, total] = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('processImage timed out')), 30000);
    engine.processImage(self.job.pipeline, 'test.ppm', (error, f, t) => {
      clearTimeout(timer);
      if (error || !Number.isFinite(f) || !Number.isFinite(t)) reject(Error(error || 'Missing timers'));
      else resolve([f, t]);
    }, threads);
  });
  const path = '/output/' + self.job.outputs[0];
  const bytes = engine.FS.readFile(path);
  engine.FS.unlink(path);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return {filter, total, hash: Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('')};
}

function median(samples) {
  const sorted = samples.slice().sort((a,b) => a-b);
  return (sorted[rounds / 2 - 1] + sorted[rounds / 2]) / 2;
}

async function main() {
  const assets = new Map();
  for (const variant of variants) {
    assets.set('/'+variant+'/', ['text/html', '<script src="engine.js"></script>']);
    for (const [ext, mime] of Object.entries({js:'text/javascript', wasm:'application/wasm', data:'application/octet-stream'})) {
      const path = '/' + variant + '/engine.' + ext;
      assets.set(path, [mime, fs.readFileSync(root + '/simd-study' + path)]);
    }
  }
  const server = http.createServer((req, res) => {
    const asset = assets.get(req.url);
    if (!asset) return res.writeHead(404).end();
    res.writeHead(200, {'Content-Type': asset[0], 'Cross-Origin-Opener-Policy':'same-origin',
      'Cross-Origin-Embedder-Policy':'require-corp', 'Cache-Control':'no-store'});
    res.end(asset[1]);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROME});
    const pages = {};
    for (const variant of variants) {
      const page = pages[variant] = await browser.newPage();
      page.on('pageerror', err => console.error(err.message));
      await page.goto('http://127.0.0.1:' + server.address().port + '/' + variant + '/');
      await page.evaluate(init);
    }
    const report = {chromium:browser.version(), cpu:os.cpus()[0].model, rounds, params, cases:[]};
    for (const [width,height] of [[1920,1080],[1280,720],[3840,2160]]) {
      const bytes = input(width,height);
      assets.set('/input', ['application/octet-stream', bytes]);
      for (const page of Object.values(pages)) {
        await page.evaluate(async () => {
          engine.FS.writeFile('/pics/test.ppm', new Uint8Array(await (await fetch('/input')).arrayBuffer()));
        });
      }
      for (const [name,pipeline] of jobs) {
        if (width !== 1920 && !['bnw','chain'].includes(name)) continue;
        for (const page of Object.values(pages)) {
          await page.evaluate(pipeline => {
            self.job = engine.createPipeline(JSON.stringify({pipeline}), ['test.ppm']);
            if (job.error || job.warnings) throw Error(job.error || job.warnings);
          }, pipeline);
        }
        let hash;
        for (const threads of [1,6]) {
          const samples = {scalar:[],simd:[]};
          for (let round = -1; round < rounds; round++) {
            for (const variant of round % 2 ? ['simd','scalar'] : variants) {
              const sample = await pages[variant].evaluate(run, threads);
              hash ??= sample.hash;
              if (hash !== sample.hash) throw Error('Output mismatch: ' + name + ' ' + width + ' ' + threads);
              if (round >= 0) samples[variant].push([sample.filter, sample.total]);
            }
          }
          const medians = variants.map(v => [0,1].map(i => median(samples[v].map(s => s[i]))));
          const [off,on] = medians;
          console.log([width,height,name,threads,...off,...on,off[0]/on[0],off[1]/on[1]].join(','));
          report.cases.push({width,height,name,threads,input:sha(bytes),hash,samples});
        }
        for (const page of Object.values(pages)) await page.evaluate(() => self.job.pipeline.delete());
      }
    }
    fs.writeFileSync(root+'/simd-study/browser.json', JSON.stringify(report,null,2)+'\n');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}
console.log('width,height,filter,threads,off_ms,off_total_ms,on_ms,on_total_ms,filter_speedup,total_speedup');
main().catch(err => {console.error(err); process.exitCode=1;});
