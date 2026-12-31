// Run from the repo root. The production asset directory stays untouched.
const {chromium} = require('playwright-core');
const fs = require('node:fs');
const http = require('node:http');
const {input, jobs, sha} = require('./matrix.cjs');
const os = require('node:os');
const rounds = Number(process.env.ROUNDS || 15);
const assets = new Map([['/', ['text/html','<script src="/engine.js"></script>']]]);
for (const [ext,type] of Object.entries({js:'text/javascript',wasm:'application/wasm',data:'application/octet-stream'})) {
  const file = 'engine.' + ext;
  assets.set('/'+file,[type,fs.readFileSync('build/thread-study/'+file)]);
}

async function initialize() {
  if (!crossOriginIsolated) throw Error('Missing cross-origin isolation');
  const post = Worker.prototype.postMessage;
  self.starts = 0;
  Worker.prototype.postMessage = function (...args) {
    if (args[0]?.cmd === 'run') self.starts++;
    return post.apply(this,args);
  };
  const start = performance.now();
  self.engine = await createEngine({mainScriptUrlOrBlob:location.origin+'/engine.js'});
  const initMs = performance.now()-start;
  for (const dir of ['/pics','/output']) if (!engine.FS.analyzePath(dir).exists) engine.FS.mkdir(dir);
  return {initMs,cores:navigator.hardwareConcurrency};
}

async function measure({size,name,pipeline,orders}) {
  const {FS} = engine;
  const file = 'test.ppm';
  if (self.size !== size) {
    FS.writeFile('/pics/'+file,new Uint8Array(await (await fetch('/input')).arrayBuffer()));
    self.size = size;
  }
  const config = engine.createPipeline(JSON.stringify({pipeline}),[file]);
  if (config.error || config.warnings) throw Error(config.error || config.warnings);
  const samples = [];
  let reference;
  const tick = () => new Promise(resolve => setTimeout(resolve,0));
  try {
    for (let block=0; block<orders.length; block++) {
      for (const n of orders[block]) {
        await tick();
        self.starts = 0;
        let last = performance.now(), gap = 0;
        const probe = () => {
          const now = performance.now();
          gap = Math.max(gap,now-last);
          last = now;
        };
        const timer = setInterval(probe,8);
        const start = performance.now();
        const [filter,total] = await new Promise((resolve,reject) =>
          engine.processImage(config.pipeline,file,(error,f,t) =>
            error ? reject(Error(error)) : resolve([f,t]),n));
        const wall = performance.now()-start;
        clearInterval(timer);
        probe();
        const passes = {gauss7:2,gauss15:2,gauss31:2,sobel:3,chain:4}[name] || 1;
        if (self.starts !== 1+(n===1 ? 0 : n*passes))
          throw Error(JSON.stringify({name,n,starts:self.starts}));
        const path = '/output/'+file;
        const digest = await crypto.subtle.digest('SHA-256',FS.readFile(path));
        FS.unlink(path);
        const hash = Array.from(new Uint8Array(digest),x => x.toString(16).padStart(2,'0')).join('');
        reference ??= hash;
        if (hash !== reference) throw Error('Output mismatch '+name+' '+n);
        if (block) samples.push([block,n,filter,total,wall,gap].map(x => +x.toFixed(4)));
      }
    }
  } finally { config.pipeline.delete(); }
  return {reference,samples};
}

async function pss(cdp) {
  const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
  let kb = 0;
  for (const {id} of processInfo) {
    try {
      const data = fs.readFileSync('/proc/'+id+'/smaps_rollup','utf8');
      kb += Number(data.match(/^Pss:\s+(\d+)/m)[1]);
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  return Math.round(kb/1024);
}

// Only change the prestart count. The follow-up uses one coordinator and
// exactly workers-1 row threads, never more than the prestarted pool.
async function poolProbe(url, processing) {
  const glue = assets.get('/engine.js');
  const original = glue[1].toString();
  if (original.split('pthreadPoolSize=9').length !== 2) throw Error('Check Emscripten pool initialization');
  const cases = jobs(1).filter(job => job.size==='1920x1080' &&
    ['gauss31','median','sobel','chain'].includes(job.name));
  if (processing) assets.set('/input',['application/octet-stream',input(1920,1080)]);
  for (let round=0; round<(processing ? 3 : rounds); round++) {
    const order = processing ? [0,1,2].map(i => [5,7,9][(i+round)%3]) :
      (round%2 ? [9,5] : [5,9]);
    for (const workers of order) {
      glue[1] = original.replace('pthreadPoolSize=9','pthreadPoolSize='+workers);
      const browser = await chromium.launch({executablePath:process.env.CHROME});
      try {
        const cdp = await browser.newBrowserCDPSession();
        const page = await browser.newPage();
        await page.goto(url);
        const before = await pss(cdp);
        const {initMs} = await page.evaluate(initialize);
        await page.waitForTimeout(200);
        if (page.workers().length !== workers) throw Error('Unexpected pool size');
        const data = {round,workers,initMs,before,ready:await pss(cdp)};
        if (processing) {
          data.cases = {};
          for (const job of cases) {
            job.orders = [[1,workers-1], ...Array.from({length:5},() => [workers-1])];
            data.cases[job.name] = await page.evaluate(measure,job);
            if (page.workers().length !== workers) throw Error('Unexpected worker creation');
          }
        }
        console.log(JSON.stringify(data));
      } finally { await browser.close(); }
    }
  }
}

(async () => {
  const server = http.createServer((req,res) => {
    const asset = assets.get(req.url);
    if (!asset) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':asset[0],'Cross-Origin-Opener-Policy':'same-origin',
      'Cross-Origin-Embedder-Policy':'require-corp','Cache-Control':'no-store'});
    res.end(asset[1]);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    const url = 'http://127.0.0.1:'+server.address().port;
    if (process.argv.includes('--startup')) return await poolProbe(url,false);
    if (process.argv.includes('--pools')) return await poolProbe(url,true);
    browser = await chromium.launch({executablePath:process.env.CHROME});
    const cdp = await browser.newBrowserCDPSession();
    const page = await browser.newPage();
    page.on('pageerror',console.error);
    await page.goto(url);
    const meta = await page.evaluate(initialize);
    console.log(JSON.stringify({...meta,rounds,cpu:os.cpus()[0].model,browser:browser.version(),
      wasm:sha(assets.get('/engine.wasm')[1]),initialMiB:await pss(cdp)}));
    let size,source;
    for (const job of jobs(rounds)) {
      if (process.env.ONLY && !new RegExp(process.env.ONLY).test(job.size+'/'+job.name)) continue;
      if (job.size !== size) {
        size = job.size;
        const bytes = input(...size.split('x').map(Number));
        assets.set('/input',['application/octet-stream',bytes]);
        source = sha(bytes);
      }
      const result = await page.evaluate(measure,job);
      console.log(JSON.stringify({size,name:job.name,source,...result,pssMiB:await pss(cdp)}));
      console.error(new Date().toISOString(),size,job.name);
    }
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
