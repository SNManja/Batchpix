"""Validate both complete runs and write the tables used by the study."""
import csv
import json
import math
import statistics as stats
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent
COUNTS = [1, 2, 3, 4, 6, 8]
SIZES = ['256x256', '1280x720', '1920x1080', '2560x1440', '3840x2160']
CASES = ['invert', 'brightness', 'gamma', 'gauss3', 'gauss7', 'gauss15',
         'gauss31', 'median', 'sobel', 'sharpen', 'chain']
LABELS = ['Invert', 'Brightness', 'Gamma', 'Gaussian 3', 'Gaussian 7',
          'Gaussian 15', 'Gaussian 31', 'Median', 'Sobel', 'Sharpen', 'Chain']


def read(name):
    return [json.loads(line) for line in (ROOT / (name + '.jsonl')).read_text().splitlines()]


def quartiles(values):
    return stats.quantiles(values, method='inclusive')


def summarize(platform, records):
    assert len(records) == len(SIZES) * len(CASES)
    assert {(r['size'], r['name']) for r in records} == {(s,c) for s in SIZES for c in CASES}
    for case in records:
        samples = case['samples']
        assert sorted((r[0], r[1]) for r in samples) == [
            (i,n) for i in range(1,16) for n in COUNTS]
        assert all(len(r)==(6 if platform=='web' else 4) for r in samples)
        assert all(0 < r[2] <= r[3] and all(map(math.isfinite,r)) for r in samples)
        assert len(case['reference']) == 64
        for n in COUNTS:
            rows = [r for r in samples if r[1] == n]
            row = dict(platform=platform, size=case['size'], workload=case['name'], threads=n)
            for i, metric in enumerate(['filter', 'total', 'callback', 'gap'][:len(rows[0])-2],2):
                q1, mid, q3 = quartiles([r[i] for r in rows])
                row[metric+'_ms'] = mid
                row[metric+'_q1'] = q1
                row[metric+'_q3'] = q3
                row[metric+'_p90'] = stats.quantiles(
                    [r[i] for r in rows], n=10, method='inclusive')[8]
                if metric != 'gap':
                    base = stats.median(r[i] for r in samples if r[1] == 1)
                    row[metric+'_speedup'] = base / mid
                    row[metric+'_efficiency'] = base / (mid*n)
            yield row


def chart(rows):
    """A GitHub-readable paired heatmap. Use total time for both platforms."""
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="686" viewBox="0 0 1120 686">',
           '<title>Processing time saved by going from four to eight row threads</title>',
           '<rect width="1120" height="686" fill="#101d2d"/>',
           '<g font-family="DejaVu Sans, sans-serif" fill="#f6f8fa">']

    def label(x,y,value,size=16,anchor='start',color='#f6f8fa',weight=400):
        svg.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" '
                   f'fill="{color}" font-weight="{weight}">{escape(value)}</text>')

    label(30,46,'What do four additional row threads buy?',29,weight=700)
    label(30,79,'Median processing time saved, 4 → 8 threads. Includes image I/O. Higher is better.',18,color='#b9cddd')
    lookup = {(r['platform'],r['size'],r['workload'],r['threads']):r['total_ms'] for r in rows}
    for i,name in enumerate(LABELS):
        label(30,203+i*40,name)
    for k,platform in enumerate(['web','native']):
        left = 176+466*k
        label(left,123,['Chromium · WebAssembly','Native C++'][k],20,weight=700)
        for j,size in enumerate(SIZES):
            x = left+j*89
            label(x+42,159,['256²','720p','1080p','1440p','4K'][j],15,'middle','#b9cddd')
            for i,case in enumerate(CASES):
                y = 179+i*40
                gain = 100*(1-lookup[platform,size,case,8]/lookup[platform,size,case,4])
                color = ('#8b4237' if gain < -5 else '#2a3c51' if gain < 5 else
                         '#17675f' if gain < 15 else '#117e70' if gain < 25 else '#83e6c5')
                svg.append(f'<rect x="{x}" y="{y}" width="85" height="36" rx="4" fill="{color}"/>')
                label(x+42,y+24,f'{gain:+.1f}%',15,'middle','#102736' if gain>=25 else '#ffffff',600)
    for i,(color,desc) in enumerate([('#8b4237','Below −5%'),('#2a3c51','−5 to <5%'),
                                      ('#17675f','5 to <15%'),('#117e70','15 to <25%'),('#83e6c5','25% or more')]):
        x = 30+i*214
        svg.append(f'<rect x="{x}" y="642" width="22" height="17" rx="3" fill="{color}"/>')
        label(x+32,656,desc,15,color='#cedde9')
    (ROOT/'scaling.svg').write_text('\n'.join(svg+['</g></svg>'])+'\n')


