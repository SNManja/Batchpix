// Exercise the actual demo UI. Swap the engine only in this Playwright context.
const {chromium} = require('playwright-core');
const fs = require('node:fs');
const {resolve} = require('node:path');
const {input,jobs} = require('./matrix.cjs');

async function main() {
  const {preview} = await import('../../frontend/node_modules/vite/dist/node/index.js');
  const server = await preview({root:resolve('frontend'),mode:'demo',build:{outDir:'dist-demo'},
    preview:{host:'127.0.0.1',port:4193,strictPort:true,open:false}});
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:920}});
    page.setDefaultTimeout(12000);
    page.on('pageerror',console.error);
    page.on('console',msg => { if (msg.type()==='error') console.error(msg.text()); });
    await page.route('**/wasm/engine.*',route => {
      const file = new URL(route.request().url()).pathname.split('/').pop();
      const path = resolve('build/thread-study',file);
      const headers = {'Cross-Origin-Embedder-Policy':'require-corp'};
      if (file !== 'engine.js') return route.fulfill({path,headers});
      const body = fs.readFileSync(path,'utf8') + `
      if (typeof window !== 'undefined') {
        const factory = createEngine;
        createEngine = async options => {
          const mod = await factory(options);
          const process = mod.processImage.bind(mod);
          mod.processImage = (pipeline,filename,done) => {
            const record = window.edit;
            const t = performance.now();
            process(pipeline,filename,error => {
              if (record) {
                record.calls++;
                record.engine = performance.now()-t;
              }
              done(error);
            },record?.threads ?? 4);
          };
          return mod;
        };
      }`;
      return route.fulfill({body,headers,contentType:'text/javascript'});
    });
    await page.goto('http://127.0.0.1:4193/');
    await page.waitForFunction(() => typeof window.createEngine === 'function');
    const click = name => page.getByRole('button',{name,exact:true}).click();
    await click('JSON');
    await page.getByLabel('Automation mode').selectOption('preview');
    const toggle = page.getByRole('switch',{name:'Live Preview'});
    if (await toggle.isChecked()) await toggle.click();
    if (await page.locator('.thumb').count()) {
      await click('Clear');
      await click('Yes, delete all');
      await page.locator('.thumb').first().waitFor({state:'detached'});
    }
    await page.locator('input[type=file]').first().setInputFiles({
      name:'test.ppm',mimeType:'image/x-portable-pixmap',buffer:input(1280,720)
    });
    await page.locator('.thumb').first().click();
    const editor = page.locator('.cm-content');
    await toggle.click();
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText('{"pipeline":[{"filter":"invert"}],"output_extension":"jpg"}');
    await page.locator('img.image-slot-img[alt$=" preview"]').waitFor();
    await page.evaluate(() => {
      document.addEventListener('load',event => {
        if (window.edit?.engine && event.target.matches?.('img.image-slot-img[alt$=" preview"]')) {
          edit.loaded = performance.now();
        }
      },true);
    });
    const job = jobs(Number(process.env.ROUNDS || 15)).find(j => j.size==='1280x720' && j.name==='gauss31');
    for (const [block,order] of job.orders.entries()) {
      for (const threads of order) {
        await editor.click();
        await page.keyboard.press('Control+a');
        // Distinct documents trigger a real edit without changing the filter.
        const doc = JSON.stringify({pipeline:job.pipeline,output_extension:'jpg'}).replace('{','{'+' '.repeat(threads));
        await page.evaluate(threads => {
          window.edit = {threads,start:performance.now(),calls:0};
        },threads);
        await page.keyboard.insertText(doc);
        await page.waitForFunction(() => window.edit.loaded);
        const result = await page.evaluate(() => {
          const {start,loaded,calls,engine} = window.edit;
          window.edit = null;
          return {calls,engine,editToLoad:loaded-start};
        });
        if (result.calls!==1) throw Error('Expected one preview per edit');
        if (block) console.log(JSON.stringify({block,threads,...result}));
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
