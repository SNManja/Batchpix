// Measure the real switch and editor. No changes to the application bundle.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    await page.route('**/wasm/engine.js', async route => {
      const response = await route.fetch();
      await route.fulfill({
        response, body: await response.text() + `
    if(typeof window!=="undefined"){
     const factory=createEngine;
     createEngine=async opts=>{
      const mod=await factory(opts), create=mod.createPipeline.bind(mod);
      mod.createPipeline=(doc,names)=>{
       const run={start:performance.now(),doc,n:names.length};
       const result=create(doc,names);
       if(!result.pipeline) throw Error(result.error);
       const release=result.pipeline.delete.bind(result.pipeline);
       result.pipeline.delete=()=>{
        release();
        run.end=performance.now();
        window.runs.push(run);
       };
       return result;
      };
      return mod;
     };
    }`});
    });
    await page.goto(process.env.BATCHPIX_URL || 'http://localhost:5173/');
    const click = name => page.getByRole('button', { name, exact: true }).click();
    await page.locator('.thumb').first().waitFor();
    await click('JSON');
    await page.getByRole('switch', { name: 'Live preview' }).click();
    await page.route('**/fixture', r => r.fulfill({ path: resolve('assets/exportedPics/mountain.jpg') }));
    await page.evaluate(async () => {
      const original = document.querySelector('input[type=file]');
      const photo = await createImageBitmap(await (await fetch('/fixture')).blob());
      const canvas = document.createElement('canvas');
      canvas.width = 1280; canvas.height = 720;
      canvas.getContext('2d').drawImage(photo, 0, 0, 1280, 720);
      const jpeg = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', .92));
      window.upload = n => {
        const data = new DataTransfer();
        for (let i = 0; i < n; i++) data.items.add(new File([jpeg], i + '.jpg', { type: 'image/jpeg' }));
        original.files = data.files;
        original.dispatchEvent(new Event('change', { bubbles: true }));
      };
      document.addEventListener('load', e => {
        if (e.target.alt?.endsWith(' processed')) window.loads.push(performance.now());
      }, true);
    });
    for (const n of [1, 5]) {
      await click('Clear');
      await click('Yes, delete all');
      await page.locator('.thumb').first().waitFor({ state: 'detached' });
      await page.evaluate(n => upload(n), n);
      await page.locator('.thumb').nth(n - 1).click();
      for (const interval of [100, 350, 500, 1000]) for (let rep = 1; rep <= 3; rep++) {
        if (process.argv.includes('--one-second') && (n !== 1 || interval !== 1000)) continue;
        await page.evaluate(() => { window.runs = []; window.loads = [] });
        await page.locator('.cm-content').click();
        const edits = [];
        const origin = await page.evaluate(() => performance.now());
        for (let i = 0; i < 5; i++) {
          await page.evaluate(deadline => new Promise(ok => setTimeout(ok, Math.max(0, deadline - performance.now()))), origin + i * interval);
          await page.keyboard.press('ControlOrMeta+a');
          const doc = JSON.stringify({ pipeline: Array.from({ length: i + 1 }, () => ({ filter: 'invert' })), output_extension: 'jpg' }).replace('{', '{' + ' '.repeat(rep));
          edits.push({ doc, time: await page.evaluate(() => performance.now()) });
          await page.keyboard.insertText(doc);
        }
        await page.waitForFunction(doc => runs.at(-1)?.doc === doc && loads.length === runs.length, edits.at(-1).doc);
        await page.getByRole('button', { name: 'Process', exact: true, disabled: false }).waitFor();
        const data = await page.evaluate(() => ({ runs, loads }));
        assert.ok(data.runs.every(r => r.n === n));
        console.log(JSON.stringify({ n, interval, rep, edits, ...data }));
      }
    }
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 });
