const fs = require('node:fs');
const {createHash} = require('node:crypto');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const step = (filter, params = {}) => ({filter, params});
const cases = {
  invert: [step('invert')],
  brightness: [step('linearAdjustment', {scale: 1, offset: 0.05})],
  gamma: [step('gamma', {gamma: 1.2})],
  ...Object.fromEntries([3,7,15,31].map(size => [
    'gauss' + size, [step('gaussianBlur', {size, sigma: (size - 1) / 6})]
  ])),
  median: [step('median', {size: 3})],
  sobel: [step('sobel', {scale: 0.25})],
  sharpen: [step('sharpen', {amount: 0.5})]
};
cases.chain = [...cases.gamma, ...cases.gauss7, ...cases.sharpen];
const sizes = [[256,256],[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const counts = [1,2,3,4,6,8];

// Use the same RGB bytes on both platforms. Nearest-neighbor resize outside timing.
function input(w,h) {
  const src = fs.readFileSync('pics/gato.ppm');
  const head = 'P6\n960 1280\n255\n';
  if (!src.subarray(0,head.length).equals(Buffer.from(head))) throw Error('Unexpected PPM');
  const rgb = Buffer.alloc(w*h*3);
  for (let y=0; y<h; y++) {
    for (let x=0; x<w; x++) {
      const i = head.length + 3*(Math.floor(y*1280/h)*960 + Math.floor(x*960/w));
      rgb.writeUIntLE(src.readUIntLE(i,3), 3*(y*w+x), 3);
    }
  }
  return Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),rgb]);
}

// One untimed block, then rotate a balanced order for each six-round cycle.
function jobs(rounds) {
  return sizes.flatMap(([w,h],s) => Object.entries(cases).map(([name,pipeline],c) => {
    const orders = [counts];
    for (let r=0; r<rounds; r++) {
      orders.push([0,1,5,2,4,3].map(i => counts[(i+r+c+s)%6]));
    }
    return {size:w+'x'+h,name,pipeline,orders};
  }));
}
module.exports = {input, jobs, sha, sizes};