def check_followups(web):
    pools = read('pools')
    assert sorted((r['round'],r['workers']) for r in pools) == [
        (i,n) for i in range(3) for n in (5,7,9)]
    reference = {r['name']:r['reference'] for r in web if r['size']=='1920x1080'}
    for run in pools:
        assert set(run['cases']) == {'median','gauss31','sobel','chain'}
        for name, case in run['cases'].items():
            assert case['reference'] == reference[name]
            assert [(row[0],row[1]) for row in case['samples']] == [
                (block,run['workers']-1) for block in range(1,6)]
    for n in (5,7,9):
        group = [r for r in pools if r['workers']==n]
        print('Pool',n,'init ms',stats.median(r['initMs'] for r in group),
              'growth MiB',stats.median(r['ready']-r['before'] for r in group))
        for name in ('gauss31','median','sobel','chain'):
            print(name,quartiles([row[4] for r in group for row in r['cases'][name]['samples']]))
    preview = read('preview')
    assert sorted((r['block'],r['threads']) for r in preview) == [
        (i,n) for i in range(1,16) for n in COUNTS]
    assert all(r['calls']==1 and 0 < r['engine'] <= r['editToLoad'] for r in preview)
    for n in COUNTS:
        group = [r for r in preview if r['threads']==n]
        print('Preview',n,'engine',stats.median(r['engine'] for r in group),
              'edit to load',quartiles([r['editToLoad'] for r in group]))


def main():
    runs = {platform:read(platform) for platform in ('web','native')}
    for data in runs.values():
        assert data[0]['rounds'] == 15
    assert runs['web'][0]['cpu'] == runs['native'][0]['cpu']
    for platform, data in runs.items():
        for case in data[1:]:
            assert (case['pssMiB'] if platform=='web' else case['peakKiB']) > 0
    assert len({(r['size'],r['source']) for data in runs.values() for r in data[1:]}) == 5
    rows = [row for platform,data in runs.items() for row in summarize(platform,data[1:])]
    with (ROOT / 'summary.csv').open('w', newline='') as file:
        writer = csv.DictWriter(file,fieldnames=list(rows[0]),lineterminator='\n')
        writer.writeheader()
        for row in rows:
            writer.writerow({k:round(v,5) if isinstance(v,float) else v for k,v in row.items()})
    chart(rows)
    payload = dict(sizes=SIZES, cases=CASES, labels=LABELS, data=rows)
    (ROOT/'explorer.html').write_text((ROOT/'explorer.template').read_text().replace(
        '__STUDY__',json.dumps(payload,separators=(',',':'))))
    startup = read('startup')
    assert sorted((r['round'],r['workers']) for r in startup) == [
        (i,n) for i in range(15) for n in (5,9)]
    for n in (5,9):
        group = [r for r in startup if r['workers']==n]
        print(n, 'workers, init ms',quartiles([r['initMs'] for r in group]),
              'PSS increase MiB',quartiles([r['ready']-r['before'] for r in group]))
    refs = [{(r['size'],r['name']):r['reference'] for r in data[1:]} for data in runs.values()]
    print('Cross-platform SHA-256 matches',sum(refs[0][key]==refs[1][key] for key in refs[0]))
    if (ROOT/'pools.jsonl').is_file() and (ROOT/'preview.jsonl').is_file():
        check_followups(runs['web'][1:])
    for platform in runs:
        for key in (['callback','total','filter'] if platform=='web' else ['total','filter']):
            sets = [[r[key+'_ms'] for r in rows if r['platform']==platform and
                     r['size']==size and r['workload']==case] for size in SIZES for case in CASES]
            print(platform,key)
            for i,n in enumerate(COUNTS):
                print(n,'relative throughput',round(stats.geometric_mean(g[0]/g[i] for g in sets),3),
                      'within 5% of best latency',sum(g[i]<=min(g)*1.05 for g in sets))
            print('Median savings vs 4 at 8 by workload')
            for j,case in enumerate(CASES):
                print(case,[round(100*(1-g[5]/g[3]),1) for g in sets[j::len(CASES)]])


if __name__ == '__main__':
    main()
