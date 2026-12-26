"""Rebuild the paper's quantitative exhibits from the two measurement blocks."""
from pathlib import Path
import csv
import json
from statistics import median

HERE = Path(__file__).resolve().parent
OLD, NEW = 'df91d0a', '9db0ab2'
REVS = (OLD, NEW)
SIZES = (1, 10, 50, 100)
metrics = {
    'base_mib': lambda r: r['base']['pssKiB'] / 1024,
    'load_peak_mib': lambda r: r['load']['peakKiB'] / 1024,
    'process_peak_mib': lambda r: r['process']['peakKiB'] / 1024,
    'rise_mib': lambda r: (r['process']['peakKiB'] - r['base']['pssKiB']) / 1024,
    'preview_mib': lambda r: r['preview']['pssKiB'] / 1024,
    'zip_peak_mib': lambda r: r['zip']['peakKiB'] / 1024,
    'clear_mib': lambda r: r['clear']['pssKiB'] / 1024,
    'retained_mib': lambda r: r['process']['memfsBytes'] / 2**20,
    'load_s': lambda r: r['load']['ms'] / 1000,
    'process_s': lambda r: r['process']['ms'] / 1000,
    'ready_s': lambda r: (r['load']['ms'] + r['process']['ms']) / 1000,
    'zip_s': lambda r: r['zip']['ms'] / 1000,
    'sum_s': lambda r: sum(r[k]['ms'] for k in ('load','process','zip')) / 1000,
    'zip_share_pct': lambda r: 100 * r['zip']['ms'] / sum(r[k]['ms'] for k in ('load','process','zip')),
}
def load(path, sizes):
    rows = [json.loads(x) for x in path.read_text().splitlines()]
    assert len(rows) == 6 * len(sizes), path
    assert {r['chromium'] for r in rows} == {'158.0.8127.0'}
    for r in rows:
        assert r['clear']['memfsBytes'] == 0
        assert (r['rev'] == NEW) == (r['process']['memfsBytes'] == 0)
        assert all(r[k]['wasmBytes'] == 2**30 for k in ('base','load','process','preview','zip','clear'))
    for n in sizes:
        for rev in REVS:
            group = [r for r in rows if r['rev'] == rev and r['n'] == n]
            assert sorted(r['repeat'] for r in group) == [1,2,3], path
            stats = {}
            for key, fn in metrics.items():
                vals = [fn(r) for r in group]
                stats[key] = (min(vals),median(vals),max(vals))
            groups[path.stem, n, rev] = stats
    return rows

groups = {}
load(HERE.parent / 'ppm.jsonl', SIZES)
load(HERE.parent / 'jpeg.jsonl', [100])
matched = ['ppm-invert','png-invert','ppm-blur','png-blur']
for name in matched:
    rows = load(HERE / 'data' / (name+'.jsonl'), [20])
    fmt, op = name.split('-')
    assert all(r['fixture']=='miles.'+fmt and r['filter']==op for r in rows)
    assert len({r['outputDigest'] for r in rows}) == 1, name

with (HERE/'summary.csv').open('w', newline='') as out:
    w = csv.writer(out, lineterminator='\n')
    w.writerow(['workload','count','revision','metric','min','median','max'])
    for key, stats in groups.items():
        for m, values in stats.items():
            w.writerow([*key, m, *[round(x,5) for x in values]])

def pair(key, n, m):
    return [groups[key,n,rev][m][1] for rev in REVS]

def values(key,n,m):
    digits = 1 if m.endswith('_mib') else 2
    return [f'{x:.{digits}f}' for x in pair(key,n,m)]

def change(key,n,m):
    a,b = pair(key,n,m)
    return f'${100*(b/a-1):+.1f}\\%$'

lines = ['% Generated from the JSONL files by analyze.py.']
def macro(name, rows):
    lines.append("\\newcommand{\\"+name+'}{%')
    for cells in rows:
        lines.append(' & '.join(cells)+r' \\')
    lines.append('}')

macro('ScalingRows', [[str(n), *values('ppm',n,'process_peak_mib'), change('ppm',n,'process_peak_mib'),
      *values('ppm',n,'rise_mib'), *values('ppm',n,'ready_s')] for n in SIZES])
macro('MatchedRows', [[op.title(), fmt.upper(), *values(key,20,'process_peak_mib'),
      *values(key,20,'ready_s'), change(key,20,'ready_s'), *values(key,20,'zip_s')]
      for key in matched for fmt,op in [key.split('-')]])
macro('PhaseRows', [[label,*values('ppm',100,m),*values('jpeg',100,m)] for m,label in [
    ('load_s','Load'),('process_s','Process'),('ready_s','Load + process'),
    ('zip_s','ZIP'),('sum_s','All three stages')]])
macro('RangeRows', [[key.upper(),label,*[f'{lo:.1f}--{hi:.1f}' for rev in REVS
    for lo,_,hi in [groups[key,100,rev][metric]]]]
    for key in ('ppm','jpeg') for metric,label in [('process_peak_mib','Process'),('zip_peak_mib','ZIP')]])
for rev,line in zip(REVS,['Old','New']):
    for metric,tag in [('process_peak_mib','Process'),('zip_peak_mib','Zip')]:
        coords = ' '.join(f"({n},{groups['ppm',n,rev][metric][1]:.2f})" for n in SIZES)
        lines.append("\\newcommand{\\"+line+tag+'}{'+coords+'}')
(HERE/'results.tex').write_text('\n'.join(lines)+'\n')
for key,n,rev in groups:
    print(key,n,rev,*(f'{groups[key,n,rev][m][1]:.3f}' for m in ('process_peak_mib','ready_s','sum_s','zip_share_pct')))
