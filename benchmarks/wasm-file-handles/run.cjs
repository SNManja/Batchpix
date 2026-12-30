const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { bundle, setup, pss } = require('../live-preview/run.cjs');

async function test(rev, src, n, rep) {
  const wasm = execFileSync('git', ['show', rev + ':frontend/wasm/engine.wasm']);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage(), cdp = await browser.newBrowserCDPSession();
    page.on('pageerror', e => console.error(e));
    page.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
    await page.context().route('**/wasm/*', r => {
      const name = new URL(r.request().url()).pathname.split('/').pop();
      return r.fulfill({
        headers: {'Cross-Origin-Embedder-Policy':'require-corp'},
        ...(name === 'engine.wasm' ? {body: wasm, contentType:'application/wasm'} :
          {path: resolve('frontend/wasm', name)})
      });
    });
    await page.route('**/photo', r => r.fulfill({ path: resolve('assets/exportedPics/mountain.jpg') }));
    await page.route('**/bench', r => r.fulfill({body:'<!doctype html>',contentType:'text/html',
      headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}}));
    await page.goto('http://localhost/bench');
    await page.addScriptTag({content: bundle});
    await page.evaluate(setup);
    const config = {w:1280, n, filter:'1', src, dst:src, kind:'photo'};
    await page.evaluate(c => prepare({...c,n:1}), config);
    await page.evaluate(() => trial());
    await page.evaluate(c => prepare(c), config);
    const before = await page.evaluate(() => handles());
    const base = await pss(cdp);
    let peak = base, done = false;
    const monitor = (async () => {
      while (!done) {
        peak = Math.max(peak, await pss(cdp));
        await new Promise(ok => setTimeout(ok, 40));
      }
    })();
    const result = await page.evaluate(() => trial()).finally(() => done = true);
    await monitor;
    const end = await pss(cdp);
    const after = await page.evaluate(() => handles());
    console.log(JSON.stringify({rev,src,n,rep,before,after,base,peak:Math.max(peak,end),end,...result,chrome:browser.version()}));
    return result.output;
  } finally { await browser.close(); }
}
(async () => {
  let i = 0;
  for (const src of ['jpg','ppm','png']) for (const n of [1,10,100]) for(let rep=1;rep<=3;rep++) {
    const order = ['b0ac5aa','7e2b298'];
    if(i++ % 2) order.reverse();
    assert.equal(await test(order[0],src,n,rep), await test(order[1],src,n,rep));
  }
})().catch(e=>{console.error(e);process.exitCode=1});
