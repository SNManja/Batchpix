// Run from the repository root, with the Vite demo running.
const { chromium } = require('playwright');
const { readFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
const frontend = createRequire(resolve('frontend/package.json'));
const bundle = frontend('esbuild').buildSync({
  stdin: {
    contents: `
 export {runBatch} from "./engine/BatchScheduler";
 export {MemfsAccessor} from "./memfs/MemfsAccessor";
 export {OutputStorage} from "./storage/OutputStorage";
 export {initEngine} from "./engineInitializers/initEngine";`, resolveDir: resolve('frontend/src')
  },
  define: { 'import.meta.env.BASE_URL': '"/"' }, bundle: true, write: false, globalName: 'bench'
}).outputFiles[0].text;
async function pss(cdp) {
  const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
  const values = await Promise.all(processInfo.map(async ({ id }) => {
    try {
      const smaps = await readFile("/proc/" + id + "/smaps_rollup", "utf8");
      return Number(smaps.match(/^Pss:\s+(\d+)/m)[1]);
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ESRCH") return 0;
      throw error;
    }
  }));
  const total = values.reduce((a, b) => a + b, 0);
  assert.ok(total > 0);
  return total;
}

async function setup() {
  const engine = await bench.initEngine(), memfs = new bench.MemfsAccessor(engine);
  window.handles = () => engine.FS.streams.filter(Boolean).length;
  const photo = await createImageBitmap(await (await fetch('/photo')).blob());
  let metrics, previous;
  const now = () => performance.now();
  function timeAsync(obj, key, label) {
    const original = obj[key].bind(obj);
    obj[key] = async (...args) => {
      const start = now();
      const result = await original(...args);
      metrics[label] += now() - start;
      return result;
    };
  }
  timeAsync(memfs, 'loadInput', 'read');
  const save = bench.OutputStorage.prototype.save;
  bench.OutputStorage.prototype.save = async function(files) {
    const start = now();
    await save.call(this, files);
    metrics.write += now() - start;
  };
  const process = engine.processImage.bind(engine);
  engine.processImage = (pipe, name, done) => {
    const start = now();
    process(pipe, name, error => { metrics.wasm += now() - start; done(error) });
  };
  window.prepare = async ({ w, n, kind, src, dst, filter }) => {
    const h = w * 9 / 16, canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (kind === 'photo') ctx.drawImage(photo, 0, 0, w, h);
    if (kind === 'noise') {
      const data = ctx.createImageData(w, h);
      let seed = 42;
      for (let i = 0; i < data.data.length; i++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        data.data[i] = i % 4 === 3 ? 255 : seed >>> 24;
      }
      ctx.putImageData(data, 0, 0);
    }
    let blob;
    if (src === 'matched') {
      // Match the encoded length, allowing JPEG's discrete quality levels.
      let lo = 0, hi = 1;
      for (let i = 0; i < 9; i++) {
        const q = (lo + hi) / 2;
        const candidate = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', q));
        if (!blob || Math.abs(candidate.size - 330000) < Math.abs(blob.size - 330000)) blob = candidate;
        if (candidate.size > 330000) hi = q; else lo = q;
      }
    } else if (src === 'ppm') {
      const rgba = ctx.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
      for (let i = 0, j = 0; i < rgba.length; i++) if (i % 4 !== 3) rgb[j++] = rgba[i];
      blob = new Blob(['P6\n' + w + ' ' + h + '\n255\n', rgb]);
    } else blob = await new Promise(ok => canvas.toBlob(ok, src === 'png' ? 'image/png' : 'image/jpeg', src === 'low' ? 0.35 : 0.92));
    const images = Array.from({ length: n }, (_, i) => {
      const name = i + '.' + (['low', 'matched'].includes(src) ? 'jpg' : src);
      return { name, id: String(i), original: new File([blob], name) };
    });
    const pipeline = filter.startsWith('b') ? [{ filter: 'blur', params: { size: +filter.slice(1) } }] :
      Array.from({ length: +filter }, () => ({ filter: 'invert' }));
    const documentJSON = JSON.stringify({ pipeline, output_extension: dst });
    window.trial = async () => {
      metrics = { read: 0, wasm: 0, write: 0, gap: 0 };
      let last = now(), outputs;
      const timer = setInterval(() => { metrics.gap = Math.max(metrics.gap, now() - last); last = now() }, 10);
      const start = now();
      const saved = await bench.runBatch({
        engine, memfs, images, document: documentJSON, signal: new AbortController().signal,
        onWarning: m => { throw Error(m) }, onProgress: items => outputs = items
      });
      await previous?.dispose();
      previous = saved;
      const ms = now() - start;
      clearInterval(timer);
      metrics.gap = Math.max(metrics.gap, now() - last);
      const sizes = await Promise.all(outputs.map(async item => (await item.processed.getFile()).size));
      if (sizes.length !== n || sizes.some(x => !x)) throw Error('Incomplete output');
      return { ...metrics, ms, input: blob.size * n, rgb: w * h * 3 * n, output: sizes.reduce((a, b) => a + b) };
    };
  };
}
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage(), cdp = await browser.newBrowserCDPSession();
    await page.route('**/photo', r => r.fulfill({ path: resolve('assets/exportedPics/mountain.jpg') }));
    await page.route('**/bench', r => r.fulfill({
      body: '<!doctype html><title>Bench</title>', contentType: 'text/html',
      headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }
    }));
    await page.goto((process.env.BATCHPIX_URL || 'http://localhost:5173/') + 'bench');
    await page.addScriptTag({ content: bundle });
    await page.evaluate(setup);
    const cases = [];
    function add(w = 1280, n = 1, filter = '1', src = 'jpg', dst = 'jpg', kind = 'photo') {
      const c = { w, n, filter, src, dst, kind };
      if (!cases.some(x => JSON.stringify(x) === JSON.stringify(c))) cases.push(c);
    }
    for (const w of [1280, 1920, 3840, 7680]) add(w);
    for (const src of ['jpg', 'ppm', 'png', 'low']) add(1920, 1, '1', src);
    for (const kind of ['flat', 'photo', 'noise']) for (const dst of ['jpg', 'png', 'ppm']) add(1920, 1, '1', 'png', dst, kind);
    for (const filter of ['1', '3', '5', '10', '20', 'b3', 'b9']) add(1280, 1, filter);
    for (const n of [5, 10, 25, 50, 100]) add(1280, n);
    for (const n of [5, 10]) for (const filter of ['10', 'b3', 'b9']) add(1280, n, filter);
    for (const n of [5, 10, 25]) add(1920, n);
    for (const n of [5, 10]) add(3840, n);
    if (process.argv.includes('--boundary')) {
      cases.length = 0;
      for (const w of [1280, 1920, 3840]) add(w, 1, '1', 'matched');
      for (const n of [2, 3, 4, 6, 7, 8]) add(1280, n);
      for (const n of [2, 3, 4]) add(1920, n);
      for (const n of [2, 3, 4, 5]) add(1920, n, '1', 'png', 'png');
      for (const filter of ['20', 'b9']) for (const n of [3, 4, filter === 'b9' ? 6 : 5]) add(1280, n, filter);
    }
    for (const c of cases) {
      await page.evaluate(c => prepare(c), c);
      await page.evaluate(() => trial());
      for (let rep = 1; rep <= 3; rep++) {
        const base = await pss(cdp);
        let peak = base, done = false, samples = 0;
        const monitor = (async () => {
          while (!done) {
            peak = Math.max(peak, await pss(cdp)); samples++;
            await new Promise(ok => setTimeout(ok, 40));
          }
        })();
        const result = await page.evaluate(() => trial()).finally(() => done = true);
        await monitor;
        console.log(JSON.stringify({ ...c, rep, ...result, base, peak, samples, chrome: browser.version() }));
      }
    }
  } finally { await browser.close() }
}
module.exports = { bundle, setup, pss };
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1 });
