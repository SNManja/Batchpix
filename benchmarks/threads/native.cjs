const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {jobs, input, sha} = require('./matrix.cjs');
const binary = path.resolve('build/thread-study/native');
const rounds = Number(process.env.ROUNDS || 15);

async function measure(job,cwd) {
  const child = spawn(binary,[],{cwd,stdio:['pipe','pipe','inherit']});
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const samples = [];
  let reference, peakKiB;
  try {
    child.stdin.write(JSON.stringify(job)+'\n');
    for (const [block,order] of job.orders.entries()) {
      for (const n of order) {
        child.stdin.write(n+'\n');
        const [filter,total,rss] = JSON.parse((await lines.next()).value);
        peakKiB = rss;
        const file = path.join(cwd,'output/test.ppm');
        const hash = sha(fs.readFileSync(file));
        fs.unlinkSync(file);
        reference ??= hash;
        if (hash !== reference) throw Error('Output mismatch '+job.name+' '+n);
        if (block) samples.push([block,n,filter,total].map(x => +x.toFixed(4)));
      }
    }
    child.stdin.end();
    if (await new Promise(resolve => child.once('close',resolve)) !== 0) throw Error('Native runner failed');
    return {reference,samples,peakKiB};
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

(async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'batchpix-'));
  try {
    for (const dir of ['pics','output']) fs.mkdirSync(path.join(cwd,dir));
    console.log(JSON.stringify({rounds,cpu:os.cpus()[0].model,binary:sha(fs.readFileSync(binary))}));
    let size,source;
    for (const job of jobs(rounds)) {
      if (process.env.ONLY && !new RegExp(process.env.ONLY).test(job.size+'/'+job.name)) continue;
      if (job.size !== size) {
        size = job.size;
        const bytes = input(...size.split('x').map(Number));
        source = sha(bytes);
        fs.writeFileSync(path.join(cwd,'pics/test.ppm'),bytes);
      }
      const result = await measure(job,cwd);
      console.log(JSON.stringify({size,name:job.name,source,...result}));
      console.error(new Date().toISOString(),size,job.name);
    }
  } finally { fs.rmSync(cwd,{recursive:true,force:true}); }
})().catch(error => { console.error(error); process.exitCode=1; });
